/**
 * Capacitor Configuration — Mobile App Shell
 *
 * Wraps the Next.js web app into iOS/Android native shells.
 * Same code, same Workers, same WebGPU. Zero rewrite.
 *
 * Deployment path:
 *   1. PWA now ($0) — works on iOS Safari 26+ / Android Chrome 121+
 *   2. Capacitor wrap later ($124 for App Store) when native presence needed
 *
 * Native plugins used:
 *   - Camera: selfie capture for avatar creation
 *   - Haptics: feedback during 360° guided capture
 *   - Share: share avatar GLB/image
 *   - Filesystem: export avatar to device storage
 *
 * WebGPU in Capacitor:
 *   - iOS: WKWebView (Safari 26+ engine) → full WebGPU support
 *   - Android: Chrome Custom Tab → full WebGPU support
 *   - Same performance as PWA — WebView uses the same engine
 */

import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "dev.prodya.avatar",
  appName: "Avatar",
  webDir: "apps/web/out", // Next.js static export

  // iOS configuration
  ios: {
    scheme: "Avatar",
    // WKWebView settings for WebGPU
    webContentsDebuggingEnabled: true, // Remove in production
    preferredContentMode: "mobile",
  },

  // Android configuration
  android: {
    // Chrome Custom Tab for WebGPU support
    webContentsDebuggingEnabled: true, // Remove in production
  },

  // Server configuration (for development)
  server: {
    // Use live reload during dev
    url: process.env.NODE_ENV === "development" ? "http://localhost:3000" : undefined,
    cleartext: process.env.NODE_ENV === "development",
  },

  // Plugins
  plugins: {
    // Camera for selfie capture
    Camera: {
      // Permissions requested at first use
    },

    // Haptic feedback during guided capture
    Haptics: {},

    // Share avatar exports
    Share: {},

    // Save GLB to device storage
    Filesystem: {
      // Use Documents directory
    },

    // Splash screen while loading
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: "#0a0a0a",
      showSpinner: true,
      spinnerColor: "#6366f1",
    },
  },
};

export default config;
