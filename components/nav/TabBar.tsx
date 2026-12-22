"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ROLE_LABEL } from "@/lib/role";
import { hotkeyDigit, type HotkeyAction } from "@/lib/nav/hotkeys";
import { useRole } from "@/components/role/RoleProvider";
import { RoleSheet } from "@/components/role/RolePicker";
import { tabsFor } from "@/components/nav/tabs";
import { useNavHotkeys } from "@/components/nav/useNavHotkeys";
import { ShortcutsSheet } from "@/components/nav/ShortcutsSheet";
import { OPEN_PERSON } from "@/components/ui/PersonButton";

export function TabBar() {
  const role = useRole();
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const [switching, setSwitching] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  // The tab just tapped lights up at once, before its page has arrived.
  const [tapped, setTapped] = useState<number | null>(null);
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    // Arrived somewhere, so the address decides again. Without this, Back would relight the old tap.
    setLastPath(pathname);
    setTapped(null);
  }

  // Cook mode is full-screen; no chrome, and it owns arrows + space. No bar (and no
  // hotkeys) until a role is chosen either.
  const inCookMode = /^\/recipes\/[^/]+\/cook/.test(pathname);
  const inDeck = pathname === "/recipes/sort";
  const showBar = !!role && !inCookMode && !inDeck;

  const tabs = useMemo(() => tabsFor(role), [role]);
  const hrefs = useMemo(() => tabs.map((t) => t.href), [tabs]);
  const openPerson = useCallback(() => setSwitching(true), []);
  const closePerson = useCallback(() => setSwitching(false), []);
  const closeShortcuts = useCallback(() => setShortcuts(false), []);

  useEffect(() => {
    window.addEventListener(OPEN_PERSON, openPerson);
    return () => window.removeEventListener(OPEN_PERSON, openPerson);
  }, [openPerson]);

  const onHotkey = useCallback(
    (action: HotkeyAction) => {
      if (action.kind === "help") return setShortcuts((v) => !v);
      // A hotkey that acts has done its teaching; get the card out of the way.
      setShortcuts(false);
      if (action.kind === "tab") router.push(hrefs[action.index]);
      else setSwitching(true);
    },
    [router, hrefs],
  );
  useNavHotkeys({ count: tabs.length, enabled: showBar, onAction: onHotkey });

  if (!showBar) return null;

  const here = tabs.findIndex((t) => t.match(pathname));
  const active = tapped ?? here;

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-50 border-t border-line-soft bg-card pb-[env(safe-area-inset-bottom)] print:hidden"
        aria-label="Primary"
      >
        <div className="relative mx-auto flex max-w-xl items-stretch">
          {/* The yolk slides to wherever you are. */}
          {active >= 0 && (
            <span
              aria-hidden
              className="pointer-events-none absolute left-0 top-1.5 flex justify-center transition-transform duration-300 ease-[cubic-bezier(0.3,1.4,0.5,1)]"
              style={{ width: `${100 / tabs.length}%`, transform: `translateX(${active * 100}%)` }}
            >
              <span className="h-8 w-14 bg-yolk" style={{ borderRadius: "52% 48% 46% 54% / 58% 54% 46% 42%" }} />
            </span>
          )}
          {tabs.map((t, i) => {
            const on = i === active;
            const digit = hotkeyDigit(i);
            return (
              <Link
                key={t.href}
                href={t.href}
                prefetch
                onClick={(e) => !(e.metaKey || e.ctrlKey || e.shiftKey) && setTapped(i)}
                aria-current={i === here ? "page" : undefined}
                className={`relative flex min-h-[3.75rem] flex-1 flex-col items-center justify-start gap-0.5 pt-2.5 text-xs transition-colors ${
                  on ? "font-bold text-ink" : "font-medium text-muted hover:text-ink"
                }`}
              >
                <span aria-hidden>{t.icon({ size: 24 })}</span>
                <span className="flex items-baseline gap-1">
                  {t.label}
                  {digit && <Digit>{digit}</Digit>}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
      {switching && <RoleSheet title="Who is this?" subtitle="Switch person on this phone." onClose={closePerson} />}
      {shortcuts && <ShortcutsSheet tabs={tabs} personLabel={ROLE_LABEL[role]} onClose={closeShortcuts} />}
    </>
  );
}

/** The shortcut number, footnote-style beside the label, only where there is a keyboard. */
function Digit({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden className="kbd-hint relative -top-1 text-[10px] font-medium leading-none text-faint">
      {children}
    </span>
  );
}
