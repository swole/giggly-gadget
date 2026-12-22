import { NextRequest, NextResponse } from "next/server";
import { syncRecipesFromNotion } from "@/lib/notion-sync";
import { bustRecipes } from "@/lib/cache-tags";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  // Vercel cron sets Authorization: Bearer <CRON_SECRET>
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }
  try {
    return NextResponse.json(await syncRecipesFromNotion());
  } finally {
    bustRecipes(); // a sync that stops halfway has still changed rows
  }
}
