"use client";

import { useCallback, useState } from "react";
import type { RecipeStatus } from "@/lib/library/status";
import { plateSrc } from "@/lib/images";
import { BowlIcon } from "@/components/icons";

/** A dish on its plate. The rim carries the status; callers always say it in words nearby too. */
export function Plate({
  src,
  status,
  px,
  className = "",
  eager = false,
}: {
  src: string | null | undefined;
  /** Leave out where status is nobody's business (the helper, one-offs). */
  status?: RecipeStatus;
  /** Rendered width in CSS pixels, to ask for the right file. */
  px: number;
  className?: string;
  eager?: boolean;
}) {
  const url = plateSrc(src, px);
  const [failed, setFailed] = useState<string | null>(null);
  // A photo that broke before hydration never fires onError here, so look once on arrival.
  const seen = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth === 0 && img.currentSrc) setFailed(img.getAttribute("src"));
  }, []);
  return (
    <span className={`plate ${px < 90 ? "plate-sm" : ""} ${className}`} data-status={status}>
      <span className="plate-food">
        {url && failed !== url ? (
          // eslint-disable-next-line @next/next/no-img-element -- sized by the image host, see lib/images.ts
          <img
            ref={seen}
            src={url}
            alt=""
            width={px}
            height={px}
            loading={eager ? "eager" : "lazy"}
            fetchPriority={eager ? "high" : undefined}
            decoding="async"
            onError={() => setFailed(url)}
          />
        ) : (
          <BowlIcon size={Math.round(px * 0.36)} className="text-faint" />
        )}
      </span>
    </span>
  );
}
