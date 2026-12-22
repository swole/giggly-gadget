import { LeafEdge } from "@/components/ui/PageHead";
import { Yolk } from "@/components/ui/Yolk";

// What a tap shows in the moment before a page that is not cached yet arrives.
export default function Loading() {
  return (
    <main aria-busy="true" aria-label="Loading">
      <div className="weave relative h-36 pt-[env(safe-area-inset-top)]">
        <LeafEdge />
      </div>
      <div className="flex justify-center pt-24">
        <Yolk size={88} mood="laugh" wobble="loop" className="drop-shadow-[0_8px_12px_rgb(42_36_18/0.18)]" />
      </div>
    </main>
  );
}
