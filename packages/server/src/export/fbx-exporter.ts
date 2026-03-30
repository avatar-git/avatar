/**
 * FBX Export via Blender Pool — Convert GLB avatars to FBX format.
 *
 * Uses the warm Blender pool to run headless GLB-to-FBX conversion.
 * FBX is required for Unity, Unreal Engine, and many DCC tools that
 * don't support glTF natively or need binary FBX for asset pipelines.
 *
 * The conversion preserves:
 *   - Mixamo-compatible skeleton hierarchy
 *   - Skinning weights
 *   - PBR materials (as FBX Stingray PBS when possible)
 *   - Embedded textures (optional, on by default)
 *   - Skeletal animation (optional, on by default)
 */

import { existsSync } from 'fs';
import { dirname } from 'path';
import type { BlenderPool } from '../workers/blender-pool.js';

export interface FBXExportOptions {
  /** Embed textures inside the FBX file. Default: true */
  embedTextures?: boolean;
  /** Include animation data in the export. Default: true */
  includeAnimation?: boolean;
  /** Global scale factor applied to the scene. Default: 1.0 */
  globalScale?: number;
  /** Timeout in milliseconds for the Blender job. Default: 120000 */
  timeoutMs?: number;
}

export interface FBXExportResult {
  outputPath: string;
  durationMs: number;
}

/**
 * Convert a GLB file to FBX using a Blender pool worker.
 *
 * @param pool - Active BlenderPool instance
 * @param glbPath - Absolute path to the source .glb file
 * @param outputPath - Absolute path for the output .fbx file
 * @param options - Export configuration
 * @returns The output path on success
 * @throws If the input file is missing, output directory is invalid, or Blender fails
 */
export async function convertGLBtoFBX(
  pool: BlenderPool,
  glbPath: string,
  outputPath: string,
  options: FBXExportOptions = {},
): Promise<FBXExportResult> {
  // Validate inputs before sending to Blender
  if (!existsSync(glbPath)) {
    throw new Error(`FBX export: source GLB not found at ${glbPath}`);
  }

  const outDir = dirname(outputPath);
  if (!existsSync(outDir)) {
    throw new Error(`FBX export: output directory does not exist: ${outDir}`);
  }

  const {
    embedTextures = true,
    includeAnimation = true,
    globalScale = 1.0,
    timeoutMs = 120_000,
  } = options;

  // Escape paths for safe embedding in Python string literals.
  // JSON.stringify produces valid Python string literals for simple paths.
  const pyGlbPath = JSON.stringify(glbPath);
  const pyOutputPath = JSON.stringify(outputPath);
  const pyPathMode = embedTextures ? "'COPY'" : "'AUTO'";
  const pyEmbedTextures = embedTextures ? 'True' : 'False';
  const pyBakeAnim = includeAnimation ? 'True' : 'False';

  const pythonCode = [
    'import bpy, sys, json',
    '',
    '# Clear default scene',
    'bpy.ops.wm.read_homefile(use_empty=True)',
    '',
    '# Import glTF',
    `bpy.ops.import_scene.gltf(filepath=${pyGlbPath})`,
    '',
    '# Select all imported objects so FBX export includes everything',
    'for obj in bpy.context.scene.objects:',
    '    obj.select_set(True)',
    '',
    '# Export FBX',
    'bpy.ops.export_scene.fbx(',
    `    filepath=${pyOutputPath},`,
    '    use_selection=False,',
    `    global_scale=${globalScale},`,
    '    apply_unit_scale=True,',
    "    apply_scale_options='FBX_SCALE_ALL',",
    `    path_mode=${pyPathMode},`,
    `    embed_textures=${pyEmbedTextures},`,
    '    add_leaf_bones=False,',
    `    bake_anim=${pyBakeAnim},`,
    `    bake_anim_use_all_actions=${pyBakeAnim},`,
    '    bake_anim_simplify_factor=1.0,',
    "    mesh_smooth_type='FACE',",
    '    use_mesh_modifiers=True,',
    '    use_armature_deform_only=True,',
    "    primary_bone_axis='Y',",
    "    secondary_bone_axis='X',",
    ')',
    '',
    `print(json.dumps({"status": "ok", "output": ${pyOutputPath}}))`,
  ].join('\n');

  const result = await pool.executeJob(pythonCode, timeoutMs);

  if (!result.success) {
    throw new Error(
      `FBX conversion failed: ${result.error ?? 'unknown error'}`,
    );
  }

  return {
    outputPath,
    durationMs: result.durationMs,
  };
}
