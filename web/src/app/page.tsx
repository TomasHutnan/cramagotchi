import { Cat } from "@/components/Cat";
import { t } from "@/lib/i18n";

export default function Home() {
  const s = t();
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6">
      <Cat size={220} />
      <h1 className="text-3xl font-extrabold">{s.appName}</h1>
    </main>
  );
}
