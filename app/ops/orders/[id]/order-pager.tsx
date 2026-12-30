"use client";

import Link from "next/link";
import type { OrderListItem, OrderListResponse } from "../../../../lib/order-list";
import { Icon } from "../../../ui-icon";
import { useSavedData } from "../../use-saved-data";
import styles from "./order.module.css";

/** Arrows to the orders before and after this one, in the list's regular order. */
export function OrderPager({ id }: { id: string }) {
  const { data } = useSavedData<OrderListResponse>("/api/orders");
  const position = data?.orders.findIndex((order) => order.id === id) ?? -1;
  // There is nothing beside an order that does not exist.
  if (data && position < 0) return null;

  return (
    <nav aria-label="Other orders" className={styles.pager}>
      <Arrow label="Previous" icon="left" order={data?.orders[position - 1]} />
      <Arrow label="Next" icon="right" order={position < 0 ? undefined : data?.orders[position + 1]} />
    </nav>
  );
}

/** Without an order the arrow keeps its place, greyed out. */
function Arrow({ label, icon, order }: {
  label: "Previous" | "Next";
  icon: "left" | "right";
  order: OrderListItem | undefined;
}) {
  const arrow = <Icon name={icon} size={24} weight={2.2} />;
  if (!order) {
    return <span role="link" aria-disabled="true" aria-label={`${label} order`}>{arrow}</span>;
  }
  return (
    <Link
      href={`/ops/orders/${order.id}`}
      aria-label={`${label} order, #${order.reference}`}
      title={`${label}: #${order.reference}`}
    >
      {arrow}
    </Link>
  );
}
