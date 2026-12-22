import { NextRequest, NextResponse } from "next/server";
import { cookView } from "@/lib/library/cook-view";
import { listLibrary } from "@/lib/library/queries";
import type { LibraryRecipe } from "@/lib/library/types";
import { isPlanner } from "@/lib/role";
import { roleFromRequest } from "@/lib/role.server";
import { serverNow } from "@/lib/week";

export const dynamic = "force-dynamic";

export type LibraryAnswer = { recipes: LibraryRecipe[]; fetchedAt: number };

/** GET /api/library: the Recipes page's list, for a page that came back from the phone's memory. */
export async function GET(req: NextRequest) {
  const recipes = await listLibrary();
  const answer: LibraryAnswer = { recipes: isPlanner(roleFromRequest(req)) ? recipes : recipes.map(cookView), fetchedAt: serverNow() };
  return NextResponse.json(answer);
}
