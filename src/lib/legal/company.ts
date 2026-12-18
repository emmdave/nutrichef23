/**
 * Company details used by the legal pages (/legal/privacy, /legal/terms, /legal/refunds).
 *
 * Fill these in before launch. Any value still in [square brackets] is shown on the pages as a
 * highlighted gap, so nothing half-finished can go out looking final.
 *
 * LEGAL_REVIEWED: set to true only after a Nigerian lawyer has reviewed all three pages. While it is
 * false, every legal page shows a "draft" notice at the top.
 */
export const LEGAL_REVIEWED = false;

export const COMPANY = {
  /** Registered company name, as on the CAC certificate. */
  legalName: "[Company legal name] Limited",
  /** CAC registration number. */
  rcNumber: "[RC number]",
  /** Registered office address. */
  address: "[Registered address], Lagos, Nigeria",
  /** Inbox for privacy requests (access, correction, deletion). */
  privacyEmail: "[privacy@yourdomain.ng]",
  /** Inbox for orders, refunds and general help. */
  supportEmail: "[support@yourdomain.ng]",
  /** Support phone or WhatsApp line. */
  supportPhone: "[+234 support number]",
  /** Data Protection Officer (name or role) required by the NDPA for some companies. */
  dpo: "[Data Protection Officer name]",
  /** Date these versions take effect, e.g. "1 February 2027". */
  effectiveDate: "[Effective date]",
} as const;

/** True while a value is still an unfilled [placeholder]. */
export function isPlaceholder(value: string): boolean {
  return /\[[^\]]+\]/.test(value);
}
