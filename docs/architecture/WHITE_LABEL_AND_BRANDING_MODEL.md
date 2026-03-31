# White-Label and Branding Model

## Overview

The Avatar SDK supports full white-labeling so developers can present capture and avatar generation as part of their own brand experience.

## Branding Layers

### Layer 1: SDK Capture UI

| Element | Customizable | Default |
|---------|-------------|---------|
| Background color | Yes | System default |
| Accent color | Yes | Platform blue |
| Text color | Yes | System default |
| Font family | Yes | System default |
| Logo (header) | Yes | None |
| Logo (watermark) | Yes (removable on Pro+) | Platform logo |
| Capture overlay shape | Yes (oval/rect/none) | Oval face guide |
| Progress indicator style | Yes (circular/linear/dots) | Circular |
| Button style | Yes (rounded/square/pill) | Rounded |

### Layer 2: Guidance Text

| Element | Customizable | Default |
|---------|-------------|---------|
| Language | Yes (i18n keys) | English |
| Tone of voice | Yes (formal/casual/fun) | Casual |
| Custom instructions | Yes (per-step) | Platform defaults |
| Error messages | Yes | Platform defaults |
| Completion message | Yes | "Your avatar is ready!" |

### Layer 3: Processing UI

| Element | Customizable | Default |
|---------|-------------|---------|
| Loading animation | Yes (Lottie/GIF URL) | Platform spinner |
| Progress text | Yes | "Creating your avatar..." |
| Estimated time display | Yes (show/hide) | Shown |
| Cancel button | Yes (show/hide) | Shown |

### Layer 4: Result Presentation

| Element | Customizable | Default |
|---------|-------------|---------|
| 3D viewer | Yes (enable/disable) | Enabled |
| Share button | Yes | Disabled |
| Download button | Yes | Enabled |
| Custom CTA button | Yes (text + callback) | None |

## Configuration

Branding is set per-app via API or dashboard:
```json
{
  "appId": "app_xxxx",
  "branding": {
    "accentColor": "#FF6B35",
    "backgroundColor": "#1A1A2E",
    "textColor": "#FFFFFF",
    "logoUrl": "https://yourapp.com/logo.png",
    "watermarkEnabled": false,
    "captureOverlay": "oval",
    "language": "en",
    "tone": "casual",
    "loadingAnimation": "https://yourapp.com/loading.json",
    "completionMessage": "Looking great! Your avatar is ready."
  }
}
```

## Hosted Capture Page

For developers who prefer not to embed the SDK:

```
https://capture.morphaze.com/start?
  app_id=app_xxxx&
  user_id=usr_abc&
  mode=standard&
  callback=https://yourapp.com/avatar-ready&
  theme=dark&
  locale=en
```

The hosted page applies the developer's branding configuration automatically.

## Co-Branding Rules

| Plan | Branding Level |
|------|---------------|
| Free | "Powered by [Platform]" watermark required |
| Pro | Watermark removable, custom accent color + logo |
| Enterprise | Full white-label, no platform branding, custom domain option |

## Asset Branding

Output assets (GLB, renders) can optionally include:
- Developer's attribution metadata in GLB extras
- Custom watermark on preview renders (Free plan)
- Custom filename patterns for downloads

## Localization

The SDK ships with:
- English (default)
- Spanish, French, German, Japanese, Korean, Chinese (Simplified), Arabic, Portuguese, Hindi
- Developer can override any string via i18n key map
- RTL layout support for Arabic, Hebrew
