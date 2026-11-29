import Link from "next/link";
import { Cat } from "@/components/Cat";
import { t } from "@/lib/i18n";

/** M1 placeholder. Section C (M2) replaces this with the quick check. */
export default async function CheckPlaceholder({ params }: { params: Promise<{ conceptId: string }> }) {
  const { conceptId } = await params;
  const s = t();
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 px-8">
      <Cat expression="thinking" size={220} />
      <p className="text-center text-2xl font-bold">{s.checkComingSoon}</p>
      <Link href={`/step/${conceptId}`} className="rounded-2xl border-4 border-foreground bg-white px-8 py-4 text-xl font-extrabold">
        {s.back}
      </Link>
    </main>
  );
}
