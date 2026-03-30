/**
 * Correlation ID
 *
 * Generate unique correlation IDs for request tracing across services.
 * Format: cor_{uuid}
 *
 * Propagation: every inbound HTTP request either reuses the correlation ID
 * from the X-Correlation-ID header or generates a new one. The ID is then
 * attached to all downstream calls (queue messages, API requests, log entries).
 */

import { randomUUID } from 'crypto';

/** HTTP header used to propagate the correlation ID across service boundaries. */
export const CORRELATION_HEADER = 'X-Correlation-ID';

/**
 * Generate a new correlation ID.
 * Format: cor_{uuidv4} (36-char UUID, 40-char total).
 */
export function generateCorrelationId(): string {
  return `cor_${randomUUID()}`;
}

/**
 * Extract the correlation ID from incoming request headers.
 * Returns undefined if the header is absent or empty.
 *
 * Accepts both lowercase and mixed-case header names since Node HTTP
 * normalises headers to lowercase internally.
 */
export function extractCorrelationId(
  headers: Record<string, string | string[] | undefined>,
): string | undefined {
  // Try canonical form first, then lowercase
  const value = headers[CORRELATION_HEADER] ?? headers[CORRELATION_HEADER.toLowerCase()];
  if (!value) return undefined;
  const id = Array.isArray(value) ? value[0] : value;
  return id && id.length > 0 ? id : undefined;
}

/**
 * Get or create a correlation ID from headers.
 * Convenience wrapper: returns existing ID from headers or generates a new one.
 */
export function getOrCreateCorrelationId(
  headers: Record<string, string | string[] | undefined>,
): string {
  return extractCorrelationId(headers) ?? generateCorrelationId();
}
