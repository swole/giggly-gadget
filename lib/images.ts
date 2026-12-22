// Recipe sites that serve one full-size file. These go through the Next image optimiser
// (next.config.ts allows the same list); anything else on the open web is left alone.
export const OPTIMISED_HOSTS = ["thewoksoflife.com", "tiffycooks.com", "www.eatingwell.com", "www.seriouseats.com"];
const NEXT_WIDTHS = [96, 128, 256, 384, 640, 828, 1080];

/** Signed links that stop working after a day or two (TikTok covers): never worth keeping. */
export function expiringImage(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return /(^|\.)tiktokcdn(-\w+)?\.com$/.test(u.hostname) || u.searchParams.has("x-expires") || u.searchParams.has("X-Amz-Expires");
  } catch {
    return false;
  }
}

/** A square crop for a plate `px` wide, at twice the pixels for a phone screen. */
export function plateSrc(url: string | null | undefined, px: number): string | null {
  const want = px <= 64 ? 128 : px <= 128 ? 256 : px <= 192 ? 384 : 640;
  const t = thumb(url, want);
  if (!t) return null;
  try {
    const u = new URL(t);
    if (u.hostname === "images.pexels.com") {
      u.searchParams.set("h", String(want));
      u.searchParams.set("fit", "crop");
      return u.toString();
    }
  } catch {
    /* a relative optimiser URL: already the right size */
  }
  return t;
}

// Right-sized thumbnails for hotlinked images. Pexels serves any width via query params;
// YouTube thumbnails come in fixed sizes. Anything else is returned untouched.
export function thumb(url: string | null | undefined, width: number): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname === "images.pexels.com") {
      u.searchParams.set("auto", "compress");
      u.searchParams.set("cs", "tinysrgb");
      u.searchParams.set("w", String(width));
      return u.toString();
    }
    if (u.hostname === "i.ytimg.com") {
      const size = width <= 320 ? "mqdefault" : width <= 480 ? "hqdefault" : width <= 640 ? "sddefault" : "maxresdefault";
      return u.toString().replace(/\/(maxresdefault|sddefault|hqdefault|mqdefault|default)\.jpg$/, `/${size}.jpg`);
    }
    if (OPTIMISED_HOSTS.includes(u.hostname)) {
      const w = NEXT_WIDTHS.find((x) => x >= width) ?? NEXT_WIDTHS[NEXT_WIDTHS.length - 1];
      return `/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=75`;
    }
    return url;
  } catch {
    return url;
  }
}
