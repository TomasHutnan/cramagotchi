import "./load-env";
import { getEnv } from "../src/server/env";
import { isPathTopic, loadTopicsFrom } from "../src/server/content/topics";

const topics = loadTopicsFrom(getEnv().contentDir);
for (const t of topics) {
  const kind = isPathTopic(t) ? "path" : "hidden (no step fields)";
  console.log(`ok  ${t.id}: ${t.concepts.length} concepts, ${t.gym.questions.length} questions, ${kind}`);
}
