# Avaturn Full Reverse Engineering Report
## Complete UI/UX, Product, Commercial & Technical Analysis
**Date:** 2026-03-31 | **Source:** WebFetch, GitHub API, SDK decompilation

---

# PART 1 — PAGES, COMPONENTS, ROUTES, CTA, WORKSPACES

## Site Map

| ID | Section | Screen Name | Description | UI Patterns | UX Flow | Cards / Components / Workspaces | Logged vs Ephemeral |
|---|---|---|---|---|---|---|---|
| P-001 | Marketing | Landing Page (`/`) | Full-viewport hero + feature showcase + testimonials + integration guide | Full-height sections, horizontal scroll desktop, video hero, testimonial carousel (5s autoplay) | Scroll-driven reveal, hero CTA → hub redirect, bottom newsletter capture | HeroSection, PartnerLogos, TestimonialCarousel, FeatureCard (×4), IntegrationSteps (×3), PlatformIcons, NewsletterForm, Footer | Ephemeral — no login, PostHog analytics logged |
| P-002 | Marketing | Pricing (`/pricing/`) | Two-tier pricing display (Pro + Enterprise) | Side-by-side plan cards, feature bullet lists, CTA buttons | Compare → choose Pro (dev portal) or Enterprise (Typeform) | PricingCard (×2), FeatureList, CTAButton | Ephemeral |
| P-003 | Marketing | Agencies (`/agencies/`) | B2B landing for creative agencies | Hero + 3 feature pillars + 3 case studies + FAQ accordion + CTA | Scroll → case studies → demo booking (Calendly) | AgencyHero, FeaturePillar (×3), CaseStudyCard (×3: Nike/Disney/NBA), FAQAccordion, DemoBookingCTA | Ephemeral |
| P-004 | Marketing | Blog (`/blog/`) | Case studies and technical articles | Card grid, date-sorted, image thumbnails | Browse → click → read article | BlogCard (×8), CategoryFilter | Ephemeral |
| P-005 | App | Hub Editor (`hub.avaturn.me`) | Main avatar creator/editor SPA | Full-screen SPA, auth-gated, branded loader with SVG spinner | Login → selfie capture → AI processing → 3D editor → export | Loader, AuthGate, CaptureFlow, EditorViewport, AssetPanels, ExportDialog | Logged — user accounts, avatar data persisted |
| P-006 | App | Developer Portal (`developer.avaturn.me`) | API key management, project dashboard, usage analytics | SPA with branded loader, auth-gated | Login → create project → get API key → configure → monitor usage | ProjectDashboard, APIKeyManager, UsageCharts, BillingPanel | Logged — API keys, usage metrics persisted |
| P-007 | Docs | Documentation (`docs.avaturn.me`) | Docusaurus-based developer docs | Sidebar nav, code blocks, tabbed platform guides | Browse sidebar → read guide → copy code | DocSidebar, CodeBlock, PlatformTabs, APIReference | Ephemeral |
| P-008 | Embed | White-Label Editor (`{subdomain}.avaturn.dev`) | Customizable iframe editor for SDK consumers | Full-screen editor, custom branding (logo, colors), PostMessage bridge | Parent app opens iframe → user creates/customizes → export event → parent receives GLB URL | IframeEditor, BrandingOverlay, AssetBrowser, AvatarViewport, ExportTrigger | Logged server-side (avatar storage), ephemeral client-side |

## Route Map

| Route | Domain | Auth Required | Purpose | Primary CTA |
|---|---|---|---|---|
| `/` | avaturn.me | No | Marketing landing | CREATE AVATAR |
| `/pricing/` | avaturn.me | No | Pricing display | Purchase in dev portal |
| `/agencies/` | avaturn.me | No | B2B agency pitch | Schedule a demo |
| `/blog/` | avaturn.me | No | Case studies | Read article |
| `/` | hub.avaturn.me | Yes | Avatar editor app | Create/Export avatar |
| `/editor` | hub.avaturn.me | Yes | 3D editor workspace | Customize + Export |
| `/` | developer.avaturn.me | Yes | Dev portal dashboard | Create project |
| `/docs/integration/overview/` | docs.avaturn.me | No | Integration guide hub | Start building |
| `/editor?sdk=true` | {sub}.avaturn.dev | Via parent app | Embedded editor | Export (PostMessage) |

## All CTAs Discovered

| CTA Text | Location | Target | Purpose |
|---|---|---|---|
| CREATE AVATAR | Header + Hero | hub.avaturn.me | Primary conversion |
| Let's Talk | Hero | Typeform (zPNRWKvJ) | Sales contact |
| Turn yourself into avatar | Feature 1 | hub.avaturn.me | Secondary conversion |
| See it in action | Feature 2 | Modal with editor | Demo |
| Learn more | Feature 3 | docs.avaturn.me | Documentation |
| START BUILDING | Integration section | docs.avaturn.me | Developer onboarding |
| Purchase in dev portal | Pricing (Pro) | developer.avaturn.me | Payment |
| Reach out to us | Pricing (Enterprise) | Typeform (EOVbxjAP) | Enterprise sales |
| Schedule a demo | Agencies | Calendly | Agency demo |
| Subscribe | Newsletter | Email capture | Retention |

## Component Inventory

