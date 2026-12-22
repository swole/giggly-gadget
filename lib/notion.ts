import { Client } from "@notionhq/client";

/** `timeoutMs` for a route that still has work to do when Notion hangs; the client waits a minute by default. */
export function notionClient(timeoutMs?: number) {
  const token = process.env.NOTION_TOKEN;
  if (!token) throw new Error("Missing NOTION_TOKEN");
  return new Client({ auth: token, ...(timeoutMs ? { timeoutMs } : {}) });
}

export const NOTION_RECIPES_DATA_SOURCE_ID =
  process.env.NOTION_RECIPES_DATA_SOURCE_ID ?? "";
export const NOTION_RECIPES_DB_ID = process.env.NOTION_RECIPES_DB_ID ?? "";
