import type { Metadata } from "next";
import { CustomerShell } from "../customer-shell";
import { TrackingHelp } from "../help-content";
import { StatusLookup } from "./status-lookup";

export const metadata: Metadata = {
  title: "Order status · PaperTrail",
  description: "Check where your order stands",
};

export default function StatusPage() {
  return (
    <CustomerShell help={<TrackingHelp />}>
      <StatusLookup />
    </CustomerShell>
  );
}
