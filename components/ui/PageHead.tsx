import { PersonButton } from "./PersonButton";

/** The woven header every tab opens with, a banana leaf along its lower edge. */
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
    <header className="weave relative pb-9 pt-[calc(env(safe-area-inset-top)+1rem)] print:hidden">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1 pt-0.5">
            <h1 className="font-display text-[2.2rem] leading-none">{title}</h1>
            {sub && <div className="mt-1 text-[15px] leading-snug text-weave-soft">{sub}</div>}
          </div>
          {aside}
          <PersonButton />
        </div>
        {children && <div className="mt-4">{children}</div>}
      </div>
      <LeafEdge />
    </header>
  );
}

export function LeafEdge() {
  return <div className="leaf-edge" aria-hidden />;
}
