import fs from "node:fs";
import path from "node:path";

/**
 * Next.js loads .env.local by itself. Plain tsx scripts (seed, evals) import this first.
 * Values already in process.env win, so `LLM_MODE=mock npm run ...` still works.
 */
for (const name of [".env.local", ".env"]) {
  const file = path.join(process.cwd(), name);
  if (fs.existsSync(file)) process.loadEnvFile(file);
}
