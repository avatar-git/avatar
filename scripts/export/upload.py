"""
Versioned R2 Upload - Immutable releases with atomic promotion and rollback.

Upload path: releases/{run_id}/browser/ and releases/{run_id}/server/
Pointer:     releases/current.json -> active release
Rollback:    releases/previous.json -> last known-good
"""
import hashlib
import json
import os
from datetime import datetime
from pathlib import Path


class ReleaseUploader:
    def __init__(self, bucket: str = 'avatar-studio-assets'):
        self.bucket = bucket
        self._client = None
        self._client_lock = __import__('threading').Lock()

    def _get_client(self):
        if self._client is None:
            with self._client_lock:
                if self._client is None:  # double-check after acquiring lock
                    import boto3
                    account_id = os.environ.get('R2_ACCOUNT_ID', '')
                    self._client = boto3.client(
                        's3',
                        endpoint_url=f'https://{account_id}.r2.cloudflarestorage.com',
                        aws_access_key_id=os.environ.get('R2_ACCESS_KEY', ''),
                        aws_secret_access_key=os.environ.get('R2_SECRET_KEY', ''),
                        region_name='auto',
                    )
        return self._client

    def _get_transfer_config(self):
        """Speedup #9: Parallel multipart upload config."""
        from boto3.s3.transfer import TransferConfig
        return TransferConfig(
            multipart_threshold=8 * 1024 * 1024,  # 8 MB
            max_concurrency=10,
        )

    def upload_release(self, manifest: dict, output_root: Path, dry_run: bool = True):
        """Speedup #9: Parallel R2 upload using ThreadPoolExecutor."""
        import time as _time
        from concurrent.futures import ThreadPoolExecutor, as_completed

        upload_start = _time.monotonic()
        run_id = manifest['run_id']
        uploaded = []

        def _upload_one(artifact):
            local_path = output_root / artifact['filename']
            if not local_path.exists():
                print(f"  WARNING: Skipping {artifact['filename']} (not found)")
                return None

            tier = artifact.get('tier', 'server')
            r2_key = f"releases/{run_id}/{tier}/{artifact['filename']}"

            if dry_run:
                print(f"  [DRY RUN] Would upload: {local_path.name} -> {r2_key}")
            else:
                content_type = self._guess_content_type(local_path.name)
                self._get_client().upload_file(
                    str(local_path), self.bucket, r2_key,
                    ExtraArgs={
                        'ContentType': content_type,
                        'CacheControl': 'public, max-age=31536000, immutable',
                        'ServerSideEncryption': 'AES256',  # #392: R2 SSE-S3 at-rest encryption
                    },
                    Config=self._get_transfer_config(),
                )
                print(f"  Uploaded: {local_path.name} -> {r2_key}")
                self._verify_upload(r2_key, local_path)
            return r2_key

        # Upload artifacts in parallel (max 10 threads)
        with ThreadPoolExecutor(max_workers=10) as pool:
            futures = {pool.submit(_upload_one, art): art for art in manifest['artifacts']}
            for future in as_completed(futures):
                try:
                    key = future.result()
                    if key:
                        uploaded.append(key)
                except Exception as e:
                    art = futures[future]
                    print(f"  ERROR uploading {art['filename']}: {e}")

        # Upload manifest (single file, not parallelized)
        manifest_key = f"releases/{run_id}/manifest.json"
        manifest_local = output_root / 'manifest.json'
        if dry_run:
            print(f"  [DRY RUN] Would upload manifest -> {manifest_key}")
        elif manifest_local.exists():
            self._get_client().upload_file(
                str(manifest_local), self.bucket, manifest_key
            )
            print("  Manifest uploaded")

        elapsed = _time.monotonic() - upload_start
        print(f"  Upload completed in {elapsed:.1f}s ({len(uploaded)} files)")
        return {'run_id': run_id, 'uploaded': len(uploaded), 'dry_run': dry_run, 'elapsed_s': round(elapsed, 1)}

    def promote(self, run_id: str, dry_run: bool = True):
        """Atomically promote a release to current."""
        pointer = json.dumps({
            'version': run_id,
            'promoted_at': datetime.now().isoformat(),
        })

        if dry_run:
            print(f"  [DRY RUN] Would promote {run_id} -> releases/current.json")
            return

        # Save previous pointer for rollback
        try:
            current = self._get_client().get_object(
                Bucket=self.bucket, Key='releases/current.json'
            )
            prev = current['Body'].read()
            self._get_client().put_object(
                Bucket=self.bucket,
                Key='releases/previous.json',
                Body=prev,
                ContentType='application/json',
            )
        except Exception:
            # First promotion — write a sentinel previous.json so rollback code doesn't crash
            sentinel = json.dumps({
                'version': None,
                'promoted_at': None,
                'note': 'No prior release — this is the first promotion',
            })
            self._get_client().put_object(
                Bucket=self.bucket,
                Key='releases/previous.json',
                Body=sentinel,
                ContentType='application/json',
            )
            print("  [INFO] First promotion — sentinel previous.json written")

        self._get_client().put_object(
            Bucket=self.bucket,
            Key='releases/current.json',
            Body=pointer,
            ContentType='application/json',
        )
        print(f"  Promoted: {run_id}")

    @staticmethod
    def _guess_content_type(filename: str) -> str:
        """Guess MIME type from filename extension."""
        ext = filename.rsplit('.', 1)[-1].lower() if '.' in filename else ''
        types = {
            'onnx': 'application/octet-stream',
            'bin': 'application/octet-stream',
            'json': 'application/json',
            'png': 'image/png',
            'jpg': 'image/jpeg',
            'jpeg': 'image/jpeg',
            'txt': 'text/plain',
        }
        return types.get(ext, 'application/octet-stream')

    def upload_release_differential(self, manifest: dict, output_root: Path,
                                    previous_run_id: str = None, dry_run: bool = True):
        """Differential upload: only upload changed/new artifacts, copy unchanged ones.

        Downloads the previous release manifest from R2, compares SHA256 hashes,
        and skips unchanged artifacts using copy_object instead of re-upload.
        """
        run_id = manifest['run_id']
        prev_manifest = None

        # Try to load previous manifest
        if previous_run_id:
            prev_key = f"releases/{previous_run_id}/manifest.json"
        else:
            prev_key = None
            # Try to find the current release pointer
            try:
                current = self._get_client().get_object(
                    Bucket=self.bucket, Key='releases/current.json'
                )
                pointer = json.loads(current['Body'].read())
                prev_run_id = pointer.get('version', '')
                if prev_run_id:
                    prev_key = f"releases/{prev_run_id}/manifest.json"
            except Exception:
                pass

        if prev_key:
            try:
                obj = self._get_client().get_object(Bucket=self.bucket, Key=prev_key)
                prev_manifest = json.loads(obj['Body'].read())
                print(f"  [DIFF] Loaded previous manifest: {prev_key}")
            except Exception as e:
                print(f"  [DIFF] Could not load previous manifest: {e}")

        # Build SHA lookup from previous manifest
        prev_sha = {}
        prev_run = ''
        if prev_manifest:
            prev_run = prev_manifest.get('run_id', '')
            for art in prev_manifest.get('artifacts', []):
                prev_sha[art['filename']] = art.get('sha256', '')

        unchanged = 0
        uploaded = 0
        new_count = 0

        for artifact in manifest['artifacts']:
            local_path = output_root / artifact['filename']
            if not local_path.exists():
                print(f"  WARNING: Skipping {artifact['filename']} (not found)")
                continue

            tier = artifact.get('tier', 'server')
            r2_key = f"releases/{run_id}/{tier}/{artifact['filename']}"
            local_sha = artifact.get('sha256', '')

            # Check if unchanged from previous release
            if artifact['filename'] in prev_sha and prev_sha[artifact['filename']] == local_sha and prev_run:
                prev_r2_key = f"releases/{prev_run}/{tier}/{artifact['filename']}"
                if dry_run:
                    print(f"  [DRY RUN] Would copy (unchanged): {artifact['filename']}")
                else:
                    try:
                        self._get_client().copy_object(
                            Bucket=self.bucket,
                            CopySource={'Bucket': self.bucket, 'Key': prev_r2_key},
                            Key=r2_key,
                            ContentType=self._guess_content_type(artifact['filename']),
                            CacheControl='public, max-age=31536000, immutable',
                            MetadataDirective='REPLACE',
                        )
                        print(f"  [COPY] {artifact['filename']} (unchanged)")
                    except Exception as e:
                        # Fallback to full upload if copy fails
                        print(f"  [COPY FAILED] {artifact['filename']}: {e}, re-uploading")
                        self._get_client().upload_file(
                            str(local_path), self.bucket, r2_key,
                            ExtraArgs={
                                'ContentType': self._guess_content_type(artifact['filename']),
                                'CacheControl': 'public, max-age=31536000, immutable',
                            }
                        )
                        self._verify_upload(r2_key, local_path)
                        uploaded += 1
                        continue
                unchanged += 1
            else:
                is_new = artifact['filename'] not in prev_sha
                label = "new" if is_new else "changed"
                if dry_run:
                    print(f"  [DRY RUN] Would upload ({label}): {artifact['filename']}")
                else:
                    content_type = self._guess_content_type(artifact['filename'])
                    self._get_client().upload_file(
                        str(local_path), self.bucket, r2_key,
                        ExtraArgs={
                            'ContentType': content_type,
                            'CacheControl': 'public, max-age=31536000, immutable',
                        }
                    )
                    self._verify_upload(r2_key, local_path)
                    print(f"  [UPLOAD] {artifact['filename']} ({label})")
                if is_new:
                    new_count += 1
                else:
                    uploaded += 1

        # Upload manifest itself
        manifest_key = f"releases/{run_id}/manifest.json"
        manifest_local = output_root / 'manifest.json'
        if dry_run:
            print(f"  [DRY RUN] Would upload manifest -> {manifest_key}")
        elif manifest_local.exists():
            self._get_client().upload_file(
                str(manifest_local), self.bucket, manifest_key,
                ExtraArgs={
                    'ContentType': 'application/json',
                    'CacheControl': 'public, max-age=31536000, immutable',
                }
            )
            print("  Manifest uploaded")

        summary = f"{unchanged} artifacts unchanged, {uploaded} uploaded, {new_count} new"
        print(f"  [DIFF SUMMARY] {summary}")

        return {
            'run_id': run_id,
            'unchanged': unchanged,
            'uploaded': uploaded,
            'new': new_count,
            'dry_run': dry_run,
            'summary': summary,
        }

    def _verify_upload(self, r2_key: str, local_path: Path):
        """Verify uploaded object exists and has the correct size. Raises on mismatch."""
        try:
            head = self._get_client().head_object(Bucket=self.bucket, Key=r2_key)
            remote_size = head.get('ContentLength', -1)
            local_size = local_path.stat().st_size
            if remote_size != local_size:
                raise RuntimeError(
                    f"Size mismatch for {r2_key}: local={local_size}, remote={remote_size}"
                )

            # Check ETag if available (R2 returns MD5 for single-part uploads)
            etag = head.get('ETag', '').strip('"')
            if etag:
                # Streaming MD5 to avoid loading 100MB+ files into memory
                md5 = hashlib.md5()
                with open(local_path, 'rb') as f:
                    for chunk in iter(lambda: f.read(8 * 1024 * 1024), b''):
                        md5.update(chunk)
                local_md5 = md5.hexdigest()
                if etag == local_md5:
                    print(f"  [OK] Verified {r2_key} (size={local_size}, md5 match)")
                elif '-' in etag:
                    # Multipart ETag (contains '-'); size match is sufficient
                    print(f"  [OK] Verified {r2_key} (size={local_size}, multipart ETag)")
                else:
                    raise RuntimeError(
                        f"MD5 mismatch for {r2_key}: local={local_md5}, remote={etag}"
                    )
            else:
                print(f"  [OK] Verified {r2_key} (size={local_size})")
        except RuntimeError:
            raise  # Re-raise verification failures
        except Exception as e:
            raise RuntimeError(f"Post-upload verification failed for {r2_key}: {e}")

    def upload_bundles(self, manifest: dict, output_root: Path, dry_run: bool = True):
        """Create and upload gzipped capture-mode bundles to R2.

        Bundles group browser-tier models by capture mode for single-request download.
        Each bundle is a .tar.gz containing the ONNX files needed for that mode.
        """
        import tarfile
        from .registry import CAPTURE_MODE_REQUIREMENTS

        run_id = manifest['run_id']

        # Build filename lookup from manifest (list to handle multi-file exporters like SMIRK)
        from collections import defaultdict
        artifact_files = defaultdict(list)
        for art in manifest.get('artifacts', []):
            exporter = art.get('exporter', art['name'])
            artifact_files[exporter].append(art['filename'])
            if art['name'] != exporter:
                artifact_files[art['name']].append(art['filename'])

        # Bundle definitions: mode -> preferred variant suffix priority
        variant_priority = ['_int8.onnx', '_fp16.onnx', '.onnx']

        bundles_dir = output_root / 'bundles'
        bundles_dir.mkdir(parents=True, exist_ok=True)
        uploaded_bundles = []

        for mode, required_models in CAPTURE_MODE_REQUIREMENTS.items():
            bundle_path = bundles_dir / f'{mode}.tar.gz'
            files_to_bundle = []

            for model_name in required_models:
                # Find all filenames for this model (handles multi-file exporters like SMIRK)
                filenames = artifact_files.get(model_name, [])
                if not filenames:
                    continue

                for base_filename in filenames:
                    # Strip any existing quantization suffix to get the root stem
                    base_stem = Path(base_filename).stem
                    for qsuffix in ('_fp16', '_int8', '_int4'):
                        if base_stem.endswith(qsuffix):
                            base_stem = base_stem[:-len(qsuffix)]
                            break

                    found = False
                    for suffix in variant_priority:
                        candidate = output_root / (base_stem + suffix)
                        if candidate.exists():
                            files_to_bundle.append(candidate)
                            found = True
                            break
                    if not found:
                        exact = output_root / base_filename
                        if exact.exists():
                            files_to_bundle.append(exact)

            if not files_to_bundle:
                print(f"  [BUNDLE] {mode}: no files found, skipping")
                continue

            # Create tar.gz bundle
            total_size = sum(f.stat().st_size for f in files_to_bundle)
            with tarfile.open(str(bundle_path), 'w:gz', compresslevel=6) as tar:
                for f in files_to_bundle:
                    tar.add(str(f), arcname=f.name)

            bundle_size = bundle_path.stat().st_size

            # Validate bundle integrity: re-open and verify member count
            with tarfile.open(str(bundle_path), 'r:gz') as verify_tar:
                members = verify_tar.getnames()
                if len(members) != len(files_to_bundle):
                    raise RuntimeError(
                        f"Bundle {bundle_path.name} integrity check failed: "
                        f"expected {len(files_to_bundle)} members, got {len(members)}"
                    )

            reduction = (1 - bundle_size / total_size) * 100 if total_size > 0 else 0
            print(f"  [BUNDLE] {mode}: {len(files_to_bundle)} files, "
                  f"{total_size/1024/1024:.1f}MB → {bundle_size/1024/1024:.1f}MB "
                  f"({reduction:.0f}% compression)")

            # Upload bundle
            r2_key = f"releases/{run_id}/bundles/{bundle_path.name}"
            if dry_run:
                print(f"  [DRY RUN] Would upload bundle -> {r2_key}")
            else:
                self._get_client().upload_file(
                    str(bundle_path), self.bucket, r2_key,
                    ExtraArgs={
                        'ContentType': 'application/gzip',
                        'CacheControl': 'public, max-age=31536000, immutable',
                    },
                    Config=self._get_transfer_config(),
                )
                self._verify_upload(r2_key, bundle_path)
                print(f"  [UPLOAD] Bundle: {r2_key}")

            uploaded_bundles.append({
                'mode': mode,
                'filename': bundle_path.name,
                'r2_key': r2_key,
                'file_count': len(files_to_bundle),
                'uncompressed_mb': round(total_size / 1024 / 1024, 1),
                'compressed_mb': round(bundle_size / 1024 / 1024, 1),
            })

        return {'bundles': uploaded_bundles, 'dry_run': dry_run}

    def rollback(self, dry_run: bool = True):
        """Rollback to previous release."""
        if dry_run:
            print("  [DRY RUN] Would rollback to releases/previous.json")
            return
        try:
            prev = self._get_client().get_object(
                Bucket=self.bucket, Key='releases/previous.json'
            )
            self._get_client().put_object(
                Bucket=self.bucket,
                Key='releases/current.json',
                Body=prev['Body'].read(),
                ContentType='application/json',
            )
            print("  Rolled back to previous release")
        except Exception as e:
            print(f"  Rollback failed: {e}")
