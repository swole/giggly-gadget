"use client";

// Add a dish: one box takes a link (web page, YouTube, TikTok) or the recipe itself, or
// photograph a page. Claude structures it, you check it, it lands in Notion and syncs, and the
// recipe opens. Ingredient lines without an amount are flagged as you type, so what gets saved
// is what the shopping list can read.
// Deep link: /add?url=… auto-runs (Android share sheet → manifest share_target lands here).

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CUISINES, DIFFICULTIES, MEAL_TYPES, TAGS, type RecipeDraft, type ExtractSource } from "@/lib/recipe-draft";
import { parseIngredient } from "@/lib/ingredients/parse";
import { downscaleImage } from "@/lib/image-downscale";
import { detectVideo, firstUrlIn, platformLabel } from "@/lib/extract/video";
import { isPlanner } from "@/lib/role";
import type { RecipeSource } from "@/lib/notion-writer";
import { useRole } from "@/components/role/RoleProvider";
import { CameraIcon, CheckIcon, CopyIcon, PinIcon, PlayIcon, PlusIcon, XIcon } from "@/components/icons";
import { PageHead } from "@/components/ui/PageHead";
import { EmptyState, Yolk } from "@/components/ui/Yolk";

type Stage = "input" | "extracting" | "edit" | "creating";

export type ExtractMedia = {
  platform: "youtube" | "tiktok" | "web";
  url: string;
  title: string | null;
  author: string | null;
  thumbnail_url: string | null;
  has_description: boolean;
  has_transcript: boolean;
  linked_recipe_url: string | null;
};

const sectionHead = "text-base font-semibold text-ink";

/** A box holding just a link is a link; anything longer is the recipe itself. */
function linkIn(t: string): string | null {
  const u = firstUrlIn(t);
  return u && t.replace(u, "").trim().length < 40 ? u : null;
}

