# Avatar Platform SLO Definitions

Service Level Objectives for the Avatar platform. These SLOs define the reliability targets that the engineering and operations teams commit to maintaining.

## SLO Summary

| SLO | Target | Measurement Window | Metric Source |
|-----|--------|-------------------|---------------|
| Reconstruction success rate | >= 95% | Rolling 7 days | `reconstruction_completed / (reconstruction_completed + reconstruction_failed)` |
| Reconstruction p95 latency | < 30 seconds | Rolling 1 hour | `reconstruction_duration_ms` histogram p95 |
| Webhook delivery rate | >= 99% | Rolling 24 hours | `webhook_delivered / (webhook_delivered + webhook_failed)` |
| API availability | >= 99.9% | Rolling 30 days | Health check success rate from external prober |
| Conform success rate | >= 90% | Rolling 7 days | `conform_completed / (conform_completed + conform_failed)` |
| Billing accuracy | 100% (zero drift) | Per reconciliation run | `reconciliation_drift == 0` for all orgs |

## Detailed Definitions

### 1. Reconstruction Success Rate (>= 95%)

- **What it measures:** Percentage of reconstruction jobs that reach READY status without failing.
- **Excludes:** Jobs cancelled by the user, jobs rejected by quality review (these are "correct" failures).
- **Error budget:** 5% of jobs may fail in a 7-day window before alerting triggers.
- **Escalation:** If the rate drops below 90%, a critical PagerDuty alert fires.

### 2. Reconstruction p95 Latency (< 30s)

- **What it measures:** 95th percentile wall-clock time from job submission to READY status.
- **Excludes:** Time spent in manual review queue.
- **Escalation:** Warning alert at p95 > 30s; critical at p95 > 60s.

### 3. Webhook Delivery Rate (>= 99%)

- **What it measures:** Percentage of webhooks delivered successfully (2xx response) within retry window.
- **Retry policy:** Up to 5 retries with exponential backoff over 24 hours.
- **Escalation:** Warning alert if delivery rate drops below 99% over 15 minutes.

### 4. API Availability (>= 99.9%)

- **What it measures:** Percentage of health checks returning 200 from external prober (e.g., Pingdom, UptimeRobot).
- **Budget:** ~43 minutes of downtime per month.
- **Escalation:** Critical alert after 3 consecutive failed health checks (approx. 3 minutes).

### 5. Conform Success Rate (>= 90%)

- **What it measures:** Percentage of MetaHuman conform jobs that complete without error.
- **Excludes:** Jobs where the input reconstruction itself failed.
- **Escalation:** Warning alert below 90%; critical below 75%.

### 6. Billing Accuracy (100%, Zero Drift)

- **What it measures:** Every completed reconstruction job has exactly one `avatar.created` billing event.
- **Tolerance:** Zero. Any drift is a critical billing incident.
- **Escalation:** Immediate PagerDuty alert on non-zero drift; finance team notified.
