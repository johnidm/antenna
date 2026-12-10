/**
 * Serializes structured data for an inline `<script type="application/ld+json">`.
 * The router injects it as raw HTML, so `<` is escaped to stop catalog strings
 * (station names) from closing the script element.
 */
export function toJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c')
}