export function AddMealFlow({ initialUrl = null, initialText = null }: { initialUrl?: string | null; initialText?: string | null }) {
  const role = useRole();
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("input");
  const [text, setText] = useState(initialUrl ?? initialText ?? "");
  const [reading, setReading] = useState<"link" | "text" | "photo">("link");
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [draft, setDraft] = useState<RecipeDraft | null>(null);
  const [media, setMedia] = useState<ExtractMedia | null>(null);
  const [wantToTry, setWantToTry] = useState(true);
  const [canPaste, setCanPaste] = useState(false);
  const autoRan = useRef(false);
  const box = useRef<HTMLTextAreaElement>(null);

  const link = useMemo(() => linkIn(text), [text]);
  const video = useMemo(() => (link ? detectVideo(link) : null), [link]);
  const planner = isPlanner(role);
  // Whoever adds it owns it; "Claude" as a source is for recipes Claude made up.
  const source: RecipeSource = role === "lydia" ? "Lydia" : "Johnny";

  async function runExtract(src: ExtractSource) {
    setError(null);
    setWarnings([]);
    setMedia(null);
    setReading(src.kind === "url" ? "link" : src.kind === "text" ? "text" : "photo");
    setStage("extracting");
    try {
      const res = await fetch("/api/recipes/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ source: src }),
      });
      const j = (await res.json()) as { draft?: RecipeDraft; warnings?: string[]; media?: ExtractMedia | null; error?: string };
      if (!res.ok || !j.draft) {
        setError(j.error ?? "That could not be read. Try pasting the text of the recipe.");
        setStage("input");
        return;
      }
      setDraft(j.draft);
      setMedia(j.media ?? null);
      setWarnings(j.warnings ?? []);
      setStage("edit");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("No connection. Try again.");
      setStage("input");
    }
  }

  // Clipboard read needs a user gesture on iOS/Android; only show the button where the API exists.
  useEffect(() => {
    const t = setTimeout(() => setCanPaste(typeof navigator !== "undefined" && !!navigator.clipboard?.readText), 0);
    return () => clearTimeout(t);
  }, []);

  // Deep link / share target: start immediately, once.
  useEffect(() => {
    if (!planner || !initialUrl || autoRan.current) return;
    autoRan.current = true;
    // Consume the deep link so Back / re-open does not re-run the extraction (it costs money).
    window.history.replaceState(null, "", "/add");
    const t = setTimeout(() => void runExtract({ kind: "url", url: initialUrl }), 50);
    return () => clearTimeout(t);
  }, [initialUrl, planner]);

  if (!planner)
    return (
      <main>
        <PageHead title="Add a dish" />
        <EmptyState title="Johnny and Lydia add the dishes.">Tell them what you would like to cook.</EmptyState>
      </main>
    );

  async function onPhoto(f: File | undefined) {
    if (!f) return;
    setError(null);
    try {
      const d = await downscaleImage(f);
      await runExtract({ kind: "image", media_type: d.media_type, data_base64: d.data_base64 });
    } catch (e) {
      setError(e instanceof Error ? e.message : "That photo could not be opened.");
    }
  }

  async function read(t: string) {
    setError(null);
    const u = linkIn(t);
    if (!u) {
      if (t.trim().length < 20) {
        setError("Paste a link, or the whole recipe.");
        box.current?.focus();
        return;
      }
      await runExtract({ kind: "text", text: t });
      return;
    }
    const v = detectVideo(u);
    if (v?.platform === "instagram" || v?.platform === "facebook") {
      setError(`${platformLabel(v.platform)} does not let apps read posts. Copy the caption and paste it here, or use a screenshot.`);
      return;
    }
    await runExtract({ kind: "url", url: u });
  }

  async function paste() {
    try {
      const t = (await navigator.clipboard.readText()).trim();
      setText(t);
      if (linkIn(t)) await read(t);
      else box.current?.focus();
    } catch {
      setError("The clipboard is not readable here. Paste into the box instead.");
      box.current?.focus();
    }
  }

  async function create() {
    if (!draft) return;
    setError(null);
    setStage("creating");
    try {
      const res = await fetch("/api/recipes/create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ draft, source, want_to_try: wantToTry, cover_url: media?.thumbnail_url ?? null }),
      });
      const j = (await res.json()) as { id?: string; error?: string; synced?: boolean; issues?: unknown[] };
      if (!res.ok || !j.id) {
        setError(j.error ?? "It did not save. Try again.");
        setStage("edit");
        return;
      }
      // The page exists in Notion. If the inline sync hiccupped, retry a few times before opening it
      // (otherwise the recipe page would 404 until the nightly sync).
      let synced = j.synced !== false;
      for (let i = 0; i < 3 && !synced; i++) {
        await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
        try {
          const rs = await fetch(`/api/recipes/${j.id}/sync`, { method: "POST" });
          synced = rs.ok;
        } catch {}
      }
      if (!synced) {
        setError("It is saved in Notion but has not reached the app yet. It will be in Recipes tomorrow morning at the latest.");
        setStage("edit");
        return;
      }
      router.push(`/recipes/${j.id}?new=1`);
    } catch {
      setError("No connection. Try again.");
      setStage("edit");
    }
  }

  const checking = stage === "edit" || stage === "creating";

  return (
    <main>
      <PageHead title={checking ? "Check it over" : "Add a dish"} sub={checking ? "Fix anything that looks off, then save." : "From a link, a video, a photo or plain text."} />
      <div className="mx-auto max-w-3xl px-4 pb-6 pt-1 sm:px-6">
        {error && (
          <p role="alert" className="mb-4 rounded-2xl bg-chilli-tint px-4 py-3 text-[15px] text-chilli">
            {error}
          </p>
        )}

        {stage === "extracting" && (
          <div className="flex flex-col items-center px-6 py-14 text-center" aria-live="polite">
            <Yolk mood="wow" size={120} wobble="loop" className="drop-shadow-[0_10px_14px_rgb(16_27_75/0.18)]" />
            <p className="font-display mt-5 text-2xl text-ink">
              {reading === "photo" ? "Reading the photo" : video?.platform === "youtube" ? "Going through the video" : video?.platform === "tiktok" ? "Reading the caption" : "Reading the recipe"}
            </p>
            <p className="mt-1.5 text-[15px] text-muted">This takes 15 to 40 seconds.</p>
          </div>
        )}

        {stage === "input" && (
          <>
            <textarea
              ref={box}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste a link or a whole recipe"
              aria-label="A link or a whole recipe"
              autoCapitalize="off"
              spellCheck={false}
              className={`field resize-none ${link || !text ? "h-28" : "h-72"}`}
            />
            {video && (
              <p className="mt-2 px-1 text-sm text-muted">
                {video.platform === "youtube"
                  ? "YouTube: the description and captions become the recipe."
                  : video.platform === "tiktok"
                    ? "TikTok: the caption becomes the recipe, and missing amounts are estimated."
                    : `${platformLabel(video.platform)} blocks apps. Paste the caption, or use a screenshot.`}
              </p>
            )}
            <button onClick={() => (text.trim() || !canPaste ? void read(text) : void paste())} className="btn btn-primary mt-3 !min-h-13 w-full !text-base">
              {text.trim() || !canPaste ? (
                "Read it"
              ) : (
                <>
                  <CopyIcon size={20} /> Paste
                </>
              )}
            </button>
            <label className="btn btn-quiet mt-3 !min-h-13 w-full cursor-pointer !text-base">
              <CameraIcon size={21} /> Use a photo
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => void onPhoto(e.target.files?.[0])} />
            </label>
          </>
        )}

      {(stage === "edit" || stage === "creating") && draft && (
        <DraftForm
          draft={draft}
          media={media}
          onChange={setDraft}
          warnings={warnings}
          wantToTry={wantToTry}
          onWantToTry={setWantToTry}
          busy={stage === "creating"}
          onCreate={create}
          onBack={() => setStage("input")}
        />
      )}
      </div>
    </main>
  );
}

