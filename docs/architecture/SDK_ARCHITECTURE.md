# SDK Architecture

## Overview

The Avatar platform provides three official SDK surfaces for third-party developers:

| SDK | Runtime | Platforms | Plan Required |
|-----|---------|-----------|---------------|
| Web SDK | Browser (JS/TS) | Any modern browser | Paid (Pro+) |
| Unreal Engine SDK | Native UE5 C++/Blueprint | Windows, Mac, consoles | Paid (Pro+) |
| Unity SDK | Unity C# | Android, iOS, WebGL, Windows, Mac | Paid (Pro+) |

iOS and Android are supported through the Unity SDK integration, not as standalone native SDKs.

## Web SDK

**Package:** `@morphaze/avatar-sdk` (npm)
**Plan:** Pro or Enterprise required
**Runtime:** Browser JS/TS, works with any web framework

### Capabilities
- Guided photo capture UI (1/3/9/24 images)
- Real-time face detection and quality feedback
- Upload orchestration with resume
- Job status polling and webhook integration
- 3D preview viewport (Three.js)
- Asset retrieval via signed URLs
- White-label theming and localization

### Integration Modes
| Mode | Description |
|------|-------------|
| Full UI | SDK provides complete capture + preview components |
| Headless | Developer owns UI, SDK provides analysis + upload + API |
| Hosted Capture | Redirect to platform-hosted capture page, receive result via webhook |
| API Only | No client SDK — developer calls REST API directly from backend |

### Typical Flow
```
Developer web app → SDK.init(apiKey) → SDK.startCapture(config)
→ SDK handles camera + guidance + upload → SDK.onComplete(assets)
```

## Unreal Engine SDK

**Package:** Unreal Marketplace plugin or direct integration
**Plan:** Pro or Enterprise required
**Runtime:** Native UE5 C++/Blueprint — NO web browser required

### Key Assumption
The Unreal SDK assumes the user's photos have **already been submitted and processed** via the Web SDK or API. The Unreal SDK consumes the resulting identity package or conformed MetaHuman asset.

### Capabilities
- Load conformed MetaHuman character from platform API
- Apply identity package to MetaHuman template in-engine
- Avatar editor (skin tone, hair, accessories) without browser
- Live Link Face integration for real-time animation
- Export to UE asset, FBX, or runtime-ready formats
- Direct API access for job status, asset retrieval

### Typical Flow
```
Web/Mobile capture → Platform API processes photos →
Unreal SDK fetches conformed MetaHuman → In-engine editor → Production use
```

### Not Included
- Photo capture (handled by Web SDK or Unity SDK)
- Server-side reconstruction (handled by platform)
- Browser-based UI

## Unity SDK

**Package:** Unity Package Manager or .unitypackage
**Plan:** Pro or Enterprise required
**Runtime:** Unity C#

### Supported Platforms
| Platform | Status | Notes |
|----------|--------|-------|
| Android | Supported | Camera capture + upload + preview |
| iOS | Supported | Camera capture + upload + preview |
| WebGL | Supported | Browser-based capture + preview |
| Windows Standalone | By request | Editor + runtime |
| Mac Standalone | By request | Editor + runtime |

### Capabilities
- Native camera capture with pose guidance
- Real-time face detection (via Unity's AR Foundation or bundled detector)
- Photo upload orchestration
- Job status polling
- 3D avatar preview in Unity scene
- Asset import (GLB → Unity prefab)
- Customization UI components

### Typical Flow
```
Unity app → SDK.StartCapture() → SDK uploads photos →
Platform reconstructs → SDK.OnAvatarReady(prefab) → Use in Unity scene
```

## Shared Protocol

All SDKs communicate via the same REST API:
```
POST   /v1/sessions              Create capture session
POST   /v1/sessions/:id/frames   Upload capture frame
POST   /v1/jobs/reconstruct      Start reconstruction
GET    /v1/jobs/:id              Poll job status
GET    /v1/assets/:id            Get asset download URLs
DELETE /v1/users/:id/data        Delete user data (GDPR)
```

## Authentication
- All SDKs require a paid-plan API key: `Authorization: Bearer ak_live_xxxx`
- Test keys (`ak_test_*`) access sandbox environment
- Unreal SDK uses OAuth2 or API key stored in project settings
- Unity SDK uses API key configured in editor inspector

## Capture Session Lifecycle
```
CREATED → IN_PROGRESS → MINIMUM_COVERAGE → UPLOADING → SUBMITTED
    ↓                                                      ↓
  EXPIRED                                             PROCESSING
                                                          ↓
                                                     COMPLETED / FAILED
```

## Event Model

| Event | Web SDK | Unity SDK | Unreal SDK |
|-------|---------|-----------|------------|
| onCaptureStarted | JS callback | C# event | Blueprint delegate |
| onFrameAnalyzed | JS callback | C# event | — (no capture) |
| onUploadProgress | JS callback | C# event | — |
| onJobComplete | JS callback / webhook | C# event / webhook | Blueprint delegate / webhook |
| onAssetReady | JS callback | C# event | Blueprint delegate |
| onError | JS callback | C# event | Blueprint delegate |

## Plan Requirements

| Feature | Free | Pro | Enterprise |
|---------|------|-----|-----------|
| Web SDK access | No | Yes | Yes |
| Unity SDK access | No | Yes | Yes |
| Unreal SDK access | No | Yes | Yes |
| API access | No | Yes | Yes |
| Standard avatar output | — | Yes | Yes |
| MetaHuman-ready package | — | Yes | Yes |
| MetaHuman conform | — | — | Yes |
| Custom MetaHuman templates | — | — | Yes |
| Live Link integration | — | — | Yes |
| White-label branding | — | Partial | Full |
