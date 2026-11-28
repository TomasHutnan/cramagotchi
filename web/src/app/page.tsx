import { Creature } from "@/components/Creature";
import { t, DEFAULT_LOCALE } from "@/lib/i18n";
import { getTopics, localize } from "@/server/content/topics";
import { getEnv } from "@/server/env";

// Reads env and topic files at request time, not at build time.
export const dynamic = "force-dynamic";

export default function Home() {
  const s = t(DEFAULT_LOCALE);
  const topics = getTopics();
  const mock = getEnv().llmMode === "mock";

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center gap-6 px-5 py-8">
      {mock && (
        <p className="rounded-full bg-amber-200 px-3 py-1 text-xs font-semibold text-amber-900">{s.mockBadge}</p>
      )}
      <Creature size={180} />
      <div className="text-center">
        <h1 className="text-3xl font-extrabold">{s.appName}</h1>
        <p className="mt-2 text-lg">{s.tagline}</p>
      </div>
      <h2 className="self-start text-xl font-bold">{s.pickTopic}</h2>
      <ul className="flex w-full flex-col gap-4">
        {topics.map((topic) => (
          <li key={topic.id} data-testid="topic-card" className="rounded-3xl border-4 border-foreground bg-white p-5 shadow-[4px_4px_0_0_var(--foreground)]">
            <p className="text-sm font-semibold uppercase tracking-wide opacity-60">
              {s.level[topic.level] ?? topic.level}
            </p>
            <h3 className="text-2xl font-bold">{localize(topic.title, DEFAULT_LOCALE)}</h3>
            <p className="mt-1 text-base">
              {s.gym}: {localize(topic.gym.name, DEFAULT_LOCALE)} · {topic.gym.questions.length} {s.questions} · {topic.concepts.length} {s.concepts}
            </p>
          </li>
        ))}
      </ul>
    </main>
  );
}
