import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: [
    "@morphaze/ml-core",
    "@morphaze/flame",
    "@morphaze/avatar",
    "@morphaze/render",
    "@morphaze/workers",
    "@morphaze/avatar-editor-web",
  ],
  webpack: (config) => {
    // ONNX Runtime Web needs these fallbacks
    config.resolve.fallback = {
      ...config.resolve.fallback,
      fs: false,
      path: false,
      crypto: false,
    };
    // Enable Web Workers
    config.module.rules.push({
      test: /\.worker\.ts$/,
      use: { loader: "worker-loader" },
    });
    return config;
  },
  // Headers for SharedArrayBuffer (required for WASM threads) + security headers
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          // WASM/SharedArrayBuffer requirements
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          // Security headers (REM-SEC-006)
          {
            key: "Content-Security-Policy",
            value: "default-src 'self'; script-src 'self' 'unsafe-eval' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data: https:; connect-src 'self' https://*.supabase.co https://*.cloudflare.com wss:; worker-src 'self' blob:; frame-ancestors 'self'",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
