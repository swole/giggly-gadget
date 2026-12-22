"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { ROLES, ROLE_LABEL, type Role } from "@/lib/role";
import { useRole } from "./RoleProvider";
import { Yolk } from "@/components/ui/Yolk";

const BLURB: Record<Role, string> = {
  johnny: "Plan the week and pick the food.",
  lydia: "Plan the week and pick the food.",
  helper: "What to cook, and what to buy.",
};

async function setRole(role: Role): Promise<boolean> {
  try {
    const res = await fetch("/api/role", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ role }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const noop = () => () => {};
/** True when the app runs from the home screen (no browser chrome) - the install tip is pointless then. */
function useStandalone(): boolean {
  return useSyncExternalStore(
    noop,
    () => window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true,
    () => true,
  );
}

/** Full-screen first-visit picker. Renders nothing once a role is stored.
 *  A shared link can carry ?as=helper: a browser with no role yet (e.g. WhatsApp's
 *  in-app browser opening Shallaine's week link) becomes the helper without the picker.
 *  A device that already picked keeps its role — the param never overrides. */
export function RolePicker() {
  const role = useRole();
  const router = useRouter();
  const wantsHelper = useSyncExternalStore(
    noop,
    () => new URLSearchParams(window.location.search).get("as") === "helper",
    () => false,
  );
  const [autoFailed, setAutoFailed] = useState(false);

  useEffect(() => {
    if (role || !wantsHelper || autoFailed) return;
    void setRole("helper").then((ok) => {
      if (ok) router.refresh();
      else setAutoFailed(true); // fall back to the picker
    });
  }, [role, wantsHelper, autoFailed, router]);

  if (role) return null;
  if (wantsHelper && !autoFailed) return null; // no picker flash while the helper cookie lands
  return <RoleSheet title="Who's in the kitchen?" subtitle="Pick once. This phone will remember." firstVisit />;
}

/** The same sheet, used from the tab bar to switch. */
export function RoleSheet({
  title,
  subtitle,
  onClose,
  firstVisit = false,
}: {
  title: string;
  subtitle?: string;
  onClose?: () => void;
  firstVisit?: boolean;
}) {
  const router = useRouter();
  const current = useRole();
  const standalone = useStandalone();
  const [busy, setBusy] = useState<Role | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Escape closes the switcher — it is reachable by hotkey now, so it needs a keyboard
  // way out. The first-visit picker passes no onClose and stays uncloseable by design.
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function pick(r: Role) {
    setBusy(r);
    setError(null);
    const ok = await setRole(r);
    if (!ok) {
      setError("Could not save that. Check the connection and tap again.");
      setBusy(null);
      return;
    }
    router.refresh();
    onClose?.();
    setBusy(null);
  }

  return (
    <div
      className={`fixed inset-0 z-[60] flex flex-col items-center sm:justify-center sm:gap-8 ${firstVisit ? "weave weave-calm justify-between" : "animate-fade-in justify-end bg-ink/45"}`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-title"
    >
      {/* This covers the layout's strip, so it brings its own: the iPhone clock is white. */}
      {firstVisit && <div aria-hidden className="absolute inset-x-0 top-0 h-[env(safe-area-inset-top)] bg-brand" />}
      {firstVisit && (
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center pt-[env(safe-area-inset-top)] sm:flex-none">
          <Yolk mood="laugh" size={168} wobble="once" />
          <p className="font-display mt-4 text-[2.5rem] leading-none">Giggly Gadget</p>
        </div>
      )}
      <div
        className="animate-slide-up w-full max-w-md rounded-t-[1.75rem] bg-card px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-6 shadow-[var(--shadow-sheet)] sm:rounded-[1.75rem] sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          {!firstVisit && <Yolk mood="happy" size={64} white={false} wobble="once" />}
          <div>
            <h2 id="role-title" className="font-display text-[1.75rem] leading-tight text-ink">{title}</h2>
            {subtitle && <p className="text-[15px] text-muted">{subtitle}</p>}
          </div>
        </div>

        <div className="mt-5 grid gap-2.5">
          {ROLES.map((r) => {
            const active = r === current;
            return (
              <button
                key={r}
                onClick={() => pick(r)}
                disabled={busy !== null}
                className={`flex items-center gap-4 rounded-2xl px-4 py-3.5 text-left transition-colors active:scale-[0.99] ${
                  active ? "bg-brand text-white" : "bg-page text-ink hover:bg-well"
                }`}
              >
                <span
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl font-bold ${
                    active ? "bg-yolk text-ink" : "bg-brand text-white"
                  }`}
                >
                  {ROLE_LABEL[r][0]}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-semibold">{ROLE_LABEL[r]}</span>
                  <span className={`block text-sm ${active ? "text-white/85" : "text-muted"}`}>{BLURB[r]}</span>
                </span>
                {busy === r && <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-label="Saving" />}
              </button>
            );
          })}
        </div>
        {error && <p className="mt-3 text-sm text-chilli">{error}</p>}
        {firstVisit && !standalone && (
          <p className="mt-4 text-sm leading-relaxed text-muted">
            Keep it on your home screen. iPhone: Share, then Add to Home Screen. Android: the ⋮ menu, then Add to Home screen.
          </p>
        )}
      </div>
    </div>
  );
}
