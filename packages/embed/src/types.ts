/** Embed widget configuration, parsed from URL query params. */
export interface EmbedConfig {
  apiKey: string;
  mode: "quick" | "standard" | "ultra";
  tier: string;
  theme: "light" | "dark";
  headless: boolean;
  locale: string;
}

/** Result of a successful avatar creation. */
export interface AvatarResult {
  jobId: string;
  glbUrl: string;
  avatarId: string;
  flameParams?: {
    shape: number[];
    expression: number[];
    pose: number[];
  };
  sizeBytes: number;
}
