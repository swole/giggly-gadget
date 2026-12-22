import { GroceryList, type GroceryRow } from "@/components/GroceryList";
import { countShop, type NextShop } from "@/lib/grocery/next-shop";
import { supabaseAdmin } from "@/lib/supabase/server";
import { addDays, currentWeekMonday, isoDow, isValidYmd, serverNow, todayInTz, weekMondayOf } from "@/lib/week";
import { expensesReady, getSpendWeek } from "@/lib/spend/queries";
import { EMPTY_OWED } from "@/lib/spend/types";

export const dynamic = "force-dynamic";

export default async function GroceryPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const { week: w } = await searchParams;
  const week = isValidYmd(w) ? weekMondayOf(w) : currentWeekMonday();
  const supa = supabaseAdmin();

  // Shallaine shops on Saturday FOR the coming week: from Friday on, the current
  // week's list points at next week's, with honest counts (or "not planned yet").
  async function aheadCounts(): Promise<NextShop> {
    const current = currentWeekMonday();
    if (week !== current || isoDow(todayInTz()) < 4) return null;
    const next = addDays(current, 7);
    return (await countShop(supa, next)) ?? { week: next, meals: 0, items: 0 };
  }
  // The money chips and the owed line hide themselves until migration 0008 has run.
  async function money() {
    const ready = await expensesReady();
    return { ...(ready ? await getSpendWeek(week) : { week_of: week, expenses: [], owed: EMPTY_OWED }), ready };
  }
  const [{ data }, spend, nextShop] = await Promise.all([
    supa.from("grocery_list").select("*").eq("week_of", week).order("checked").order("category").order("name"),
    money(),
    aheadCounts(),
  ]);

  // keyed by week so navigating weeks remounts with fresh initial rows
  return (
    <GroceryList
      key={week}
      initial={(data ?? []) as GroceryRow[]}
      week={week}
      fetchedAt={serverNow()}
      nextShop={nextShop}
      spend={spend}
    />
  );
}
