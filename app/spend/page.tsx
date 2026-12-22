import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SpendPage } from "@/components/spend/SpendPage";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getRole } from "@/lib/role.server";
import { isPlanner } from "@/lib/role";
import { currentWeekMonday, isValidYmd, serverNow, weekMondayOf } from "@/lib/week";
import { expensesReady, getSpendTrendRows, getSpendWeek } from "@/lib/spend/queries";
import { trendWeeks } from "@/lib/spend/summary";
import { EMPTY_OWED } from "@/lib/spend/types";
import type { GroceryRow } from "@/components/GroceryList";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Spending",
  description: "What the week's shop cost.",
};

export default async function SpendRoute({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week: w } = await searchParams;
  const week = isValidYmd(w) ? weekMondayOf(w) : currentWeekMonday();
  const role = await getRole();

  // The accounts are the planners'; Shallaine logs a shop's cost from the shopping list.
  if (!isPlanner(role)) redirect(`/grocery?week=${week}`);

  const ready = await expensesReady();
  const [spend, trendRows, grocery] = await Promise.all([
    ready ? getSpendWeek(week) : Promise.resolve({ week_of: week, expenses: [], owed: EMPTY_OWED }),
    ready ? getSpendTrendRows(week, 6) : Promise.resolve([]),
    supabaseAdmin().from("grocery_list").select("*").eq("week_of", week).order("name"),
  ]);

  return (
    <SpendPage
      key={week}
      initial={{ ...spend, ready }}
      rows={(grocery.data ?? []) as GroceryRow[]}
      trend={trendWeeks(trendRows, week, 6)}
      fetchedAt={serverNow()}
    />
  );
}
