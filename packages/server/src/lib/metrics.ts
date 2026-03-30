/**
 * Metrics Collector
 *
 * In-memory metrics for platform observability. Tracks counters, gauges, and
 * histograms. In production, export to Prometheus, Datadog, or CloudWatch
 * via the getMetrics() snapshot or a periodic push loop.
 *
 * Counters: monotonically increasing (e.g., reconstruction_started, avatar_created)
 * Gauges: point-in-time values (e.g., active_jobs, queue_depth)
 * Histograms: distribution of values (e.g., reconstruction_duration_ms)
 */

interface CounterEntry {
  value: number;
  labels: Record<string, string>;
}

interface GaugeEntry {
  value: number;
  labels: Record<string, string>;
  updatedAt: string;
}

interface HistogramEntry {
  values: number[];
  labels: Record<string, string>;
}

function labelKey(name: string, labels?: Record<string, string>): string {
  if (!labels || Object.keys(labels).length === 0) return name;
  const sorted = Object.entries(labels).sort(([a], [b]) => a.localeCompare(b));
  return `${name}{${sorted.map(([k, v]) => `${k}="${v}"`).join(',')}}`;
}

export class MetricsCollector {
  private counters = new Map<string, CounterEntry>();
  private gauges = new Map<string, GaugeEntry>();
  private histograms = new Map<string, HistogramEntry>();

  // -------------------------------------------------------------------
  // Counters
  // -------------------------------------------------------------------

  /**
   * Increment a counter by 1 (or by `amount`).
   *
   * Common counters:
   *   reconstruction_started, reconstruction_completed, reconstruction_failed,
   *   conform_submitted, conform_completed, conform_failed,
   *   mistral_review_completed, mistral_review_approved, mistral_review_rejected,
   *   webhook_delivered, webhook_failed,
   *   avatar_created (billable),
   *   api_request
   *
   * Execution origin label (browser-first telemetry):
   *   Add `execution_origin` to distinguish WHERE inference ran:
   *     { execution_origin: 'browser_webgpu' | 'browser_wasm' | 'server_gpu' | ... }
   *   Example: metrics.incrementCounter('reconstruction_completed', { tier: 'standard', execution_origin: 'server_gpu' })
   */
  incrementCounter(name: string, labels?: Record<string, string>, amount = 1): void {
    const key = labelKey(name, labels);
    const existing = this.counters.get(key);
    if (existing) {
      existing.value += amount;
    } else {
      this.counters.set(key, { value: amount, labels: labels ?? {} });
    }
  }

  getCounter(name: string, labels?: Record<string, string>): number {
    return this.counters.get(labelKey(name, labels))?.value ?? 0;
  }

  // -------------------------------------------------------------------
  // Gauges
  // -------------------------------------------------------------------

  /**
   * Set a gauge to an absolute value.
   * Common gauges: active_jobs, queue_depth, model_sessions_loaded
   */
  setGauge(name: string, value: number, labels?: Record<string, string>): void {
    const key = labelKey(name, labels);
    this.gauges.set(key, { value, labels: labels ?? {}, updatedAt: new Date().toISOString() });
  }

  getGauge(name: string, labels?: Record<string, string>): number {
    return this.gauges.get(labelKey(name, labels))?.value ?? 0;
  }

  // -------------------------------------------------------------------
  // Histograms
  // -------------------------------------------------------------------

  /**
   * Record a value in a histogram (e.g., latency in ms).
   * Common histograms: reconstruction_duration_ms, conform_duration_ms, mistral_review_duration_ms
   */
  recordHistogram(name: string, value: number, labels?: Record<string, string>): void {
    const key = labelKey(name, labels);
    const existing = this.histograms.get(key);
    if (existing) {
      existing.values.push(value);
    } else {
      this.histograms.set(key, { values: [value], labels: labels ?? {} });
    }
  }

  /** Compute percentile from a histogram. */
  getPercentile(name: string, percentile: number, labels?: Record<string, string>): number | null {
    const entry = this.histograms.get(labelKey(name, labels));
    if (!entry || entry.values.length === 0) return null;
    const sorted = [...entry.values].sort((a, b) => a - b);
    const idx = Math.ceil((percentile / 100) * sorted.length) - 1;
    return sorted[Math.max(0, idx)];
  }

  // -------------------------------------------------------------------
  // Export
  // -------------------------------------------------------------------

  /**
   * Export all metrics as a JSON-serializable snapshot.
   * Suitable for /metrics endpoint or periodic push to an aggregator.
   */
  getMetrics(): Record<string, unknown> {
    const counters: Record<string, number> = {};
    for (const [key, entry] of this.counters) counters[key] = entry.value;

    const gauges: Record<string, { value: number; updatedAt: string }> = {};
    for (const [key, entry] of this.gauges) gauges[key] = { value: entry.value, updatedAt: entry.updatedAt };

    const histograms: Record<string, { count: number; p50: number | null; p95: number | null; p99: number | null }> = {};
    for (const [key] of this.histograms) {
      histograms[key] = {
        count: this.histograms.get(key)!.values.length,
        p50: this.getPercentile(key, 50),
        p95: this.getPercentile(key, 95),
        p99: this.getPercentile(key, 99),
      };
    }

    return {
      timestamp: new Date().toISOString(),
      counters,
      gauges,
      histograms,
    };
  }

  /**
   * Export metrics in Prometheus text exposition format.
   * Compatible with Prometheus scraping, Grafana Agent, etc.
   */
  toPrometheus(): string {
    const lines: string[] = [];

    for (const [key, entry] of this.counters) {
      const name = key.split('{')[0];
      const labelStr = Object.entries(entry.labels)
        .map(([k, v]) => `${k}="${v}"`)
        .join(',');
      const fullName = labelStr ? `${name}{${labelStr}}` : name;
      lines.push(`# TYPE ${name} counter`);
      lines.push(`${fullName} ${entry.value}`);
    }

    for (const [key, entry] of this.gauges) {
      const name = key.split('{')[0];
      const labelStr = Object.entries(entry.labels)
        .map(([k, v]) => `${k}="${v}"`)
        .join(',');
      const fullName = labelStr ? `${name}{${labelStr}}` : name;
      lines.push(`# TYPE ${name} gauge`);
      lines.push(`${fullName} ${entry.value}`);
    }

    for (const [key, entry] of this.histograms) {
      const name = key.split('{')[0];
      const labelStr = Object.entries(entry.labels)
        .map(([k, v]) => `${k}="${v}"`)
        .join(',');
      const base = labelStr ? `${name}{${labelStr}}` : name;
      lines.push(`# TYPE ${name} summary`);
      const p50 = this.getPercentile(key, 50);
      const p95 = this.getPercentile(key, 95);
      const p99 = this.getPercentile(key, 99);
      if (p50 !== null) lines.push(`${base}{quantile="0.5"} ${p50}`);
      if (p95 !== null) lines.push(`${base}{quantile="0.95"} ${p95}`);
      if (p99 !== null) lines.push(`${base}{quantile="0.99"} ${p99}`);
      lines.push(`${base}_count ${entry.values.length}`);
    }

    return lines.join('\n') + '\n';
  }

  /** Reset all metrics. Useful for testing. */
  reset(): void {
    this.counters.clear();
    this.gauges.clear();
    this.histograms.clear();
  }
}

/** Singleton metrics collector. Import and use across the server. */
export const metrics = new MetricsCollector();
