"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Yolk } from "@/components/ui/Yolk";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto max-w-md px-6 pt-20 text-center">
      <Yolk mood="wow" size={120} className="mx-auto drop-shadow-[0_10px_14px_rgb(16_27_75/0.18)]" />
      <h1 className="font-display mt-4 text-3xl text-ink">That boiled over.</h1>
      <p className="mt-2 text-[15px] text-muted">This screen did not load. Trying again usually fixes it.</p>
      <div className="mt-6 flex items-center justify-center gap-3">
        <button onClick={reset} className="btn btn-primary">
          Try again
        </button>
        <Link href="/" className="btn btn-quiet">
          Kitchen
        </Link>
      </div>
      {error.digest && <p className="mt-6 text-xs text-faint">Error {error.digest}</p>}
    </main>
  );
}
