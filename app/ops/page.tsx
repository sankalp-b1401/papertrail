import type { Metadata } from "next";
import { OrderList } from "./order-list";

export const metadata: Metadata = { title: "Orders · PaperTrail" };

export default function OperationsPage() {
  return <OrderList />;
}
