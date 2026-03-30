# Capabilities

Honest accounting of what Morphaze Avatar Studio can and cannot do, as of March 2026.

---

## What Works Today

- **Browser-native FLAME mesh generation from photo** -- Upload a face photo and get a FLAME topology mesh rendered in the browser. No server round-trip required for the default flow.

- **Real-time face shape editing (6 PCA sliders)** -- Adjust face width, jaw shape, nose length, and other principal components interactively. Changes update the 3D mesh in real time.

- **Photo texture projection onto 3D mesh** -- The uploaded photo is projected as a texture onto the generated FLAME mesh using UV-aware barycentric rasterization, giving the avatar a recognizable likeness.

- **GLB export with mesh + texture + ARKit weight metadata** -- Export the avatar as a GLB file containing the mesh geometry, projected texture, and ARKit blendshape weight metadata.

- **WebGPU/WebGL 3D rendering with PBR materials** -- The 3D viewport uses Three.js and React Three Fiber with physically-based rendering materials. Falls back from WebGPU to WebGL automatically.

- **Offline-capable after first load** -- A Service Worker caches assets and IndexedDB stores user data, so the app works without a network connection after the initial load.

- **12-language i18n framework** -- Internationalization infrastructure supports 12 languages. English and Arabic translations are complete; the remaining 10 languages have framework support but incomplete translations.

- **Zero server cost for default flow** -- The entire photo-to-avatar-to-export pipeline runs client-side. No backend services are required for the core experience.

---

## What's Planned (Not Yet Implemented)

- **Photo-derived shape parameters** -- Currently the FLAME shape coefficients use placeholder values rather than being inferred from the uploaded photo. Real photo-to-shape fitting is not yet wired up.

- **Real face detection and quality validation** -- No face detection runs on the uploaded photo. The app does not validate whether the image contains a face, whether it is well-lit, or whether it is front-facing.

- **VRM and FBX export formats** -- Only GLB export is functional. VRM and FBX exporters are stubbed but not implemented.

- **Morph target geometry in GLB exports** -- The exported GLB contains ARKit weight metadata but does not include actual morph target (blendshape) geometry. Importing apps cannot animate the blendshapes from the export alone.

- **Skeleton/joint hierarchy in exports** -- Exported meshes have no skeleton or joint data. They cannot be used directly for body animation in game engines without manual rigging.

- **Server-enhanced tier with MICA/DECA inference** -- The `.env.example` references HuggingFace spaces for MICA, DECA, and other ML models. These server-side inference pipelines are configured but not integrated into the user-facing flow.

- **Auth UI (login, signup)** -- Supabase auth is configured in environment variables but the login and signup screens are not functional.

- **Dashboard with real API integration** -- A dashboard package exists but is not connected to live data or backend APIs.

- **Full translations for 10 additional languages** -- The i18n framework supports 12 languages but only English and Arabic have complete translation files. The other 10 need full translation passes.
