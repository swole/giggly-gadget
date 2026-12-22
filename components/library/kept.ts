"use client";

// Dishes already waved through in the sorting deck on this phone, so the deck never asks twice.
const KEY = "gg-kept-v1";

export function readKept(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function writeKept(ids: Set<string>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(Array.from(ids)));
  } catch {
    /* private mode: the deck simply asks again next time */
  }
}