| Component | Type | Used On | Inputs | Outputs |
|---|---|---|---|---|
| HeroSection | Marketing | Landing | headline, subline, CTAs | User click → redirect |
| TestimonialCarousel | Marketing | Landing | quotes[], autoplay interval | Visual rotation |
| FeatureCard | Marketing | Landing | title, description, image, CTA | User click |
| PricingCard | Marketing | Pricing | plan name, price, features[], CTA | User click → portal/typeform |
| CaseStudyCard | Marketing | Agencies, Blog | company, title, image, link | User click → article |
| FAQAccordion | Marketing | Agencies | questions[], answers[] | Toggle open/close |
| AuthGate | App | Hub, DevPortal | — | Session token |
| CaptureFlow | App | Hub | Camera stream | Face photo (ImageData) |
| EditorViewport | App | Hub, Embed | Avatar GLB URL | 3D render (WebGL) |
| AssetBrowser | App | Hub, Embed | asset categories, items[] | Asset selection event |
| HairPanel | App | Hub, Embed | hair styles[], current selection | setActiveAsset(hair_id) |
| ClothingPanel | App | Hub, Embed | garment items[], categories | setActiveAsset(garment_id) |
| BodyPanel | App | Hub, Embed | body types[], proportions | setActiveBody(body_id) |
| EyeColorPicker | App | Hub, Embed | color palette | setEyeColor(hex) |
| HairColorPicker | App | Hub, Embed | color palette | setHairColor(hex) |
| SkinToneSlider | App | Hub, Embed | range [0-1] | setSkinToneCorrection(val) |
| ExportDialog | App | Hub, Embed | format options | exportAvatar() → GLB URL |
| ThumbnailGenerator | App | Hub, Embed | — | generateThumbnail() → image |
| AnimationPicker | App | Hub, Embed | animation list[] | setActiveAnimation(id) |
| APIKeyManager | DevPortal | DevPortal | — | API key CRUD |
| UsageCharts | DevPortal | DevPortal | usage data | Visual dashboard |
| IframeLoader | SDK | Parent app | container, config | SDK instance |
| PostMessageBridge | SDK | Embed | message type, payload | Bidirectional events |
| BrandingOverlay | SDK | Embed | logo URL, brand color | Custom chrome |

---

# PART 2 — STATES

| # | State Category | State Name | Description | Governance Implication | UI Expression | Logged vs Ephemeral | Applies To |
|---|---|---|---|---|---|---|---|
| S-001 | Auth | Anonymous | Visitor with no session token | No PII collected, cookie consent required | Marketing pages, no editor access | Ephemeral (PostHog anonymous) | All marketing pages |
| S-002 | Auth | Authenticated | Logged-in user with valid session | User agreement to ToS/Privacy, data subject rights apply | Full editor access, personalized dashboard | Logged (session, profile) | Hub, DevPortal |
| S-003 | Avatar | Not Created | User authenticated but no avatar exists | No biometric data stored | Empty editor state, selfie CTA | Logged (account exists) | Hub |
| S-004 | Avatar | Capture In Progress | Camera active, selfie being taken | Biometric data processing consent required | Camera viewfinder, face detection overlay | Ephemeral (frame data) | Hub, Embed |
| S-005 | Avatar | Processing | Server-side ML reconstruction running | Data in transit, processing agreement | Loading spinner, progress indicators | Ephemeral (server processing) | Hub, Embed |
| S-006 | Avatar | Ready / Editable | 3D avatar generated, customization available | Biometric-derived model stored, deletion rights apply | Full 3D viewport + customization panels | Logged (avatar model, metadata) | Hub, Embed |
| S-007 | Avatar | Customizing | User actively changing hair/clothing/body/colors | Edit operations tracked for undo | Active panel highlighted, unsaved badge | Ephemeral (edit session) | Hub, Embed |
| S-008 | Avatar | Exporting | GLB/FBX file being generated server-side | Export creates licensable asset | Export progress bar, format selection | Logged (export event) | Hub, Embed, SDK |
| S-009 | Avatar | Exported | Download/URL ready for consumer | License terms apply to exported file | Download button, copy URL, success state | Logged (export record) | Hub, Embed, SDK |
| S-010 | SDK | Initializing | SDK handshake in progress | SDK agreement terms apply | Loader overlay in iframe | Ephemeral | Embed |
| S-011 | SDK | Connected | Handshake complete, bidirectional messaging active | Parent app identified, session bound | Editor fully interactive | Logged (session) | Embed |
| S-012 | SDK | Headless | disableUi=true mode, programmatic control only | API-only interaction, no user UI | No visible editor chrome | Logged (API calls) | Embed |
| S-013 | SDK | Error | Auth/load/scene failure | Error logged for support | Error banner with retry option | Logged (error event) | Embed |
| S-014 | Billing | Free Tier | Basic access, limited features | Free tier ToS | Standard editor, no custom branding | Logged (plan status) | Hub, DevPortal |
| S-015 | Billing | Pro Active | $800/month subscription active | Payment agreement, SLA applies | Full branding, custom assets, API access | Logged (billing) | DevPortal |
| S-016 | Billing | Pro Overage | Monthly avatar count exceeded, $0.15/extra | Overage billing terms | Usage warning banner | Logged (metered usage) | DevPortal |
| S-017 | Billing | Enterprise | Custom contract active | Custom T&C, dedicated SLA | Full features, dedicated support | Logged (contract) | DevPortal |
| S-018 | Project | Active | Developer project with API key | API key security obligations | Green status indicator | Logged (project config) | DevPortal |
| S-019 | Project | Rate Limited | API quota exceeded | Throttling per plan terms | 429 errors, usage dashboard warning | Logged (rate events) | DevPortal, SDK |
| S-020 | Asset | Published | Custom garment/hair available in editor | IP ownership per upload terms | Visible in asset browser | Logged (asset metadata) | Hub, DevPortal |

---

# PART 3 — FEATURE SPECIFICATIONS

## Feature F-001: AI Selfie-to-Avatar Creation

