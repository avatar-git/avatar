# Avatar Platform Operations Runbook

## 1. Checking System Health

**Endpoint:** `GET /health`

```bash
curl -s https://api.avatar.example.com/health | jq .
```

- `healthy`: all subsystems operational.
- `degraded`: one subsystem failing (non-critical).
- `unhealthy`: two or more subsystem failures.

**Action on unhealthy:** Check individual subsystem statuses in the `checks` object, then follow the relevant section below.

---

## 2. Investigating Failed Reconstructions

1. Query recent failures:
   ```sql
   SELECT id, org_id, status, error_message, created_at
   FROM reconstruction_jobs
   WHERE status = 'FAILED'
   ORDER BY created_at DESC LIMIT 20;
   ```
2. Check structured logs filtered by `jobId`:
   ```bash
   grep '"jobId":"<JOB_ID>"' /var/log/avatar/server.log | jq .
   ```
3. Common failure causes:
   - **Invalid input images:** check `error_message` for validation details.
   - **GPU OOM:** look for `CUDA out of memory` in worker logs.
   - **Timeout:** job exceeded max duration; check queue depth for backlog.
4. To retry a failed job, call `POST /api/v1/jobs/{jobId}/retry`.

---

## 3. Replaying Failed Webhooks

1. List failed deliveries:
   ```sql
   SELECT id, job_id, endpoint_url, status_code, attempts, last_attempt_at
   FROM webhook_deliveries
   WHERE status = 'FAILED'
   ORDER BY last_attempt_at DESC LIMIT 50;
   ```
2. Manual replay:
   ```bash
   curl -X POST https://api.avatar.example.com/api/v1/webhooks/{deliveryId}/replay
   ```
3. Bulk replay all failed webhooks from the last 24 hours:
   ```bash
   curl -X POST https://api.avatar.example.com/api/v1/webhooks/replay-failed \
     -H "Content-Type: application/json" \
     -d '{"since": "24h"}'
   ```

---

## 4. Running Billing Reconciliation

Reconciliation compares `avatar.created` billing events against completed reconstruction jobs.

- **Automated:** Runs hourly via cron. Results logged to structured logs with `service: "billing-reconciliation"`.
- **Manual:**
  ```bash
  curl -X POST https://api.avatar.example.com/api/internal/billing/reconcile
  ```
- **Investigate drift:** If `drift != 0`, check for:
  - Duplicate event emission (double `avatar.created` for one job).
  - Missing events (job completed but event not emitted -- check for crashed workers).
  - Timing edge cases around month boundaries.

---

## 5. Investigating Queue Backlogs

1. Check the `active_jobs` gauge on the metrics dashboard or:
   ```bash
   curl -s https://api.avatar.example.com/metrics | jq '.gauges["active_jobs"]'
   ```
2. If backlog is growing:
   - Check worker health: are workers consuming from the queue?
   - Check for stuck jobs: `SELECT * FROM reconstruction_jobs WHERE status = 'PROCESSING' AND updated_at < NOW() - INTERVAL '10 minutes';`
   - Scale workers if traffic spike is legitimate.
3. Stuck jobs can be force-failed:
   ```sql
   UPDATE reconstruction_jobs SET status = 'FAILED', error_message = 'Timed out (manual)' WHERE id = '<JOB_ID>';
   ```

---

## 6. Debugging Mistral Review Failures

1. Check the `mistral_review_failed` counter spike in metrics.
2. Look for Mistral API errors in logs:
   ```bash
   grep '"service":"mistral-review"' /var/log/avatar/server.log | grep '"level":"error"' | tail -20
   ```
3. Common issues:
   - **Rate limiting:** Mistral returns 429. Back off and retry.
   - **API key expired:** Check `MISTRAL_API_KEY` env var.
   - **Model unavailable:** Mistral outage. Jobs queue for manual review.
4. When Mistral is down, the system falls back to manual review queue.

---

## 7. Handling Manual Review Escalations

1. Reviews needing human attention appear in the admin dashboard under "Review Queue".
2. They are also queryable:
   ```sql
   SELECT * FROM quality_reviews WHERE status = 'NEEDS_MANUAL_REVIEW' ORDER BY created_at ASC;
   ```
3. Review the validation render and checklist, then approve or reject via the admin API:
   ```bash
   curl -X POST https://api.avatar.example.com/api/internal/reviews/{reviewId}/decide \
     -d '{"decision": "approve"}'  # or "reject"
   ```

---

## 8. Checking Conform Pipeline Status

1. View active conform jobs:
   ```sql
   SELECT id, reconstruction_job_id, status, worker_id, started_at
   FROM conform_jobs
   WHERE status IN ('QUEUED', 'PROCESSING')
   ORDER BY started_at ASC;
   ```
2. Check Unreal Worker health via the health endpoint:
   ```bash
   curl -s https://api.avatar.example.com/health | jq '.checks.unrealWorker'
   ```
3. If conform is failing consistently, check:
   - Unreal Engine worker pod/container logs.
   - Network connectivity between server and Unreal Worker.
   - MetaHuman DNA compatibility version mismatches.
