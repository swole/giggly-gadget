import { PersonButton } from "./PersonButton";

/** The enamel header every tab opens with. Its lower edge is egg white running onto the page. */
export function PageHead({
  title,
  sub,
  aside,
  children,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  /** Sits left of the person button. */
  aside?: React.ReactNode;
  /** Full-width row under the title: a search box, week controls. */
  children?: React.ReactNode;
}) {
  return (
    <header className="enamel relative pb-9 pt-[calc(env(safe-area-inset-top)+1rem)] text-white print:hidden">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1 pt-0.5">
            <h1 className="font-display text-[2rem] leading-[1.05]">{title}</h1>
            {sub && <div className="mt-1 text-[15px] leading-snug text-white/85">{sub}</div>}
          </div>
          {aside}
          <PersonButton />
        </div>
        {children && <div className="mt-4">{children}</div>}
      </div>
      <EggEdge />
    </header>
  );
}

export function EggEdge({ className = "text-page" }: { className?: string }) {
  return (
    <svg className={`absolute inset-x-0 -bottom-px h-6 w-full ${className}`} viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden>
      <path
        fill="currentColor"
        d="M0 24V13c14 7 30 8 46 3s28-10 50-8 24 13 46 14 32-11 56-15 36 8 58 11 34-9 54-11 32 6 48 8 28-2 42-6v15Z"
      />
    </svg>
  );
}
