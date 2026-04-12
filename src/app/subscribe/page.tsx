import { listPublicSubscriptionPlans } from "@/services/plans.service";
import type { SubscriptionPlan } from "@/types/database";
import { SubscribePageClient } from "./SubscribePageClient";

type SubscribePageProps = {
  searchParams?: Promise<{ plan?: string }>;
};

export default async function SubscribePage({ searchParams }: SubscribePageProps) {
  const params = searchParams ? await searchParams : undefined;
  const planRaw = params?.plan;
  const planQuery = typeof planRaw === "string" && planRaw.trim() ? planRaw.trim() : null;

  let plans: SubscriptionPlan[] = [];
  let loadError: string | null = null;
  try {
    plans = await listPublicSubscriptionPlans();
  } catch {
    loadError = "無法載入訂閱方案，請重新整理。";
  }

  return (
    <SubscribePageClient plans={plans} loadError={loadError} planQuery={planQuery} />
  );
}