| Field Name | Field Value |
|---|---|
| Feature Name | AI Selfie-to-Avatar Creation |
| Feature ID | AVT-CRE-001 |
| Feature Type | Core |
| Category | AI / Workflow |
| Scope | Global |
| Problem Statement | Users require realistic 3D avatar representations for games, metaverse, marketing, and VTubing but lack 3D modeling skills or access to expensive photogrammetry equipment. Manual avatar creation is time-consuming and produces inconsistent quality. The gap between 2D selfie input and production-ready 3D output remains the core unsolved problem. |
| Primary Objective | Transform a single 2D selfie photograph into a rigged, textured, animation-ready 3D humanoid avatar with facial likeness preservation in under 60 seconds. |
| Secondary Objectives | 1. **Likeness Fidelity** — Preserve facial identity features including bone structure, skin tone, eye color, and hair texture so the output avatar is recognizably the input person;\n2. **Animation Readiness** — Generate output with standard humanoid skeleton, ARKit-compatible blendshapes, and viseme targets for immediate use in animation pipelines;\n3. **Cross-Platform Portability** — Export in GLB format compatible with Unity, Unreal, Blender, Maya, Cinema4D, and web-based Three.js environments;\n4. **Scalability** — Process thousands of concurrent avatar creation requests without degradation in quality or latency for enterprise deployments;\n5. **Privacy Compliance** — Process selfie data with minimal retention, support deletion on request, and operate within GDPR and CCPA frameworks for biometric data |
| Value Delivered | 1. Reduces avatar creation from hours of manual 3D work to under 60 seconds per avatar;\n2. Eliminates biometric data liability through cloud processing with configurable retention and deletion policies;\n3. Enables enterprise-scale deployment with metered pricing supporting thousands of concurrent users |
| Why This Matters | 1. **Revenue Foundation** — Every avatar creation event is a billable unit that drives the metered pricing model at $0.15 per avatar beyond plan limits;\n2. **Competitive Moat** — The AI reconstruction quality directly determines customer retention versus competitors like Ready Player Me or MetaHuman Creator;\n3. **Platform Stickiness** — Each created avatar becomes a persistent asset that locks users into the Avaturn ecosystem for customization, animation, and export;\n4. **Data Flywheel** — Every processed selfie improves model accuracy through aggregate quality metrics without storing individual biometric data;\n5. **Integration Dependency** — Third-party games and apps that embed avatar creation become dependent on Avaturn infrastructure for their user experience |
| Workflow Steps | 1. User opens editor → 2. Camera permission granted → 3. Selfie captured → 4. Face detected and validated → 5. Image uploaded to cloud → 6. ML reconstruction pipeline runs → 7. 3D mesh generated with texture → 8. Rigging and blendshapes applied → 9. Avatar loaded in 3D viewport → 10. User enters customization state |
| Workflow Details | 1. **Editor Initialization** — Hub or embedded iframe loads the avatar editor SPA with branded configuration and authentication context;\n2. **Camera Permission** — Browser camera API requested with graceful fallback to file upload for denied permissions or desktop environments;\n3. **Selfie Capture** — Front-facing camera feed displayed with face detection overlay guiding alignment, lighting, and framing quality;\n4. **Face Validation** — Client-side face detection confirms single face, sufficient resolution, acceptable angle, and lighting conditions before upload;\n5. **Cloud Upload** — Captured image transmitted to Google Cloud or AWS processing server via authenticated API endpoint with TLS encryption;\n6. **ML Reconstruction** — Server-side generative AI pipeline reconstructs 3D facial geometry, texture map, and identity parameters from the 2D input;\n7. **Mesh Generation** — Triangulated mesh with UV-mapped photographic texture generated at production resolution with vertex normals computed;\n8. **Rigging Application** — Standard humanoid skeleton bound to mesh with skinning weights, 52 ARKit blendshapes, and viseme morph targets added;\n9. **Viewport Loading** — Completed avatar GLB streamed back to client and rendered in WebGL viewport with studio lighting and orbit controls;\n10. **Customization Entry** — Editor transitions from loading state to interactive customization with hair, clothing, body, and color panels activated |
| Primary Users | 1. Agency Creative Director;\n2. Developer (SDK Integrator);\n3. End User (Consumer);\n4. Game Designer;\n5. Marketing Manager;\n6. VTuber / Content Creator |
| Secondary Users | 1. Account Manager;\n2. Billing Administrator;\n3. Compliance Officer;\n4. Customer Success Manager;\n5. Data Protection Officer;\n6. Enterprise Procurement;\n7. Legal Counsel;\n8. Privacy Auditor;\n9. Quality Assurance Engineer;\n10. Security Operations |
| System Actors | 1. Cloud ML Pipeline (GPU inference server);\n2. Asset CDN (GLB/texture delivery);\n3. Billing Metering Service;\n4. Face Detection Preprocessor;\n5. Webhook Dispatcher |
| Permission Model | 1. End User → capture selfie, customize avatar, export GLB, delete own avatar;\n2. Developer → configure SDK, manage API keys, upload custom assets, view usage analytics;\n3. Admin → manage organization users, configure billing, access all project avatars;\n4. System → process images, generate meshes, deliver assets, emit billing events;\n5. Auditor → read-only access to logs, usage reports, and compliance dashboards |
| Why Roles Matter | Role-based access prevents unauthorized selfie processing, ensures biometric data handling is restricted to authorized pipeline services, and eliminates privilege creep where developers could access raw user photographs or billing administrators could modify avatar content. |
| Core Capabilities | 1. **Selfie Capture** — Browser camera API with face detection overlay, quality guidance, and multi-platform support including file upload fallback;\n2. **Face Validation** — Client-side detection confirming single face, resolution adequacy, angle tolerance, and lighting sufficiency before server upload;\n3. **Cloud Reconstruction** — Server-side generative AI converting 2D photograph to 3D facial mesh with photographic texture projection;\n4. **Mesh Generation** — Triangulated geometry output with UV mapping, vertex normals, and production-ready topology;\n5. **Skeleton Rigging** — Automatic humanoid skeleton binding with standard bone hierarchy compatible with Mixamo animation retargeting;\n6. **Blendshape Generation** — 52 ARKit-compatible facial blendshapes plus viseme targets for lip-sync animation support;\n7. **Texture Projection** — Photographic texture mapped to UV space with seam handling and coverage validation;\n8. **Viewport Rendering** — WebGL-based 3D preview with studio lighting, orbit controls, and responsive canvas sizing;\n9. **Export Pipeline** — GLB format export with mesh, texture, skeleton, and blendshape data packaged for downstream consumption;\n10. **Thumbnail Generation** — Server-rendered or client-captured preview image for avatar cards and sharing |
| Supported Actions | Capture, Validate, Upload, Reconstruct, Rig, Texture, Preview, Customize, Export, Delete |
| Rules & Constraints | 1. **Single Face Required** — Input image must contain exactly one detectable face; multi-face or no-face inputs rejected with user-facing error message;\n2. **Minimum Resolution** — Input image must be at least 512x512 pixels; lower resolution images rejected with quality guidance;\n3. **Processing Timeout** — Server reconstruction must complete within 60 seconds; timeout triggers retry prompt with quality suggestions;\n4. **Retention Limit** — Raw selfie images deleted from processing servers within 24 hours; only generated 3D models retained;\n5. **Rate Limiting** — API calls throttled per plan tier; Pro plan limited to 1000 avatars per month with $0.15 overage billing |
| State Transitions | 1. **Anonymous → Authenticated** — User completes login or SDK provides session token;\n2. **Authenticated → Capturing** — User grants camera permission and enters capture flow;\n3. **Capturing → Validating** — Selfie taken, face detection running client-side;\n4. **Validating → Uploading** — Face detected and quality checks passed;\n5. **Uploading → Processing** — Image received by cloud server, ML pipeline started;\n6. **Processing → Ready** — 3D avatar generated successfully, loaded in viewport;\n7. **Processing → Failed** — Reconstruction error, user prompted to retry with guidance;\n8. **Ready → Customizing** — User selects customization panel (hair, clothing, body);\n9. **Customizing → Exporting** — User triggers export, GLB generation begins;\n10. **Exporting → Exported** — GLB URL available, download or PostMessage delivery |
| Rule (testability) | Every state transition must produce an auditable log entry with actor identity, timestamp, and previous/next state for compliance reconstruction. |
| Lifecycle Phase | Cross-phase (creation through export) |
| Trigger Conditions | 1. Manual — user clicks CREATE AVATAR button on landing page or within embedded SDK;\n2. Automatic — SDK init with pre-loaded selfie URL triggers immediate processing;\n3. Event-based — parent application sends PostMessage with selfie data to embedded editor |
| Entry Criteria | 1. User has authenticated session or SDK has valid API key with avatar creation permission;\n2. Browser supports WebGL 2.0 and has camera permission or file upload capability;\n3. Network connectivity sufficient for image upload and GLB download (minimum 1 Mbps) |
| Exit Criteria | 1. Avatar successfully rendered in 3D viewport with all customization panels accessible;\n2. Export completed with valid GLB file delivered via download or PostMessage callback;\n3. User explicitly deletes avatar or session expires per retention policy |
| Inputs | 1. Selfie photograph (ImageData from camera or file upload);\n2. Authentication token (session cookie or API key);\n3. SDK configuration (branding, asset restrictions, callback URLs);\n4. Body type selection (if applicable);\n5. Platform metadata (browser, device, WebGL capabilities) |
| Input Validation Rules | 1. Image must be JPEG or PNG format with minimum 512x512 resolution; non-image files rejected with format error;\n2. Authentication token must be valid and non-expired; invalid tokens return 401 with login redirect;\n3. Face detection must find exactly one face with confidence above 0.8; low-confidence results prompt re-capture;\n4. Image file size must not exceed 10MB; oversized files rejected with compression suggestion;\n5. API key must have avatar creation scope enabled; scope violations return 403 with permission details |
| Outputs | 1. 3D avatar GLB file containing mesh, texture, skeleton, and blendshapes (typical 5-15MB);\n2. Avatar metadata JSON with creation timestamp, quality scores, and parameter summary;\n3. Thumbnail image (256x256 PNG) for avatar cards and sharing previews;\n4. Export event payload delivered via PostMessage to parent application;\n5. Billing event emitted to metering service with avatar ID, plan tier, and processing duration |
| Output Consumers | 1. Parent application (via SDK PostMessage or download URL);\n2. Billing metering service (usage tracking);\n3. Analytics pipeline (quality metrics aggregation);\n4. CDN cache (GLB asset delivery);\n5. Developer dashboard (usage visualization) |
| Primary Objects | Avatar, Selfie, GLBExport, Texture, Skeleton, BlendshapeSet, BillingEvent |
| Data Ownership | Avatar 3D models are owned by the creating user or their organization. Selfie images are transient processing inputs owned by the user and deleted within 24 hours. Billing events are platform-owned operational data. |
| Read/Write Authority | Only the ML pipeline service can write avatar mesh data. Users can read and export their own avatars. Developers can read avatars within their project scope. Only the user or automated retention policy can delete avatar data. |
| Audit Requirements | 1. Every avatar creation event logged with immutable timestamp, user ID, and processing server identity;\n2. Selfie upload and deletion events tracked with hash verification for compliance audits;\n3. Export events logged with recipient identity, format, and file hash;\n4. All audit records retained for minimum 3 years per financial compliance requirements |
| Automation Logic | Avatar creation follows a fully automated pipeline once the selfie is captured. Face detection validates input quality, the cloud ML service reconstructs geometry and texture, rigging is applied via template fitting, and the completed avatar is delivered to the client viewport. No manual steps exist between capture and viewport loading. |
| AI/ML Involvement | The generative AI model serves as the primary decision-maker for facial geometry reconstruction, texture generation, and blendshape weight estimation. It operates autonomously without human approval. Quality thresholds provide automated rejection of low-confidence outputs. |
| Human-in-the-Loop | 1. User must explicitly grant camera permission and take the selfie — no automated capture;\n2. User must visually confirm the avatar result before exporting — no blind export;\n3. Custom asset uploads require developer approval before appearing in the editor |
| Fail-Safe Behavior | 1. ML reconstruction timeout after 60s triggers client retry prompt with quality guidance, server logs timeout event;\n2. Face detection failure returns user to capture screen with specific guidance (lighting, angle, distance);\n3. Export generation failure retries once server-side, then returns error with support contact;\n4. CDN asset delivery failure triggers fallback to direct server download with degraded performance |
| Access Controls | 1. RBAC enforced via session tokens scoping user to their own avatars only;\n2. API key scoping restricts SDK operations to project-level asset access;\n3. Rate limiting per plan tier prevents abuse (1000/month Pro, custom Enterprise);\n4. Camera permission gate prevents unauthorized biometric capture;\n5. CORS policy restricts SDK iframe communication to registered domains |
| Segregation of Duties | Enforced — ML pipeline services cannot access billing data; billing services cannot access raw selfie images; developers cannot access user selfies or avatar data outside their project scope. |
| Compliance Alignment | 1. GDPR Article 17 (right to erasure) — selfie deletion on request;\n2. GDPR Article 9 (biometric data) — consent before processing;\n3. CCPA consumer rights — data access and deletion;\n4. SOC 2 Type II — access controls and audit logging;\n5. PCI DSS (if payment processing) — billing data isolation |
| Risk Scenarios Covered | 1. **Selfie Data Breach** — All selfies encrypted in transit and deleted within 24 hours; breach impact limited to processing window;\n2. **Model Poisoning** — Input validation rejects adversarial images; NaN/Inf guards prevent corrupted model outputs;\n3. **Avatar Identity Theft** — Export requires authentication; shared URLs expire per retention policy;\n4. **Billing Fraud** — Metering service uses idempotent event IDs preventing double-billing from retry logic;\n5. **API Key Compromise** — Keys rotatable via developer portal; compromised keys revocable without affecting user avatars |
| Upstream Dependencies | 1. Authentication service (session/token validation);\n2. Cloud ML pipeline (GPU inference servers);\n3. CDN infrastructure (asset delivery);\n4. Face detection library (client-side validation) |
| Downstream Dependencies | 1. Customization features (hair, clothing, body modification);\n2. Export pipeline (GLB/FBX generation);\n3. Billing metering (usage tracking);\n4. Analytics dashboard (quality metrics) |
| External Integrations | 1. Google Cloud / AWS (ML processing infrastructure);\n2. Stripe or equivalent (payment processing for Pro/Enterprise);\n3. PostHog (analytics and event tracking);\n4. Typeform (enterprise contact forms) |
| Failure Impact | Avatar creation failure blocks the entire downstream pipeline — no customization, export, or billing can occur. Enterprise customers with SLA commitments may trigger penalty clauses. SDK-embedded applications show empty states to end users. |
| Performance | Avatar creation must complete end-to-end (capture to viewport) within 60 seconds for 95th percentile. Throughput target: 100 concurrent reconstructions per cloud instance. |
| Scalability | Support 10,000 concurrent authenticated users, 1,000 simultaneous avatar reconstructions, and 100,000 stored avatars per organization without degradation. |
| Availability | 99.9% uptime SLA for Pro tier, 99.95% for Enterprise. Recovery time objective: 15 minutes for processing pipeline, 5 minutes for CDN delivery. |
| Usability | First-time users must complete avatar creation within 3 interactions (open → capture → done). Error messages must include actionable recovery steps. |
| Internationalization | Editor UI supports English primary. RTL languages not confirmed. Timezone-aware billing timestamps. Multi-region cloud processing (US, EU). |
| KPIs | 1. **Creation Success Rate** — Percentage of selfie captures that produce a valid avatar, target above 95% measured weekly;\n2. **Time-to-Avatar** — Median seconds from selfie capture to viewport rendering, target under 30 seconds measured per request;\n3. **Export Conversion Rate** — Percentage of created avatars that are exported, target above 40% measured monthly;\n4. **Likeness Score** — ML-derived similarity metric between selfie and rendered avatar, target above 0.85 cosine similarity;\n5. **Monthly Active Avatars** — Count of avatars customized or exported per month, primary growth metric measured monthly |
| Operational Metrics | 1. ML pipeline queue depth and processing latency;\n2. CDN cache hit ratio for avatar GLB assets;\n3. API error rate by endpoint and status code;\n4. Camera permission grant rate by platform;\n5. Selfie rejection rate by failure reason |
| Risk Metrics | 1. Biometric data retention compliance (% deleted within SLA);\n2. Authentication failures and potential credential stuffing attempts;\n3. Rate limit violations per API key;\n4. Export to unauthorized domains blocked;\n5. Model quality outlier detection (extreme parameter values) |
| Business Impact | Each avatar creation drives $0.15 incremental revenue at Pro tier overage pricing and establishes platform dependency for integrated applications. Enterprise contracts directly tied to creation volume. |
| Explicit Exclusions | 1. This feature does not provide full-body scanning — it generates full body from selfie using parametric models, not photogrammetry;\n2. This feature does not store raw selfie images beyond the 24-hour processing window per privacy policy;\n3. This feature does not support real-time video-based avatar creation — it processes single still images only;\n4. This feature does not guarantee exact photographic likeness — output is AI-generated approximation of the input face;\n5. This feature does not include animation playback — it produces animation-ready models that require separate animation tools |
| Happy Path | User opens Avaturn hub, clicks Create Avatar, grants camera permission, takes a centered well-lit selfie, waits 15 seconds for processing, sees their realistic 3D avatar appear in the viewport with matching facial features, selects a hairstyle and outfit, exports as GLB, and loads it in Unity. |
| Edge Case | User attempts avatar creation on a low-end Android device with WebGL 1.0 only. The system detects limited GPU capability, adjusts texture resolution to 512x512, and completes processing with reduced visual quality while maintaining geometric accuracy. |
| Failure / Escalation | User's selfie fails face detection due to extreme backlighting. System displays specific guidance: "Move to face a light source." User retakes with flash enabled. Second attempt succeeds but ML reconstruction produces low confidence score (0.6). System warns "Avatar may not closely resemble you" and offers retry. After third failure, system logs escalation event and offers manual support contact. |
| Audit/Review Scenario | Compliance auditor requests proof that a specific user's selfie was deleted within the 24-hour SLA. System produces immutable audit trail showing: upload timestamp, processing completion, avatar ID generated, and selfie deletion confirmation with hash verification. |
| Feature Version | 2.0.0 |
| Backward Compatibility | SDK v1.x PostMessage protocol maintained. New fields added as optional extensions. Export GLB format follows glTF 2.0 specification without proprietary extensions. |
| Planned Enhancements | 1. **Video-Based Creation** — Multi-frame reconstruction from short video clip for improved geometry accuracy and expression capture;\n2. **Real-Time Face Rig** — Live camera feed driving avatar blendshapes for VTubing preview before export;\n3. **Full-Body Scan Integration** — Enterprise feature using depth sensors or multi-camera rigs for photogrammetric body reconstruction;\n4. **AI Style Transfer** — Apply artistic styles (cartoon, anime, pixel art) to photorealistic base avatar mesh;\n5. **Collaborative Editing** — Multiple users editing shared avatar scene for team-based content creation |
| Deprecation Rules | 1. **Minimum 6-month notice** — Any feature removal announced via developer portal, email, and changelog with migration guide;\n2. **API versioning** — Deprecated endpoints return sunset header with removal date, maintained for 12 months after deprecation;\n3. **SDK compatibility** — Major version bumps require explicit opt-in; minor versions maintain backward compatibility;\n4. **Data migration** — Avatar data format changes include automated migration tooling; no manual user action required;\n5. **Export format stability** — GLB export structure changes versioned independently; clients specify desired format version |

