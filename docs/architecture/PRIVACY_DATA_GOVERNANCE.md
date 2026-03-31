# Privacy and Data Governance

## Biometric Data Sensitivity

Face images and identity embeddings are biometric data. The platform treats all face-related data with the highest sensitivity classification.

### Data Classification

| Data Type | Sensitivity | Retention | Encryption |
|-----------|------------|-----------|------------|
| Raw face images | HIGH (biometric) | Session + configurable retention | AES-256 at rest, TLS 1.3 in transit |
| Face crops (aligned) | HIGH | Job lifetime + retention | AES-256 at rest |
| ArcFace embeddings (512-dim) | HIGH (biometric identifier) | NOT retained after job completion by default | Encrypted in memory during processing |
| FLAME shape params | MEDIUM (derived biometric) | Asset retention period | AES-256 at rest |
| Reconstructed mesh | MEDIUM | Asset retention period | AES-256 at rest |
| Albedo texture | HIGH (facial appearance) | Asset retention period | AES-256 at rest |
| Landmarks (468/68 points) | MEDIUM | Job lifetime + retention | Standard |
| Session metadata | LOW | 90 days | Standard |
| Job logs | LOW | 90 days | Standard |

### Consent Requirements

Before any face capture, the SDK must:
1. Display clear consent prompt explaining data usage
2. Obtain explicit opt-in (not pre-checked)
3. Provide link to privacy policy
4. Allow opt-out at any time
5. Support per-purpose consent (capture, reconstruction, storage, animation)

Consent is collected by the developer's app via SDK-provided UI components. The platform records consent metadata (timestamp, version, scope) but does NOT store the consent text itself.

### Data Flow and Residency

```
User Device → (TLS 1.3) → Upload API → (encrypted) → Processing Worker → (encrypted) → Asset Storage
                                                                                           ↓
                                                                              Developer Retrieval (signed URL)
```

All data is encrypted in transit (TLS 1.3) and at rest (AES-256). Processing workers operate in isolated containers with no persistent storage.

### Retention Policy

| Tier | Default Retention | Configurable Range | Auto-Delete |
|------|------------------|-------------------|-------------|
| Free | 7 days | 1-7 days | Yes |
| Pro | 30 days | 7-90 days | Yes |
| Enterprise | 90 days | 7-365 days | Yes |

After retention expiry:
- All raw images: permanently deleted
- All derived assets: permanently deleted
- Embeddings: already deleted (not retained past processing)
- Metadata: anonymized, retained for analytics (no biometric content)

### Right to Erasure (GDPR Article 17)

Developer calls `DELETE /v1/users/:userId/data` to trigger full purge:
1. All raw images for that user → deleted
2. All reconstructed assets → deleted
3. All embeddings → already deleted (not retained)
4. All session/job records → anonymized
5. Confirmation webhook: `user.data.deleted`
6. Completion target: < 72 hours

### Regional Compliance

| Region | Regulation | Requirements |
|--------|-----------|-------------|
| EU/EEA | GDPR | Consent, right to erasure, data portability, DPA |
| California | CCPA/CPRA | Opt-out, disclosure, deletion |
| Illinois | BIPA | Written consent for biometric data, no sale, retention limits |
| Canada | PIPEDA | Consent, limited retention, security safeguards |
| Brazil | LGPD | Consent, purpose limitation, data subject rights |

Enterprise plans support data residency configuration (EU-only processing).

### Face Image Handling Policy

- Images are processed in ephemeral containers
- No persistent storage of raw images beyond retention window
- No cross-tenant access to face data
- No use of face data for model training without explicit separate consent
- No sale or transfer of biometric data to third parties
- Embeddings are computed in-memory and discarded after job completion (unless explicitly retained by Enterprise config)

### Developer Responsibilities

Developers using the SDK must:
1. Obtain user consent before initiating capture
2. Display privacy notice per applicable law
3. Handle deletion requests from their users (via API)
4. Not store raw face images longer than necessary in their own systems
5. Not reverse-engineer identity embeddings
6. Comply with applicable biometric privacy laws in their jurisdiction
