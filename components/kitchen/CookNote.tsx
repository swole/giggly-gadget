import { ROLE_LABEL } from "@/lib/role";
import { NoteIcon } from "@/components/icons";

/** A note written for the cook. It looks the same on every screen, and always says who it is for. */
export function CookNote({ text, reader, className = "" }: { text: string; reader: "cook" | "planner"; className?: string }) {
  return (
    <span className={`flex gap-2 rounded-xl bg-yolk-tint px-3 py-2 text-left text-ink ${className}`}>
      <NoteIcon size={18} className="mt-px shrink-0 text-yolk-deep" />
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold leading-tight text-yolk-deep">{reader === "cook" ? "Note for you" : `Note for ${ROLE_LABEL.helper}`}</span>
        <span className="mt-0.5 block whitespace-pre-wrap text-base leading-snug">{text}</span>
      </span>
    </span>
  );
}
