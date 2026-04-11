/**
 * Outbound notifications — replace with email / push / queue workers.
 */
export function mockNotifySubscriptionCycleOpened(payload: {
  userId: string;
  subscriptionId: string;
  cycleId: string;
  billingAt: string;
}): void {
  console.info("[notifications:mock] cycle opened for confirmation", payload);
}

export function mockNotifyOrderCreated(payload: {
  userId: string;
  orderId: string;
  totalCents: number;
}): void {
  console.info("[notifications:mock] order created", payload);
}
