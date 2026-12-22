import Link from "next/link";
import { Yolk } from "@/components/ui/Yolk";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-6 pt-20 text-center">
      <Yolk mood="wow" size={120} className="mx-auto drop-shadow-[0_10px_14px_rgb(16_27_75/0.18)]" />
      <h1 className="font-display mt-4 text-3xl text-ink">Nothing on this plate.</h1>
      <p className="mt-2 text-[15px] text-muted">The page or the recipe is gone.</p>
      <Link href="/recipes" className="btn btn-primary mt-6">
        See the recipes
      </Link>
    </main>
  );
}