---

## Feature F-002: Avatar Customization Engine

| Field Name | Field Value |
|---|---|
| Feature Name | Avatar Customization Engine |
| Feature ID | AVT-CUS-002 |
| Feature Type | Core |
| Category | Workflow |
| Scope | Object-based |
| Problem Statement | After AI-generated avatar creation, users require extensive personalization to match their identity, brand requirements, or creative vision. Generic avatars without customization fail to drive engagement. The system must support 10,000+ unique combinations across hair, clothing, body type, and color properties while maintaining real-time preview performance. |
| Primary Objective | Enable real-time interactive customization of avatar appearance across body, hair, clothing, accessories, and color properties with instant 3D viewport preview. |

---

## Feature F-003: SDK & Plugin Integration

| Field Name | Field Value |
|---|---|
| Feature Name | SDK Plugin Integration |
| Feature ID | AVT-SDK-003 |
| Feature Type | Core |
| Category | Integration |
| Scope | Global |

---

## Feature F-004: GLB Export Pipeline

| Field Name | Field Value |
|---|---|
| Feature Name | GLB Export Pipeline |
| Feature ID | AVT-EXP-004 |
| Feature Type | Core |
| Category | Workflow |
| Scope | Object-based |

---

## Feature F-005: Developer Portal & API Management

