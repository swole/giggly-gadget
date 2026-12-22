"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { XIcon } from "@/components/icons";

type SheetProps = {
  title: React.ReactNode;
  sub?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  /** Stays put while the body scrolls. */
  footer?: React.ReactNode;
  size?: "md" | "lg";
  /** "passthrough" leaves the tab-bar number keys working behind the sheet (useNavHotkeys). */
  hotkeys?: "passthrough";
};

const subscribeNothing = () => () => {};

/** The one bottom sheet. Closes on Escape and on the dimmed page, locks the page behind it, hands focus back. */
export function Sheet(props: SheetProps) {
  // It hangs off <body>, so a page that opens with one (?new=1) draws it once it is in the browser.
  const inBrowser = useSyncExternalStore(subscribeNothing, () => true, () => false);
  return inBrowser ? <Panel {...props} /> : null;
}

function Panel({ title, sub, onClose, children, footer, size = "md", hotkeys }: SheetProps) {
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  // Read while rendering: an autoFocus field inside has already taken focus by the first effect.
  const [before] = useState(() => document.activeElement as HTMLElement | null);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus?.({ preventScroll: true });
    };
  }, [before]);

  // A phone keypad covers a fixed sheet's foot, and Save with it. Lift the sheet by its height.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const fit = () => {
      const hidden = vv.scale > 1.01 ? 0 : window.innerHeight - vv.height - vv.offsetTop;
      root.current?.style.setProperty("--keypad", `${hidden > 80 ? Math.round(hidden) : 0}px`);
    };
    fit();
    vv.addEventListener("resize", fit);
    vv.addEventListener("scroll", fit);
    return () => {
      vv.removeEventListener("resize", fit);
      vv.removeEventListener("scroll", fit);
    };
  }, []);

  return createPortal(
    <div
      ref={root}
      data-hotkeys={hotkeys}
      className="animate-fade-in fixed inset-x-0 top-0 z-[70] flex items-end justify-center bg-ink/45 sm:items-center sm:p-6"
      style={{ bottom: "var(--keypad, 0px)" }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-title"
    >
      <div
        ref={panel}
        tabIndex={-1}
        className={`animate-slide-up flex max-h-[calc(88dvh-var(--keypad,0px))] w-full flex-col overflow-hidden rounded-t-[1.75rem] bg-card shadow-[var(--shadow-sheet)] outline-none sm:rounded-[1.75rem] ${size === "lg" ? "max-w-2xl" : "max-w-lg"}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-5 pb-3 pt-5">
          <div className="min-w-0 flex-1">
            <h2 id="sheet-title" className="font-display text-2xl leading-tight text-ink">
              {title}
            </h2>
            {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
          </div>
          <button onClick={onClose} className="icon-btn -mr-2 -mt-1.5 text-muted hover:bg-well" aria-label="Close">
            <XIcon size={22} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
        {footer && (
          <div className="border-t border-line-soft bg-card px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">{footer}</div>
        )}
      </div>
    </div>,
    document.body,
  );
}
