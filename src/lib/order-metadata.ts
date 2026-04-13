import type { Order } from "@/types/database";

type Metadata = Record<string, unknown>;

function asRecord(value: unknown): Metadata {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Metadata)
    : {};
}

export function getOrderMetadata(order: Pick<Order, "metadata">): Metadata {
  return asRecord(order.metadata);
}

export function getOrderEcpayMetadata(order: Pick<Order, "metadata">): Metadata {
  return asRecord(getOrderMetadata(order).ecpay);
}

export function mergeOrderEcpayMetadata(
  order: Pick<Order, "metadata">,
  patch: Metadata,
): Metadata {
  return {
    ...getOrderMetadata(order),
    ecpay: {
      ...getOrderEcpayMetadata(order),
      ...patch,
    },
  };
}

export function getOrderLogisticsMetadata(order: Pick<Order, "metadata">): Metadata {
  return asRecord(getOrderMetadata(order).logistics);
}

export function getOrderLogisticsV2Metadata(order: Pick<Order, "metadata">): Metadata {
  return asRecord(getOrderLogisticsMetadata(order).ecpay_v2);
}

export function mergeOrderLogisticsV2Metadata(
  order: Pick<Order, "metadata">,
  patch: Metadata,
): Metadata {
  return {
    ...getOrderMetadata(order),
    logistics: {
      ...getOrderLogisticsMetadata(order),
      ecpay_v2: {
        ...getOrderLogisticsV2Metadata(order),
        ...patch,
      },
    },
  };
}

export function mergeOrderSubscriberInfoMetadata(
  order: Pick<Order, "metadata">,
  patch: Metadata,
): Metadata {
  return {
    ...getOrderMetadata(order),
    subscriber_info: {
      ...asRecord(getOrderMetadata(order).subscriber_info),
      ...patch,
    },
  };
}