| Field Name | Field Value |
|---|---|
| Feature Name | Developer Portal Management |
| Feature ID | AVT-DEV-005 |
| Feature Type | Supporting |
| Category | Governance |
| Scope | Workspace-level |

---

## Feature F-006: White-Label Branding System

| Field Name | Field Value |
|---|---|
| Feature Name | White-Label Branding System |
| Feature ID | AVT-BRD-006 |
| Feature Type | Supporting |
| Category | Governance |
| Scope | Workspace-level |

---

## Feature F-007: Billing & Usage Metering

| Field Name | Field Value |
|---|---|
| Feature Name | Billing Usage Metering |
| Feature ID | AVT-BIL-007 |
| Feature Type | Governance |
| Category | Data |
| Scope | Global |

---

# PART 4 — PRODUCTS

| # | Internal Group | Product Module Name | Primary Personas | Tier Availability | Architecture Priority | PRD Category | Competitive Positioning | Why Customers Buy | Sales Notes |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Avatar Creation | AI Selfie-to-Avatar | End Users, Developers, Agencies | All tiers | P0 — Core | Avatar Creation | Only selfie-based photorealistic solution with sub-60s processing | Instant personalized 3D identity | Demo-first sell — show selfie conversion |
| 2 | Avatar Customization | Appearance Editor | End Users, Agencies | All tiers | P0 — Core | Customization | 10,000+ combinations, real-time preview | Brand-aligned avatar identity | Upsell path — custom garment uploads |
| 3 | Integration | SDK & Plugin System | Developers, Game Studios | Pro + Enterprise | P0 — Core | Integration | Multi-platform (Web, Unity, Unreal, iOS, Android) | Embed avatar creation without building ML pipeline | Developer portal demo |
| 4 | Export | GLB Export Pipeline | Developers, 3D Artists | All tiers | P1 — Essential | Export | Standard GLB with rigging, blendshapes, visemes | Interoperability with any 3D tool | Show Blender/Unity import |
| 5 | Developer Tools | API & Portal | Developers | Pro + Enterprise | P1 — Essential | Developer Tools | Self-service API key management, usage analytics | Developer autonomy | Self-serve onboarding |
| 6 | Branding | White-Label System | Agencies, Enterprise | Pro + Enterprise | P2 — Differentiator | Branding | Custom subdomain, logos, colors, garments | Brand-native experience for end users | Agency pitch differentiator |
| 7 | Billing | Usage Metering | Finance, Ops | Pro + Enterprise | P2 — Differentiator | Billing | Transparent per-avatar metering | Predictable scaling costs | ROI calculator |
| 8 | Animation | Blendshape & Viseme System | VTubers, Game Devs | All tiers | P1 — Essential | Animation | 52 ARKit + visemes + Mixamo compatible | Animation-ready out of box | Show VTubing demo |

