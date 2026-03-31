import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    // Build as a single JS bundle for iframe embedding
    rollupOptions: {
      output: {
        // Single chunk — no code splitting for embed
        manualChunks: undefined,
        entryFileNames: "embed.js",
        chunkFileNames: "embed-[hash].js",
        assetFileNames: "embed-[hash][extname]",
      },
    },
    // Inline CSS into JS for single-file distribution
    cssCodeSplit: false,
  },
  // Base URL for assets when hosted at morphaze.com/embed/
  base: "/embed/",
});
