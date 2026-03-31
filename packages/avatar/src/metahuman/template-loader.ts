/**
 * MetaHuman Template Loader
 *
 * Loads pre-exported MetaHuman GLB templates from Cloudflare R2.
 * Templates are created once by the developer in UE5.7.4 and serve ALL users.
 *
 * Each template is ~50-100MB GLB with:
 *   - 713 joints (full MetaHuman skeleton)
 *   - 669 blendshapes (facial + corrective)
 *   - 8K textures (diffuse, normal, roughness, wrinkle maps)
 *   - 8 face LODs, 4 body LODs
 *
 * Loaded once per session, cached by Service Worker for offline use.
 */

export interface MetaHumanTemplateData {
  id: string;
  name: string;
  gender: "MALE" | "FEMALE" | "NEUTRAL";
  ageRange: string;

  /** GLB binary data (loaded from R2, cached) */
  glbBuffer: ArrayBuffer;

  /** FLAME→MetaHuman vertex mapping */
  mapping: FLAMEToMetaHumanMapping;

  /** Shape-space centroid for template selection */
  shapeCentroid: Float32Array;
}

export interface FLAMEToMetaHumanMapping {
  /** FLAME vertex index → MetaHuman vertex index (5023 entries) */
  vertexMap: Int32Array;
  /** FLAME expression index → MetaHuman blendshape index (50 entries) */
  expressionMap: Int32Array;
  /** FLAME shape param weights → MetaHuman vertex displacement matrix */
  shapeDisplacementMatrix: Float32Array; // (100 × numMHVerts × 3) — large
}

export class MetaHumanTemplateLoader {
  private r2BaseUrl: string;
  private templates: Map<string, MetaHumanTemplateData> = new Map();

  constructor(r2BaseUrl: string) {
    this.r2BaseUrl = r2BaseUrl;
  }

  /**
   * Load template index from R2.
   * Returns list of available templates without loading GLB data.
   */
  async loadIndex(): Promise<Array<{ id: string; name: string; gender: string; ageRange: string; thumbnailUrl: string }>> {
    const response = await fetch(`${this.r2BaseUrl}/metahuman/index.json`);
    if (!response.ok) throw new Error(`Failed to load template index: ${response.status}`);
    return response.json();
  }

  /**
   * Load a specific template's GLB and mapping data.
   * Cached by Service Worker after first download.
   */
  async loadTemplate(templateId: string): Promise<MetaHumanTemplateData> {
    if (this.templates.has(templateId)) {
      return this.templates.get(templateId)!;
    }

    const [glbBuffer, mappingData, metaData] = await Promise.all([
      fetch(`${this.r2BaseUrl}/metahuman/${templateId}/template.glb`).then(r => r.arrayBuffer()),
      fetch(`${this.r2BaseUrl}/metahuman/${templateId}/mapping.json`).then(r => r.json()),
      fetch(`${this.r2BaseUrl}/metahuman/${templateId}/meta.json`).then(r => r.json()),
    ]);

    const mapping: FLAMEToMetaHumanMapping = {
      vertexMap: new Int32Array(mappingData.vertexMap),
      expressionMap: new Int32Array(mappingData.expressionMap),
      shapeDisplacementMatrix: new Float32Array(mappingData.shapeDisplacementMatrix),
    };

    const template: MetaHumanTemplateData = {
      id: templateId,
      name: metaData.name,
      gender: metaData.gender,
      ageRange: metaData.ageRange,
      glbBuffer,
      mapping,
      shapeCentroid: new Float32Array(metaData.shapeCentroid),
    };

    this.templates.set(templateId, template);
    return template;
  }
}
