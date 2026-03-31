# Avaturn Competitive Analysis — Full UI/UX & Technical Audit
**Date:** 2026-03-31
**Source:** WebFetch + GitHub API crawl of avaturn.me, hub.avaturn.me, docs.avaturn.me, developer.avaturn.me, @avaturn/sdk

---

## 1. Domain Map

| Domain | Purpose | Status |
|---|---|---|
| `avaturn.me` | Marketing landing page | Active |
| `hub.avaturn.me` | Avatar creator/editor app (login required) | Active (SPA, loader-only without auth) |
| `developer.avaturn.me` | Developer portal (API keys, projects) | Active (SPA, loader-only without auth) |
| `docs.avaturn.me` | Documentation (Docusaurus) | BROKEN — baseUrl misconfiguration |
| `{subdomain}.avaturn.dev` | White-label editor instances | Active (e.g., `demo.avaturn.dev`) |
| `assets.avaturn.me` | CDN for GLB/texture assets | Active |

---

## 2. Pricing

| Plan | Price | Limits |
|---|---|---|
| **Free** | $0 | Not explicitly stated (implied basic access) |
| **Pro** | **$800/month** | 1,000 avatars/month + $0.15/extra avatar |
| **Enterprise** | Custom | Full-body scan, dedicated server, custom T&C, Slack support |

### Pro features:
- Custom logos and colors (white-label)
- API and SDK for UX/UI customization
- Own user management (no Avaturn login)
- Upload custom garments
- Priority email support

---

## 3. SDK Architecture — @avaturn/sdk v1.1.4

### PostMessage Protocol
Avaturn uses an **iframe-based SDK** with a custom PostMessage bridge:

**Message types (from SDK source):**
```
SDKHandshake          — init handshake
SDKHandshakeConfirmation
CallbackEvent         — avatar events (export, load, etc.)
ReportError           — error reporting

// Asset management
GetAssetList / SetAvailableAssets / GetActiveAssets / SetActiveAsset
GetBodyList / SetAvailableBodies / GetActiveBody / SetActiveBody
GetAnimationList / GetActiveAnimation / SetActiveAnimation

// Customization
SetEyeColor / GetEyeColor
SetHairColor / GetHairColor
SetEyewearColor / GetEyewearColor
SetBodyProportions / GetBodyProportions
SetSkinTone / GetSkinTone
SetParam
GetAvatarId
ExportAvatar
GenerateThumbnail
```

### SDK API Surface
```javascript
const sdk = new AvaturnSDK();

// Init with iframe container + options
await sdk.init(container, {
  url: "https://demo.avaturn.dev",
  iframeClassName: "custom-class",
  disableUi: true,          // headless mode
  defaultAssets: {
    overrideSaved: true,
    assets: [...]
  }
});

// Events
sdk.on("export", (data) => { /* data.url = GLB URL */ });
sdk.on("load", () => { /* avatar loaded */ });
sdk.on("error", (err) => { /* error handling */ });

// Programmatic control
await sdk.setHairColor("#3d2b1f");
await sdk.setEyeColor("#4a86c8");
await sdk.setSkinToneCorrection(0.5);
await sdk.setBodyProportions("height", 1.75);
await sdk.setActiveAsset({ id: "asset_id", type: "clothing" });
await sdk.setActiveBody({ id: "body_type_id" });
await sdk.setActiveAnimation({ id: "idle" });
const avatarUrl = await sdk.exportAvatar(); // returns GLB URL
const thumbnail = await sdk.generateThumbnail();
```

### Iframe embed
```html
<iframe
  src="https://demo.avaturn.dev/editor?sdk=true&noui=true"
  allow="camera *; clipboard-write"
  allowfullscreen
/>
```

---

## 4. Three.js Integration Pattern

From `avaturn-threejs-example`:

