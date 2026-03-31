/**
 * MetaHuman Template Loader
 *
 * Loads pre-exported MetaHuman GLB templates from Cloudflare R2.
 * Templates are created ONE TIME in UE5.7.4 by the developer,
 * then served to ALL users via R2 CDN.
 *
 * Each template has:
 * - 713 joints (film-quality skeleton)
 * - 669 blendshapes (MetaHuman-grade expressions)
 * - 8K-capable textures
 * - 8 LOD levels
 * - FLAME→MetaHuman vertex mapping (for face deformation)
 */

export interface MetaHumanTemplateConfig {
  /** Base URL for R2 bucket (e.g., https://assets.yourdomain.com) */
  r2BaseUrl: string;
  /** Template catalog URL (JSON manifest of all available templates) */
  catalogUrl?: string;
}

export interface MetaHumanTemplateInfo {
  id: string;
  name: string;
  gender: 'male' | 'female' | 'neutral';
  ageRange: string;
  ethnicity?: string;
  glbUrl: string;
  thumbnailUrl?: string;
  mappingUrl?: string;
  jointCount: number;
  blendshapeCount: number;
  lodLevels: number;
  textureRes: number;
  /** FLAME shape-space centroid for nearest-neighbor selection */
  shapeCentroid?: number[];
  fileSizeBytes?: number;
}

export interface FLAMEToMetaHumanMapping {
  /** FLAME vertex index → MetaHuman vertex index */
  vertexMap: Map<number, number>;
  /** FLAME expression index → MetaHuman blendshape weights */
  expressionMap: Map<number, { blendshapeIdx: number; weight: number }[]>;
  /** ARKit 52 blendshape name → MetaHuman blendshape name */
  arkitToMetahuman: Map<string, string>;
  /** FLAME joint index → MetaHuman joint name */
  jointMap: Map<number, string>;
}

const templateCache = new Map<string, ArrayBuffer>();
const mappingCache = new Map<string, FLAMEToMetaHumanMapping>();

export class MetaHumanTemplateLoader {
  private config: MetaHumanTemplateConfig;
  private catalog: MetaHumanTemplateInfo[] | null = null;

  constructor(config: MetaHumanTemplateConfig) {
    this.config = config;
  }

  /**
   * Load the template catalog from R2.
   * The catalog is a JSON file listing all available MetaHuman templates.
   */
  async loadCatalog(): Promise<MetaHumanTemplateInfo[]> {
    if (this.catalog) return this.catalog;

    const url = this.config.catalogUrl ||
      `${this.config.r2BaseUrl}/templates/catalog.json`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to load template catalog: ${response.status}`);
    }

    this.catalog = await response.json();
    return this.catalog!;
  }

  /**
   * Load a specific MetaHuman GLB template by ID.
   * Returns the raw ArrayBuffer (for Three.js GLTFLoader).
   * Cached in memory + Cache API for offline use.
   */
  async loadTemplate(templateId: string): Promise<ArrayBuffer> {
    // Memory cache
    if (templateCache.has(templateId)) {
      return templateCache.get(templateId)!;
    }

    // Cache API check
    if (typeof caches !== 'undefined') {
      const cache = await caches.open('avatar-metahuman-templates');
      const cached = await cache.match(`template-${templateId}`);
      if (cached) {
        const buffer = await cached.arrayBuffer();
        templateCache.set(templateId, buffer);
        return buffer;
      }
    }

    // Fetch from R2
    const catalog = await this.loadCatalog();
    const template = catalog.find(t => t.id === templateId);
    if (!template) {
      throw new Error(`Template not found: ${templateId}`);
    }

    const response = await fetch(template.glbUrl);
    if (!response.ok) {
      throw new Error(`Failed to load template GLB: ${response.status}`);
    }

    const buffer = await response.arrayBuffer();

    // Cache in memory
    templateCache.set(templateId, buffer);

    // Cache in Cache API
    if (typeof caches !== 'undefined') {
      const cache = await caches.open('avatar-metahuman-templates');
      cache.put(`template-${templateId}`, new Response(buffer.slice(0)));
    }

    return buffer;
  }

  /**
   * Load the FLAME→MetaHuman vertex/blendshape mapping for a template.
   * This mapping is generated ONCE by the developer via:
   *   scripts/flame_to_metahuman_mapper.py
   */
  async loadMapping(templateId: string): Promise<FLAMEToMetaHumanMapping> {
    if (mappingCache.has(templateId)) {
      return mappingCache.get(templateId)!;
    }

    const catalog = await this.loadCatalog();
    const template = catalog.find(t => t.id === templateId);
    if (!template?.mappingUrl) {
      throw new Error(`No mapping available for template: ${templateId}`);
    }

    const response = await fetch(template.mappingUrl);
    if (!response.ok) {
      throw new Error(`Failed to load mapping: ${response.status}`);
    }

    const raw = await response.json();

    // Parse the mapping JSON into typed Maps
    const mapping: FLAMEToMetaHumanMapping = {
      vertexMap: new Map(Object.entries(raw.vertexMap).map(
        ([k, v]) => [parseInt(k), v as number]
      )),
      expressionMap: new Map(Object.entries(raw.expressionMap).map(
        ([k, v]) => [parseInt(k), v as { blendshapeIdx: number; weight: number }[]]
      )),
      arkitToMetahuman: new Map(Object.entries(raw.arkitToMetahuman || {})),
      jointMap: new Map(Object.entries(raw.jointMap || {}).map(
        ([k, v]) => [parseInt(k), v as string]
      )),
    };

    mappingCache.set(templateId, mapping);
    return mapping;
  }

  /**
   * Get all available templates.
   */
  async getTemplates(): Promise<MetaHumanTemplateInfo[]> {
    return this.loadCatalog();
  }

  /**
   * Get a specific template's info.
   */
  async getTemplate(templateId: string): Promise<MetaHumanTemplateInfo | undefined> {
    const catalog = await this.loadCatalog();
    return catalog.find(t => t.id === templateId);
  }

  /**
   * Clear all cached templates (to free memory).
   */
  clearCache(): void {
    templateCache.clear();
    mappingCache.clear();
  }
}
