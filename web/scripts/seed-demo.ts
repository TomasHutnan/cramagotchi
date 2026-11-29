/** npm run seed:demo: writes the simulated class 8.B (24 students) and Lea, exam-ready and in no class. No LLM calls. */
import "./load-env";
import { getDb } from "../src/server/db";
import { seedDemo } from "../src/server/teacher/seed";

const result = seedDemo(getDb());
const port = process.env.PORT ?? "3000";
console.log(`Class: ${result.classId} (${result.students} students, simulated)`);
console.log(`Exam scores of the simulated students:\n${result.histogram}`);
console.log(`Lea: ${result.leaId}`);
console.log(`Switch the browser to Lea, ready for the exam and the diploma (needs DEBUG_TOOLS=1): http://localhost:${port}/api/debug/use-cat/${result.leaId}`);
console.log(`Teacher app: http://localhost:${port}/teacher`);