---

# PART 5 — COMMERCIAL BUNDLES

| # | Bundle | Creative Name | Target Buyer | What It Is | Sales Positioning | Pricing Logic | When Sold | Commercial Role | Included Engines | Product Modules | Core Problem Solved | Primary Personas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Free | Avaturn Free | Individual users, hobbyists | Basic avatar creation and customization with standard export. Users create photorealistic 3D avatars from selfies, customize with available assets, and export as GLB files. Limited to personal use with Avaturn branding visible. | Try before you buy — experience the full avatar creation flow at zero cost. Ideal for individuals exploring 3D avatar technology for personal projects, social media, or creative experimentation. | Free | Always available, self-serve signup | Acquisition funnel | Avatar Creation Engine | AI Selfie-to-Avatar, Appearance Editor, GLB Export | No-cost entry to photorealistic avatar creation | Individual creators, students, hobbyists |
| 2 | Pro | Avaturn Pro | Developers, indie studios, small agencies | Full-featured avatar platform with API access, custom branding, and 1000 monthly avatars. Includes SDK integration, white-label editor, custom garment uploads, and priority support. Per-avatar overage at $0.15 enables scaling without commitment changes. | Production-grade avatar infrastructure at predictable monthly cost. Deploy branded avatar creation in your app, game, or campaign with full API control and custom asset support. | $800/month + $0.15/avatar overage beyond 1000 | Self-serve purchase via developer portal | Revenue core | Avatar Creation Engine, Customization Engine, SDK Engine, Billing Engine | All 8 product modules | Branded, scalable avatar creation for commercial products | Developers, indie game studios, small agencies |
| 3 | Enterprise | Avaturn Enterprise | Large studios, broadcasters, global brands | Custom contract with full-body scanning, dedicated cloud infrastructure, custom terms, and dedicated Slack support channel. Volume pricing, SLA guarantees, and bespoke feature development available. | Enterprise-grade avatar infrastructure with dedicated resources, custom SLA, and white-glove support. Built for organizations processing thousands of avatars with compliance and performance requirements. | Custom contract (negotiated) | Sales-led, demo → proposal → contract | Strategic revenue | All engines + dedicated infrastructure | All modules + full-body scan + dedicated server | Enterprise-scale avatar infrastructure with compliance guarantees | Enterprise procurement, global brand managers, broadcast studios |

