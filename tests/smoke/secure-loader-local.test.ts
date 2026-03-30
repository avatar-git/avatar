/**
 * Secure Avatar Loader — Local GLB Support Validation
 *
 * Verifies that SecureAvatarLoader exposes a loadLocal(ArrayBuffer)
 * method for browser-native GLB buffers, while the original
 * load(delivery) path remains unchanged for R2-hosted encrypted assets.
 */

import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";

const ROOT = path.resolve(__dirname, "../..");
const loaderSource = fs.readFileSync(
  path.join(ROOT, "packages/render/src/secure-avatar-loader.ts"),
  "utf-8"
);

describe("SecureAvatarLoader supports local GLB buffers", () => {
  it("exports loadLocal method that accepts ArrayBuffer", () => {
    expect(loaderSource).toContain(
      "async loadLocal(glbBuffer: ArrayBuffer): Promise<LoadResult>"
    );
  });

  it("loadLocal skips fetch — no fetch() call in its body", () => {
    // Extract the loadLocal method body (from signature to the next top-level method)
    const loadLocalStart = loaderSource.indexOf("async loadLocal(");
    const loadMethodStart = loaderSource.indexOf("async load(delivery:", loadLocalStart);
    const loadLocalBody = loaderSource.slice(loadLocalStart, loadMethodStart);

    expect(loadLocalBody).not.toContain("await fetch(");
    expect(loadLocalBody).not.toContain("response.arrayBuffer()");
  });

  it("loadLocal skips decryption — no decryptInWorker call", () => {
    const loadLocalStart = loaderSource.indexOf("async loadLocal(");
    const loadMethodStart = loaderSource.indexOf("async load(delivery:", loadLocalStart);
    const loadLocalBody = loaderSource.slice(loadLocalStart, loadMethodStart);

    expect(loadLocalBody).not.toContain("decryptInWorker");
    expect(loadLocalBody).not.toContain("decryptMainThread");
    expect(loadLocalBody).not.toContain("encryption");
  });

  it("loadLocal still validates glTF magic header", () => {
    const loadLocalStart = loaderSource.indexOf("async loadLocal(");
    const loadMethodStart = loaderSource.indexOf("async load(delivery:", loadLocalStart);
    const loadLocalBody = loaderSource.slice(loadLocalStart, loadMethodStart);

    expect(loadLocalBody).toContain("0x67");
    expect(loadLocalBody).toContain("glTF magic header");
  });

  it("loadLocal calls parseGLB for GLB parsing", () => {
    const loadLocalStart = loaderSource.indexOf("async loadLocal(");
    const loadMethodStart = loaderSource.indexOf("async load(delivery:", loadLocalStart);
    const loadLocalBody = loaderSource.slice(loadLocalStart, loadMethodStart);

    expect(loadLocalBody).toContain("await this.parseGLB(glbBuffer)");
  });

  it("loadLocal applies skeleton preview and material reveal", () => {
    const loadLocalStart = loaderSource.indexOf("async loadLocal(");
    const loadMethodStart = loaderSource.indexOf("async load(delivery:", loadLocalStart);
    const loadLocalBody = loaderSource.slice(loadLocalStart, loadMethodStart);

    expect(loadLocalBody).toContain("this.showSkeletonFirst(scene)");
    expect(loadLocalBody).toContain("await this.applyMaterialsAndReveal(scene)");
  });

  it("loadLocal returns LoadResult with scene, clips, loadTimeMs", () => {
    const loadLocalStart = loaderSource.indexOf("async loadLocal(");
    const loadMethodStart = loaderSource.indexOf("async load(delivery:", loadLocalStart);
    const loadLocalBody = loaderSource.slice(loadLocalStart, loadMethodStart);

    expect(loadLocalBody).toContain("scene,");
    expect(loadLocalBody).toContain("clips,");
    expect(loadLocalBody).toContain("loadTimeMs:");
  });

  it("original load(delivery: DeliveryPayload) method still exists", () => {
    expect(loaderSource).toContain(
      "async load(delivery: DeliveryPayload): Promise<LoadResult>"
    );
  });

  it("original load method still fetches from CDN and decrypts", () => {
    const loadStart = loaderSource.indexOf("async load(delivery: DeliveryPayload)");
    const decryptStart = loaderSource.indexOf("private decryptInWorker", loadStart);
    const loadBody = loaderSource.slice(loadStart, decryptStart);

    expect(loadBody).toContain("await fetch(delivery.glbUrl)");
    expect(loadBody).toContain("await this.decryptInWorker(");
    expect(loadBody).toContain("delivery.encryption.xorKey");
  });

  it("DeliveryPayload type requires glbUrl and encryption, glbBuffer is a method param not interface field", () => {
    expect(loaderSource).toContain("glbUrl: string;");
    expect(loaderSource).toContain("encryption: {");
    expect(loaderSource).toContain("xorKey: number;");
    // glbBuffer is passed to loadLocal() as a parameter, NOT added to DeliveryPayload
    const dpBlock = loaderSource.match(/interface DeliveryPayload\s*\{([^}]+)\}/);
    expect(dpBlock).toBeTruthy();
    expect(dpBlock![1]).not.toContain("glbBuffer");
    // But loadLocal method does accept glbBuffer
    expect(loaderSource).toContain("loadLocal(glbBuffer: ArrayBuffer)");
  });
});
