import type { Metadata } from "next";
import { Library } from "@/components/library/Library";
import { parseView } from "@/lib/library/filter";
import { cookView, listLibrary } from "@/lib/library/queries";
import { isPlanner } from "@/lib/role";
import { getRole } from "@/lib/role.server";
import { serverNow, todayInTz } from "@/lib/week";

export const metadata: Metadata = { title: "Recipes" };

export default async function RecipesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, role] = await Promise.all([searchParams, getRole()]);
  const today = todayInTz();
  const recipes = await listLibrary(today);
  // Nobody picked yet means the picker is on top; what sits behind it is the cook's plain list.
  const planner = isPlanner(role);
  const one = (name: string) => {
    const v = sp[name];
    return (Array.isArray(v) ? v[0] : v) ?? null;
  };
  return (
    <Library
      key={role ?? "none"}
      recipes={planner ? recipes : recipes.map(cookView)}
      initial={parseView({ get: one })}
      planner={planner}
      today={today}
      fetchedAt={serverNow()}
    />
  );
}
