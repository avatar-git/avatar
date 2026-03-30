/**
 * OBJ Writer — Generate Wavefront OBJ from typed arrays.
 *
 * Used by:
 *   - deep-stack.ts: Write FLAME mesh to temp file for Blender
 *   - package-assembly.ts: Write mesh for R2 upload
 *
 * FLAME mesh format: 5023 vertices × 3 (float32), 9976 faces × 3 (uint16/int32)
 */

/**
 * Generate OBJ file content from vertex/face/UV arrays.
 *
 * @param vertices - Flat Float32Array of [x,y,z, x,y,z, ...] (length = vertexCount * 3)
 * @param faces - Flat array of triangle indices [i,j,k, i,j,k, ...] (length = faceCount * 3)
 * @param uvs - Optional flat Float32Array of [u,v, u,v, ...] (length = vertexCount * 2)
 * @returns OBJ file content as string
 */
export function generateObj(
  vertices: Float32Array | number[],
  faces: Uint16Array | Uint32Array | number[],
  uvs?: Float32Array | number[]
): string {
  const lines: string[] = [];
  lines.push("# Morphaze FLAME mesh export");
  lines.push(`# Vertices: ${vertices.length / 3}, Faces: ${faces.length / 3}`);

  // Vertices
  for (let i = 0; i < vertices.length; i += 3) {
    lines.push(`v ${vertices[i].toFixed(6)} ${vertices[i + 1].toFixed(6)} ${vertices[i + 2].toFixed(6)}`);
  }

  // UVs (if provided)
  if (uvs && uvs.length > 0) {
    for (let i = 0; i < uvs.length; i += 2) {
      lines.push(`vt ${uvs[i].toFixed(6)} ${uvs[i + 1].toFixed(6)}`);
    }
  }

  // Faces (OBJ is 1-indexed)
  if (uvs && uvs.length > 0) {
    for (let i = 0; i < faces.length; i += 3) {
      const a = faces[i] + 1;
      const b = faces[i + 1] + 1;
      const c = faces[i + 2] + 1;
      lines.push(`f ${a}/${a} ${b}/${b} ${c}/${c}`);
    }
  } else {
    for (let i = 0; i < faces.length; i += 3) {
      lines.push(`f ${faces[i] + 1} ${faces[i + 1] + 1} ${faces[i + 2] + 1}`);
    }
  }

  return lines.join("\n") + "\n";
}
