import { Suspense } from "react";
import SheetClient from "@/app/(dashboard)/sheet/sheet-client";
import PageLoading from "@/components/layout/PageLoading";

export default function SheetPage() {
  return (
    <Suspense fallback={<PageLoading loading={true} error={null} message="Preparing consolidated ledger..." />}>
      <SheetClient />
    </Suspense>
  );
}
