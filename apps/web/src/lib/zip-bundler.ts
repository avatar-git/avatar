import JSZip from 'jszip';

export interface ZipBundleItems {
  /** GLB binary for the 3D avatar model */
  glb?: ArrayBuffer;
  /** Named texture blobs (e.g. diffuse, normal) */
  textures?: { name: string; data: Blob }[];
  /** Named screenshot blobs */
  screenshots?: { name: string; data: Blob }[];
  /** Plain-text README content */
  readme?: string;
}

/**
 * Bundles avatar assets into a compressed ZIP archive.
 *
 * Layout inside the ZIP:
 *   morphaze-avatar/
 *     avatar.glb
 *     textures/
 *       <texture files>
 *     <screenshot files>
 *     README.txt
 */
export async function bundleAvatarZip(items: ZipBundleItems): Promise<Blob> {
  const zip = new JSZip();
  const folder = zip.folder('morphaze-avatar')!;

  if (items.glb) {
    folder.file('avatar.glb', items.glb);
  }

  if (items.textures) {
    const tex = folder.folder('textures')!;
    for (const t of items.textures) {
      tex.file(t.name, t.data);
    }
  }

  if (items.screenshots) {
    const screenshotsFolder = folder.folder('screenshots')!;
    for (const s of items.screenshots) {
      screenshotsFolder.file(s.name, s.data);
    }
  }

  if (items.readme) {
    folder.file('README.txt', items.readme);
  }

  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}