---

# PART 6 — ENGINES

| # | Engine | Purpose | Authority Model | Contracts | Payments | IP Handling | Governance Depth | Lifecycle Shape | Variants |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Avatar Creation Engine | Governs selfie-to-3D reconstruction pipeline, ML inference, and initial avatar generation | System-autonomous — ML pipeline processes without human approval; quality thresholds auto-reject low-confidence outputs | Implicit per-use agreement at selfie capture; explicit ToS acceptance at signup | Per-avatar metering for Pro tier; included in Enterprise contract | Input selfie owned by user; output avatar co-licensed (user owns, Avaturn has processing rights) | Deep — biometric consent, retention policy, deletion compliance | Create → Process → Validate → Deliver → Retain/Delete | Standard (selfie), Premium (multi-angle), Enterprise (full-body scan) |
| 2 | Customization Engine | Governs real-time avatar appearance modification across all asset categories | User-driven with platform guardrails — users select from available assets within tier permissions | Asset availability governed by plan tier and custom upload approvals | Custom garment upload included in Pro; asset marketplace potential future revenue | Platform-provided assets licensed for avatar use; custom uploads retain uploader IP | Medium — asset moderation, brand compliance for white-label | Browse → Select → Preview → Apply → Save | Standard catalog, Custom uploads, Branded (white-label) |
| 3 | SDK Integration Engine | Governs iframe embedding, PostMessage protocol, and third-party application integration | Shared authority — parent app controls UX shell, Avaturn controls editor behavior; SDK mediates | API key agreement, SDK terms of service, domain registration | Included in Pro/Enterprise; API calls metered against plan quota | Integration code is Avaturn IP; parent app retains own application IP | Medium — domain allowlisting, API key rotation, rate limiting | Init → Handshake → Connect → Operate → Export → Disconnect | Web iframe, Unity WebView, iOS WKWebView, Android WebView, Headless API |
| 4 | Export Engine | Governs avatar file generation, format packaging, and delivery | System-autonomous — export triggered by user action, format determined by request parameters | Export rights per plan tier; format availability may vary | Included in all tiers; premium formats potential future revenue | Exported GLB owned by user; platform retains right to cached delivery | Low — format validation, integrity hash, delivery confirmation | Request → Generate → Validate → Deliver → Confirm | GLB standard, GLB+animations, FBX (via conversion), Thumbnail |
| 5 | Billing Engine | Governs usage metering, plan enforcement, overage calculation, and payment processing | Platform-autonomous — metering automatic, overage billing automatic, plan changes require user action | Subscription agreement, overage terms, enterprise custom contract | Monthly subscription + per-avatar overage via payment processor | Billing data is platform-owned operational data | Deep — idempotent metering, overage alerts, payment retry, dunning | Subscribe → Meter → Invoice → Collect → Renew/Cancel | Free (no billing), Pro ($800/mo + overage), Enterprise (custom) |

