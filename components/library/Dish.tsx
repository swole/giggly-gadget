"use client";

import Link from "next/link";
import { ViewTransition } from "react";
import type { LibraryRecipe } from "@/lib/library/types";
import { minutesOf } from "@/lib/library/types";
import { Plate } from "@/components/ui/Plate";
import { StarIcon } from "@/components/icons";
import { DishStatus } from "./DishStatus";
import { PinButton } from "./PinButton";

const stars = (n: number) => String(n).replace(/\.0$/, "");

function Facts({ r, planner, more }: { r: LibraryRecipe; planner: boolean; more?: string | null }) {
  const min = minutesOf(r);
  return (
    <>
      {min !== null && <span>{min} min</span>}
      {more && <span className="truncate">{more}</span>}
      {planner && r.rating !== null && (
        <span className="inline-flex items-center gap-0.5 text-yolk-deep">
          <StarIcon size={13} className="text-[#e39b00]" />
          <span className="sr-only">Rated </span>
          {stars(r.rating)}
        </span>
      )}
    </>
  );
}

/** A dish on its plate, for browsing. `shelf` gives the plate a name so it can travel to the recipe page. */
export function DishPlate({ r, planner, eager = false, shelf }: { r: LibraryRecipe; planner: boolean; eager?: boolean; shelf?: string }) {
  const plate = <Plate src={r.image_url} status={planner ? r.status : undefined} px={shelf ? 128 : 160} eager={eager} />;
  return (
    <div className="relative" data-dish={r.id}>
      <Link href={`/recipes/${r.id}`} className="group block rounded-3xl text-center" transitionTypes={["dish"]}>
        <span className="relative mx-auto block w-full max-w-[11rem] transition-transform duration-200 group-hover:-translate-y-0.5 group-active:scale-[0.97]">
          {shelf ? plate : <ViewTransition name={`dish-${r.id}`} share="dish" default="none">{plate}</ViewTransition>}
          {planner && <DishStatus r={r} className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/3 shadow-[0_2px_6px_rgb(16_27_75/0.2)]" />}
        </span>
        <span className="mt-3.5 line-clamp-2 text-[15px] font-semibold leading-[1.25] text-ink">{r.title}</span>
        <span className="mt-1 flex items-center justify-center gap-2 text-[13px] text-muted">
          <Facts r={r} planner={planner} />
        </span>
      </Link>
      <PinButton id={r.id} title={r.title} initial={r.want_to_try} className="absolute -top-1.5 right-0" />
    </div>
  );
}

/** A dish on one line, for finding: search results and long lists. */
export function DishRow({ r, planner, via }: { r: LibraryRecipe; planner: boolean; via?: string | null }) {
  return (
    <div className="flex items-center gap-1" data-dish={r.id}>
      <Link href={`/recipes/${r.id}`} className="group flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-2 pr-1" transitionTypes={["dish"]}>
        <ViewTransition name={`dish-${r.id}`} share="dish" default="none">
          <Plate src={r.image_url} status={planner ? r.status : undefined} px={60} className="w-[3.75rem] shrink-0" />
        </ViewTransition>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-base font-semibold leading-tight text-ink group-hover:text-brand">{r.title}</span>
          <span className="mt-0.5 flex min-w-0 items-center gap-2 text-[13px] text-muted">
            <Facts r={r} planner={planner} more={via ? `has ${via}` : r.cuisine === "Other" ? null : r.cuisine} />
          </span>
        </span>
        {planner && <DishStatus r={r} />}
      </Link>
      <PinButton id={r.id} title={r.title} initial={r.want_to_try} className="-mr-2" />
    </div>
  );
}
