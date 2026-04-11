/** End of UTC calendar day for `d` (used for next_billing_at <= today). */
export function endOfUtcDay(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999),
  );
}

/** True when this billing timestamp should be processed on `asOf` calendar day (UTC) or earlier. */
export function isSubscriptionBillingDue(nextBillingAtIso: string, asOf: Date): boolean {
  const nb = new Date(nextBillingAtIso).getTime();
  const deadline = endOfUtcDay(asOf).getTime();
  return nb <= deadline;
}
