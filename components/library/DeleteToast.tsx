"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { Toast } from "@/components/ui/Toast";
import { dismiss, readNote, sendWaiting, watchNote, whenRefused } from "./delete-soon";

/** Lives in the layout, so the message and its Undo outlast the page that was deleted. */
export function DeleteToast() {
  const router = useRouter();
  const toast = useSyncExternalStore(watchNote, readNote, () => null);
  useEffect(() => {
    whenRefused(() => router.refresh());
    const left = () => {
      if (document.visibilityState === "hidden") sendWaiting();
    };
    document.addEventListener("visibilitychange", left);
    window.addEventListener("pagehide", sendWaiting);
    return () => {
      document.removeEventListener("visibilitychange", left);
      window.removeEventListener("pagehide", sendWaiting);
    };
  }, [router]);
  return <Toast toast={toast} onDone={dismiss} />;
}