function MediaCard({ media }: { media: ExtractMedia }) {
  const kind = media.platform === "youtube" ? "YouTube" : media.platform === "tiktok" ? "TikTok" : "Web page";
  return (
    <a href={media.url} target="_blank" rel="noreferrer" className="card flex items-center gap-3.5 p-3">
      {media.thumbnail_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={media.thumbnail_url} alt="" className="h-18 w-24 shrink-0 rounded-2xl object-cover" loading="lazy" />
      ) : (
        <span className="flex h-18 w-24 shrink-0 items-center justify-center rounded-2xl bg-brand text-white">
          <PlayIcon size={26} />
        </span>
      )}
      <span className="min-w-0">
        <span className="line-clamp-2 text-[15px] font-semibold leading-tight text-ink">{media.title ?? media.url}</span>
        <span className="mt-0.5 block truncate text-sm text-muted">{[kind, media.author].filter(Boolean).join(", ")}</span>
      </span>
    </a>
  );
}

function DraftForm({
  draft,
  media,
  onChange,
  warnings,
  wantToTry,
  onWantToTry,
  busy,
  onCreate,
  onBack,
}: {
  draft: RecipeDraft;
  media: ExtractMedia | null;
  onChange: (d: RecipeDraft) => void;
  warnings: string[];
  wantToTry: boolean;
  onWantToTry: (v: boolean) => void;
  busy: boolean;
  onCreate: () => void;
  onBack: () => void;
}) {
  const set = <K extends keyof RecipeDraft>(k: K, v: RecipeDraft[K]) => onChange({ ...draft, [k]: v });
  const noAmount = useMemo(
    () =>
      draft.ingredients.map((l) => {
        if (!l.trim()) return false;
        const v = parseIngredient(`- ${l}`);
        return !v.scalable && !v.to_taste;
      }),
    [draft.ingredients],
  );
  const missing = noAmount.filter(Boolean).length;
  const patch = (k: "ingredients" | "steps", i: number, v: string) => set(k, draft[k].map((x, j) => (j === i ? v : x)));
  const drop = (k: "ingredients" | "steps", i: number) => set(k, draft[k].filter((_, j) => j !== i));

  return (
    <div className="space-y-7">
      {media && <MediaCard media={media} />}
      {warnings.length > 0 && (
        <ul className="space-y-1 rounded-2xl bg-yolk-tint px-4 py-3 text-[15px] text-ink">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}

      <div className="space-y-3">
        <input className="field !text-lg font-semibold" value={draft.title} onChange={(e) => set("title", e.target.value)} aria-label="Name of the dish" placeholder="Name of the dish" />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Meal" value={draft.meal_type} options={MEAL_TYPES} onChange={(v) => set("meal_type", v as RecipeDraft["meal_type"])} />
          <Select label="Cuisine" value={draft.cuisine} options={CUISINES} onChange={(v) => set("cuisine", v as RecipeDraft["cuisine"])} />
          <Num label="Prep, minutes" value={draft.prep_min} onChange={(v) => set("prep_min", v)} />
          <Num label="Cooking, minutes" value={draft.cook_min} onChange={(v) => set("cook_min", v)} />
          <Num label="Serves" value={draft.servings} onChange={(v) => set("servings", v)} />
          <Select label="Effort" value={draft.difficulty} options={DIFFICULTIES} onChange={(v) => set("difficulty", v as RecipeDraft["difficulty"])} />
        </div>
      </div>

      <section>
        <h2 className={sectionHead}>Ingredients</h2>
        <p className={`mt-0.5 text-sm ${missing ? "text-chilli" : "text-muted"}`}>
          {missing ? `${missing} ${missing === 1 ? "line has" : "lines have"} no amount, so the shopping list cannot count ${missing === 1 ? "it" : "them"}.` : "Amount first, then the ingredient."}
        </p>
        <ul className="mt-3 space-y-2">
          {draft.ingredients.map((line, i) => (
            <li key={i} className="flex items-center">
              <input
                className={`field ${noAmount[i] ? "!shadow-[inset_0_0_0_2px_var(--color-chilli)]" : ""}`}
                value={line}
                aria-label={`Ingredient ${i + 1}`}
                aria-invalid={noAmount[i]}
                onChange={(e) => patch("ingredients", i, e.target.value)}
              />
              <button type="button" onClick={() => drop("ingredients", i)} className="icon-btn -mr-2 text-faint" aria-label={`Remove ${line || "this line"}`}>
                <XIcon size={18} />
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => set("ingredients", [...draft.ingredients, ""])} className="btn btn-ghost -ml-3 mt-1">
          <PlusIcon size={19} /> Ingredient
        </button>
      </section>

      <section>
        <h2 className={sectionHead}>Method</h2>
        <ol className="mt-3 space-y-2">
          {draft.steps.map((step, i) => (
            <li key={i} className="flex items-start">
              <span className="font-display mt-2.5 w-7 shrink-0 text-xl leading-none text-brand">{i + 1}</span>
              <textarea className="field field-grow" value={step} aria-label={`Step ${i + 1}`} onChange={(e) => patch("steps", i, e.target.value)} />
              <button type="button" onClick={() => drop("steps", i)} className="icon-btn -mr-2 text-faint" aria-label={`Remove step ${i + 1}`}>
                <XIcon size={18} />
              </button>
            </li>
          ))}
        </ol>
        <button type="button" onClick={() => set("steps", [...draft.steps, ""])} className="btn btn-ghost -ml-3 mt-1">
          <PlusIcon size={19} /> Step
        </button>
      </section>

      <section>
        <h2 className={sectionHead}>Notes</h2>
        <textarea className="field field-grow mt-3" value={draft.notes ?? ""} onChange={(e) => set("notes", e.target.value || null)} aria-label="Notes" />
      </section>

      <section>
        <h2 className={sectionHead}>Tags</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {TAGS.map((t) => {
            const on = draft.tags.includes(t);
            return (
              <button key={t} type="button" aria-pressed={on} data-on={on} onClick={() => set("tags", on ? draft.tags.filter((x) => x !== t) : [...draft.tags, t].slice(0, 5))} className="chip-toggle !bg-well data-[on=true]:!bg-brand">
                {t}
              </button>
            );
          })}
        </div>
      </section>

      <div className="card sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 flex items-center gap-2 p-2.5 shadow-[var(--shadow-sheet)]">
        <button type="button" onClick={onBack} className="btn btn-ghost" disabled={busy}>
          Back
        </button>
        <button type="button" onClick={() => onWantToTry(!wantToTry)} aria-pressed={wantToTry} data-on={wantToTry} className="chip-toggle !min-h-11 data-[on=true]:!bg-yolk data-[on=true]:!text-ink">
          {wantToTry ? <CheckIcon size={18} /> : <PinIcon size={18} />} Pin to try
        </button>
        <button type="button" onClick={onCreate} className="btn btn-primary flex-1" disabled={busy || !draft.title.trim() || draft.ingredients.length === 0}>
          {busy ? "Saving" : "Save dish"}
        </button>
      </div>
    </div>
  );
}

function Select({ label, value, options, onChange }: { label: string; value: string; options: readonly string[]; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-muted">{label}</span>
      <select className="field h-12" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </label>
  );
}

function Num({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm text-muted">{label}</span>
      <input
        className="field h-12"
        inputMode="numeric"
        value={value ?? ""}
        onChange={(e) => {
          const n = parseInt(e.target.value, 10);
          onChange(Number.isFinite(n) ? n : null);
        }}
      />
    </label>
  );
}