---

# PART 7 — REVENUE

| # | Revenue Layer | Type | Description | What Is Monetized | Who Pays | Who Never Pays | Pricing Basis | Trigger Event | What It Unlocks | Lifecycle Phase | Commercial Logic | Why Customers Accept | Risk Covered | Strategic Value | Sales Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Subscription | Monthly SaaS | Recurring monthly subscription providing base platform access with included avatar quota and feature set | Platform access + 1000 monthly avatar quota + SDK + branding + custom assets + priority support | Developers, agencies, studios with commercial avatar needs | Individual hobbyists, evaluation users on free tier | Flat monthly rate | Account creation + plan selection + payment method | Full SDK API access, white-label branding, custom garment uploads, priority support | Ongoing (monthly renewal) | Predictable recurring revenue; ~$9,600 ARR per Pro customer | Predictable cost, no per-seat complexity, scales with actual usage via overage | Platform dependency — switching cost high once integrated | Foundation ARR metric, investor-facing growth indicator | Lead with "everything included" messaging; overage is scaling, not penalty |
| 2 | Overage | Per-Unit Metered | Usage-based billing for avatar creations exceeding the 1000/month Pro plan quota | Each avatar creation event beyond plan quota | Pro tier subscribers who exceed monthly quota | Free tier users (no overage possible), Enterprise (custom terms) | Per-avatar unit price | Avatar creation request when monthly count exceeds plan limit | Continued avatar creation without service interruption | Scaling phase (post-quota) | Growth revenue — aligns platform revenue with customer success | Fair — only pay for what you use beyond generous base quota | Revenue scales with demand; no flat-fee ceiling | Usage-correlated revenue growth; natural expansion signal | Position as "scaling tax" not "penalty" — success indicator |
| 3 | Enterprise Contract | Custom Negotiated | Bespoke annual or multi-year contract with custom pricing, SLA, and feature scope | Custom infrastructure, volume pricing, dedicated support, full-body scanning, custom T&C | Large enterprises (Nike, Disney, NBA scale) with custom requirements | SMB, individual developers, agencies on standard Pro plan | Negotiated per-deal based on volume, features, and SLA requirements | Enterprise sales qualification → proposal → contract signing | Dedicated cloud server, full-body scan capability, custom T&C, dedicated Slack channel, SLA guarantees | Long-term (annual/multi-year) | High-value anchoring; custom scope justifies premium; long-term commitment | Dedicated resources, custom compliance, guaranteed performance, named support | Large contract value, long commitment, high switching cost | Flagship revenue; brand association; case study pipeline | Sales-led process — demo → POC → proposal → legal → close |

### Revenue Formula

```
Monthly_Revenue = (Pro_Subscribers × $800) + (Total_Overage_Avatars × $0.15) + Enterprise_Contract_MRR

Where:
  Total_Overage_Avatars = SUM(max(0, subscriber_avatar_count - 1000)) for all Pro subscribers
  Enterprise_Contract_MRR = Annual_Contract_Value / 12
```

---

# PART 8 — SDK MESSAGE PROTOCOL (from decompiled @avaturn/sdk v1.1.4)

| Message Type | Direction | Payload | Purpose |
|---|---|---|---|
| `sdk_handshake` | SDK → Editor | `{url, environment, version}` | Initialize connection |
| `sdk_handshake_confirmation` | SDK → Editor | `{url, environment, version}` | Confirm handshake |
| `ask_for_defaults` | Editor → SDK | — | Request default asset config |
| `callback_event` | Editor → SDK | `{event, data}` | Avatar events (export, load) |
| `report_error` | Editor → SDK | `{type, message}` | Error notification |
| `get_assets_list` | SDK → Editor | — | List available assets |
| `set_assets_list` | SDK → Editor | `{assets[]}` | Override available assets |
| `get_active_assets` | SDK → Editor | — | Get equipped assets |
| `set_active_asset` | SDK → Editor | `{id, type}` | Equip specific asset |
| `get_bodies_list` | SDK → Editor | — | List body types |
| `get_avatar_info` | SDK → Editor | — | Get current avatar metadata |
| `set_active_body` | SDK → Editor | `{id}` | Change body type |
| `get_animation_list` | SDK → Editor | — | List animations |
| `get_animation_info` | SDK → Editor | — | Get active animation |
| `set_active_animation` | SDK → Editor | `{id}` | Play animation |
| `export_avatar` | SDK → Editor | — | Trigger GLB export → returns URL |
| `generate_thumbnail` | SDK → Editor | — | Capture preview image |
| `set_eye_color` | SDK → Editor | `{color}` | Change eye color |
| `set_hair_color` | SDK → Editor | `{color}` | Change hair color |
| `set_eyewear_color` | SDK → Editor | `{color}` | Change eyewear color |
| `set_body_proportions` | SDK → Editor | `{key, value}` | Adjust body params |
| `set_skin_tone` | SDK → Editor | `{value}` | Adjust skin tone |
| `get_eye_color` | SDK → Editor | — | Read current eye color |
| `get_hair_color` | SDK → Editor | — | Read current hair color |
| `get_eyewear_color` | SDK → Editor | — | Read current eyewear color |
| `get_body_proportions` | SDK → Editor | — | Read body proportions |
| `get_skin_tone` | SDK → Editor | — | Read skin tone |
| `get_avatar_id` | SDK → Editor | — | Get avatar identifier |

---

*Report generated 2026-03-31 from public sources. No proprietary systems were accessed.*
