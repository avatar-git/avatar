# Security Runbook

## Secret Rotation

### Tool Token Secret
1. Set new `TOOL_TOKEN_SECRET` env var
2. Restart server — new tokens use new secret
3. Old tokens expire within 5 minutes (max TTL)
4. No manual invalidation needed

### Webhook Secrets
1. Generate new secret for tenant
2. Update `Organization.webhookSecret` in DB
3. Notify developer to update their verification code
4. Both old and new secrets can be valid during rotation window

### R2 Credentials
1. Generate new R2 API keys in Cloudflare dashboard
2. Update `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` env vars
3. Restart server — no outstanding signed URLs affected (they use the old signing)

## Debugging Token Failures

1. Check security audit log: `grep TOOL_TOKEN /var/log/security.json`
2. Common causes:
   - `TOOL_TOKEN_EXPIRED`: Token older than 5 minutes → normal, orchestrator should mint fresh
   - `TOOL_TOKEN_REPLAYED`: Same JTI used twice → investigate if orchestrator has retry bug
   - `TOOL_NOT_AUTHORIZED`: Tool not in allowed_tools → check orchestrator's tool list for this workflow

## Handling Replay Alerts

1. Single replay: likely orchestrator retry → no action needed
2. Repeated replays from same tenant: investigate → possible token theft
3. Replays across tenants: critical → rotate TOOL_TOKEN_SECRET immediately

## Tenant Scoping Failures

1. Check `TENANT_ACCESS_DENIED` events in security log
2. Verify the resource's org_id matches the requesting tenant
3. If legitimate: the API route may not be scoping queries correctly
4. If suspicious: investigate API key compromise

## Webhook Investigation

1. Check `WebhookDelivery` table for delivery attempts
2. Verify signature: `echo -n "$BODY" | openssl dgst -sha256 -hmac "$SECRET"`
3. Check dead-letter queue for failed deliveries
4. Replay: call `replayDeadLetter(eventId, endpoint)` from admin API
