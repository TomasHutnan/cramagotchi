import { localize } from "@/server/content/topics";
import { getDb } from "@/server/db";
import { loadClass } from "@/server/teacher/classData";
import { teacherClassId } from "@/server/teacher/current";

/** "Export známok (CSV)" for EduPage (TASK11 part 5): ziak;znamka;tema;datum, UTF-8 with a BOM. */
export async function GET() {
  const data = loadClass(getDb(), await teacherClassId());
  if (!data) return new Response("no class", { status: 404 });
  const topic = localize(data.topic.title);
  const cell = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  const day = (iso: string) => {
    const d = new Date(iso);
    return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
  };
  const lines = ["ziak;znamka;tema;datum"];
  for (const s of data.students) if (s.bestGrade !== null && s.exam) lines.push([s.display, String(s.bestGrade), topic, day(s.exam.at)].map(cell).join(";"));
  return new Response("﻿" + lines.join("\r\n") + "\r\n", {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="znamky-${data.info.id}.csv"` },
  });
}
