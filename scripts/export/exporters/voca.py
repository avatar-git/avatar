"""
VOCA Exporter — TF→ONNX via tf2onnx.

VOCA (Voice Operated Character Animation) is a TensorFlow model.
We convert the SavedModel or frozen graph to ONNX using tf2onnx.

Exports: voca.onnx
"""
import glob
import sys
from pathlib import Path

from scripts.export.exporters import BaseExporter


class VocaExporter(BaseExporter):
    name = "voca"

    def preflight(self) -> bool:
        self._voca_dir = self.cfg.weights_root / "voca"
        # Check for SavedModel or frozen graph
        self._saved_model = self._voca_dir / "saved_model"
        self._frozen_pb = self._voca_dir / "voca_model.pb"
        self._ckpt_meta = self._voca_dir / "model.ckpt.meta"

        if self._saved_model.exists():
            self._mode = "saved_model"
            return True
        if self._frozen_pb.exists():
            self._mode = "frozen"
            return True
        if self._ckpt_meta.exists():
            self._mode = "checkpoint"
            return True

        # TF1 checkpoint format: gstep_NNNNN.model.index + .data-00000-of-00001
        tf1_hits = glob.glob(str(self._voca_dir / "gstep_*.model.index"))
        if tf1_hits:
            # Use the latest checkpoint by sorting
            tf1_hits.sort()
            # Strip .index to get the checkpoint prefix
            self._tf1_ckpt_prefix = tf1_hits[-1].replace(".index", "")
            self._mode = "tf1_checkpoint"
            return True

        print(f"  [SKIP] VOCA: no model found in {self._voca_dir}")
        return False

    def load_model(self):
        # tf2onnx handles loading internally
        return None

    def export_onnx(self) -> list[Path]:
        out_path = self.output_path("voca.onnx")

        try:
            import tf2onnx
            import tensorflow as tf
        except ImportError:
            print("  [SKIP] VOCA: tf2onnx or tensorflow not installed")
            return []

        if self._mode == "saved_model":
            import subprocess
            result = subprocess.run(
                [
                    "python", "-m", "tf2onnx.convert",
                    "--saved-model", str(self._saved_model),
                    "--output", str(out_path),
                    "--opset", str(self.cfg.onnx_opset),
                ],
                capture_output=True,
                text=True,
            )
            if result.returncode != 0:
                print(f"  [WARN] VOCA tf2onnx failed: {result.stderr[:500]}")
                return []

        elif self._mode == "frozen":
            import subprocess
            result = subprocess.run(
                [
                    "python", "-m", "tf2onnx.convert",
                    "--graphdef", str(self._frozen_pb),
                    "--output", str(out_path),
                    "--opset", str(self.cfg.onnx_opset),
                    "--inputs", "audio_input:0",
                    "--outputs", "output_vertices:0",
                ],
                capture_output=True,
                text=True,
            )
            if result.returncode != 0:
                print(f"  [WARN] VOCA frozen graph conversion failed: {result.stderr[:500]}")
                return []

        elif self._mode == "checkpoint":
            # Convert from checkpoint via meta graph
            # NOTE: --inputs and --outputs tensor names should be introspected from
            # the .meta file if these defaults don't match your checkpoint.
            # Common VOCA tensor names: Placeholder:0 (input), output_vertices:0 (output)
            import subprocess
            result = subprocess.run(
                [
                    "python", "-m", "tf2onnx.convert",
                    "--checkpoint", str(self._voca_dir / "model.ckpt"),
                    "--output", str(out_path),
                    "--opset", str(self.cfg.onnx_opset),
                    "--inputs", "Placeholder:0",
                    "--outputs", "output_vertices:0",
                ],
                capture_output=True,
                text=True,
            )
            if result.returncode != 0:
                print(f"  [WARN] VOCA checkpoint conversion failed: {result.stderr[:500]}")
                return []

        elif self._mode == "tf1_checkpoint":
            # TF1 checkpoint with training graph (gradient nodes cause TF2 import errors).
            # Strategy: load meta graph with gradient nodes stripped, restore weights,
            # freeze the inference graph, then convert via tf2onnx.
            import tensorflow as tf

            try:
                tf.compat.v1.disable_eager_execution()
                tf.compat.v1.reset_default_graph()

                # VOCA TF1 meta graph has corrupted _output_shapes in gradient nodes,
                # making import_meta_graph fail on TF 2.16+.
                # Workaround: use vendor VOCA source to rebuild inference graph,
                # then restore weights from checkpoint and freeze.
                voca_root = str(self.cfg.vendor_root / "voca")
                if voca_root not in sys.path:
                    sys.path.insert(0, voca_root)

                from utils.voca_model import VOCAModel

                # Build VOCA inference graph from source
                model = VOCAModel(is_training=False)
                # Inputs
                speech = tf.compat.v1.placeholder(tf.float32, [None, 16, 29, 1], name="speech_features")
                subject_id = tf.compat.v1.placeholder(tf.int32, [None], name="condition_subject_id")
                template = tf.compat.v1.placeholder(tf.float32, [None, 5023, 3, 1], name="template_vertices")
                # Forward pass
                output = model(speech, subject_id, template)

                with tf.compat.v1.Session() as sess:
                    # Restore only the variables that exist in the checkpoint
                    reader = tf.compat.v1.train.NewCheckpointReader(self._tf1_ckpt_prefix)
                    ckpt_vars = set(reader.get_variable_to_shape_map().keys())
                    restore_vars = [v for v in tf.compat.v1.global_variables()
                                    if v.name.split(':')[0] in ckpt_vars]

                    saver = tf.compat.v1.train.Saver(restore_vars)
                    saver.restore(sess, self._tf1_ckpt_prefix)

                    # Initialize any unrestored vars (e.g. batch norm moving averages)
                    unrestored = [v for v in tf.compat.v1.global_variables() if v not in restore_vars]
                    if unrestored:
                        sess.run(tf.compat.v1.variables_initializer(unrestored))

                    # Freeze
                    output_node = output.op.name
                    frozen = tf.compat.v1.graph_util.convert_variables_to_constants(
                        sess, sess.graph_def, [output_node]
                    )

                frozen_path = out_path.parent / "voca_frozen.pb"
                with open(str(frozen_path), "wb") as f:
                    f.write(frozen.SerializeToString())

                import subprocess
                result = subprocess.run(
                    [
                        "python3", "-m", "tf2onnx.convert",
                        "--graphdef", str(frozen_path),
                        "--output", str(out_path),
                        "--opset", str(self.cfg.onnx_opset),
                        "--inputs", "speech_features:0,condition_subject_id:0,template_vertices:0",
                        "--outputs", f"{output_node}:0",
                    ],
                    capture_output=True,
                    text=True,
                )
                frozen_path.unlink(missing_ok=True)

                if result.returncode != 0:
                    print(f"  [WARN] VOCA tf2onnx failed: {result.stderr[:500]}")
                    return []
                print(f"  [VOCA] Exported via source rebuild + freeze + tf2onnx")

            except Exception as e:
                print(f"  [WARN] VOCA conversion failed: {str(e)[:300]}")
                print(f"  [VOCA] VOCA requires TF1-compatible environment for full export.")
                print(f"  [VOCA] Alternative: use audio2face (NVIDIA) which is already exported.")
                return []

        if out_path.exists():
            self.validate_onnx(out_path)
            return [out_path]
        return []
