"use client";

import { PrinterIcon } from "@/components/icons";

export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="btn btn-primary btn-sm noprint shrink-0">
      <PrinterIcon size={18} /> Print
    </button>
  );
}