```javascript
// Key patterns:
camera.position.set(-2, 1, 3);     // camera far back, Y=1 (chest level)
controls.target.set(0, 1, 0);       // orbit around chest
renderer.shadowMap.enabled = true;
dirLight.intensity = 3;              // strong directional
envMapIntensity = 0.3;               // subtle environment

// Material tweaks
object.material.map.generateMipmaps = false;  // crisp textures at 1k

// HDR environment
"brown_photostudio_01.hdr"           // Poly Haven studio HDR

// Animation: filter to only Hips.position + quaternion tracks
// Uses AnimationObjectGroup for hot-swapping avatars
```

---

## 5. Landing Page UI/UX

### Design system
- **Background:** #010101 (near black)
- **Text:** #ececf0 (light gray)
- **Font:** Montserrat
- **Layout:** Full-viewport sections, horizontal scroll on desktop
- **Breakpoint:** 960px (mobile threshold)
- **Analytics:** PostHog

### Features claimed
1. AI-powered selfie → 3D avatar
2. 10,000+ customization combinations
3. Body types, hairstyles, clothes, accessories
4. Standard humanoid rigging
5. ARKit blendshapes + visemes
6. Mixamo animation compatible
7. Export to Blender, Unity, Unreal, Maya, Cinema4D
8. VTubing support
9. Plugin integration (no-code)

### Case studies / partnerships
- Nike (with Bonjour Lab)
- Disney (cricket broadcasting)
- NBA Charlotte Hornets
- DeepMotion (AI animation)
- Move One (motion capture)

---

## 6. Platform Support

| Platform | Integration Method |
|---|---|
| **Web** | iframe + PostMessage SDK |
| **Three.js** | GLB loader + SDK |
| **Unity** | WebView SDK (C#) |
| **Unreal Engine 5+** | Integration available |
| **iOS** | WKWebView native wrapper |
| **Android** | WebView integration |
| **REST API** | Backend avatar management |

---

## 7. GitHub Repositories

| Repo | Language | Stars | Purpose |
|---|---|---|---|
| avaturn-threejs-example | JS | 25 | Three.js integration demo |
| avaturn-android-example | Java | 14 | Android WebView |
| ios-example | Swift | 6 | iOS WKWebView |
| avaturn-unity-webview-sdk | C# | 5 | Unity WebView |
| pygltflib | Python | 8 | GLB/glTF utility |
| live-docs | MDX | - | Documentation source |

---

## 8. Morphaze vs Avaturn Comparison

| Feature | Avaturn | Morphaze (current) |
|---|---|---|
| **Avatar creation** | Selfie → server-side ML | Selfie → browser-side DECA/FLAME |
| **Processing** | Server (cloud GPU) | Client (WebGPU/WASM) |
| **Mesh quality** | ~50k verts (full body) | 5,023 verts (FLAME head) |
| **Customization** | 10k+ combinations (server assets) | ~50 procedural options |
| **Export** | GLB (server-rendered) | GLB (browser-native) |
| **SDK** | iframe + PostMessage | Direct React component |
| **Pricing** | $800/month Pro | Free tier planned |
| **Body** | Full body with clothing | Head-only (body scaffold) |
| **Animation** | Mixamo + custom | ARKit blendshapes |
| **Privacy** | Server-processed photos | Browser-only (no upload) |
| **White-label** | Custom subdomain | Self-hosted |
| **ML pipeline** | Proprietary server | DECA + FLAME + ISP-PRM (open) |
| **Face parsing** | Unknown (likely server) | BiSeNet 19-class (browser) |
| **Identity verification** | Unknown | ArcFace (browser) |

### Morphaze advantages
1. **Privacy-first** — no photo leaves the browser
2. **Zero server cost** — all ML runs client-side
3. **Open math** — ISP-PRM framework is transparent and extensible
4. **Free tier viable** — no GPU server cost per avatar
5. **Research-grade pipeline** — stabilization, geometry regularizers, semantic regions

### Avaturn advantages
1. **Higher mesh quality** — full body, server GPU rendering
2. **Massive asset library** — 10k+ garments/accessories
3. **Proven enterprise** — Nike, Disney, NBA clients
4. **Mature SDK** — v1.1.4 with comprehensive PostMessage API
5. **Full body** — not just head
