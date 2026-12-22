// Giggle, the house egg. One face, a few moods; it stands in for logos, spinners and
// empty states so the app speaks with one character.

export type Mood = "happy" | "laugh" | "sleepy" | "wow" | "wink";

/** Outline of the egg white, in a 120 square. */
export const EGG_WHITE =
  "M58 6c17-4 33 3 42 17 6 9 15 13 16 28 1 14-8 20-11 32-4 16-19 28-37 28-14 0-21-7-33-8C18 101 4 90 4 72c0-12 8-17 9-29C14 24 33 11 58 6Z";

export function Yolk({
  mood = "happy",
  size = 64,
  white = true,
  className = "",
  wobble = "none",
}: {
  mood?: Mood;
  size?: number;
  /** Draw the egg white around the yolk. */
  white?: boolean;
  className?: string;
  wobble?: "none" | "once" | "loop";
}) {
  const anim = wobble === "loop" ? "giggle-loop" : wobble === "once" ? "giggle" : "";
  return (
    <svg width={size} height={size} viewBox={white ? "0 0 120 120" : "24 24 72 72"} aria-hidden className={`shrink-0 ${className}`}>
      {white && <path d={EGG_WHITE} fill="#fff" />}
      <g className={anim}>
        <circle cx="60" cy="59" r="32" fill="var(--color-egg)" />
        <path d="M37 47c4-9 12-14 21-14" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".75" />
        <ellipse cx="42" cy="66" rx="5.5" ry="3.5" fill="#ff9a4d" opacity=".75" />
        <ellipse cx="78" cy="66" rx="5.5" ry="3.5" fill="#ff9a4d" opacity=".75" />
        <g stroke="var(--color-ink)" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <Face mood={mood} />
        </g>
      </g>
    </svg>
  );
}

function Face({ mood }: { mood: Mood }) {
  if (mood === "laugh")
    return (
      <>
        <path d="m44 51 7 4.5-7 4.5M76 51l-7 4.5 7 4.5" />
        <path d="M50 66h20c0 7-4.4 11.5-10 11.5S50 73 50 66Z" fill="var(--color-ink)" />
        <path d="M56 75c1.2-2 6.8-2 8 0" stroke="#ff7a6b" strokeWidth="3" />
      </>
    );
  if (mood === "sleepy")
    return (
      <>
        <path d="M43 57c2.5 2.5 6.5 2.5 9 0M68 57c2.5 2.5 6.5 2.5 9 0" />
        <path d="M56 69c2 1.8 6 1.8 8 0" />
      </>
    );
  if (mood === "wow")
    return (
      <>
        <circle cx="48" cy="55" r="2.6" fill="var(--color-ink)" />
        <circle cx="72" cy="55" r="2.6" fill="var(--color-ink)" />
        <ellipse cx="60" cy="71" rx="4.5" ry="5.5" fill="var(--color-ink)" />
      </>
    );
  if (mood === "wink")
    return (
      <>
        <circle cx="48" cy="56" r="2.6" fill="var(--color-ink)" />
        <path d="M68 57c2.5-3 6.5-3 9 0" />
        <path d="M51 67c4 6 14 6 18 0" />
      </>
    );
  return (
    <>
      <path d="M43 57c2.5-3.5 6.5-3.5 9 0M68 57c2.5-3.5 6.5-3.5 9 0" />
      <path d="M50 66c4 7.5 16 7.5 20 0" />
    </>
  );
}

/** Nothing here: the egg, one line, and what to do about it. */
export function EmptyState({ mood = "sleepy", title, children }: { mood?: Mood; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <Yolk mood={mood} size={104} className="drop-shadow-[0_10px_14px_rgb(42_36_18/0.18)]" />
      <p className="font-display mt-4 text-2xl leading-tight text-ink">{title}</p>
      {children && <div className="mt-2 max-w-xs text-[15px] leading-relaxed text-muted">{children}</div>}
    </div>
  );
}
