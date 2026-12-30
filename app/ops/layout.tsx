import type { ReactNode } from "react";
import { SiteHeader } from "../site-header";
import { Guide } from "./guide";

export default function OperationsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader area="Operations">
        <Guide />
      </SiteHeader>
      <main className="page">{children}</main>
    </>
  );
}
