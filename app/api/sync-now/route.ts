import { NextRequest, NextResponse } from "next/server";
import { syncRecipesFromNotion } from "@/lib/notion-sync";
import { bustRecipes } from "@/lib/cache-tags";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const force = new URL(req.url).searchParams.get("force") === "1";
    return NextResponse.json(await syncRecipesFromNotion({ force }));
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 }
    );
  } finally {
    bustRecipes(); // a sync that stops halfway has still changed rows
  }
}

export async function GET(req: NextRequest) {
  return POST(req);
}
