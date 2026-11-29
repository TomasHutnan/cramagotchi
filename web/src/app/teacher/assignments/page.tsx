import { DEMO_TOPIC_ID, getDemoTopic, localize } from "@/server/content/topics";
import { getDb } from "@/server/db";
import { DEMO_CLASS_ID } from "@/server/db/repo";
import { assignmentProgress, formatDue, listAssignments } from "@/server/teacher/assignments";
import { Card, PageTitle, pct, ShareBar, shortDate } from "../_components/ui";
import { addAssignment } from "./actions";

export const dynamic = "force-dynamic";

function inDays(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function AssignmentsPage() {
  const db = getDb();
  const list = listAssignments(db, DEMO_CLASS_ID).map((a) => assignmentProgress(db, a));
  const title = localize(getDemoTopic().title);

  return (
    <div className="flex max-w-[1000px] flex-col gap-5">
      <PageTitle sub="Žiaci uvidia najnovšiu úlohu na domovskej obrazovke.">Úlohy</PageTitle>
      <Card title="Nová úloha">
        <form action={addAssignment} className="flex flex-wrap items-end gap-4">
          <label className="flex flex-col gap-1 text-sm font-extrabold text-name">
            Téma
            <select name="topicId" defaultValue={DEMO_TOPIC_ID} className="h-11 w-56 rounded-xl border-2 border-[#F0E2C4] bg-white px-3 text-base text-outline">
              <option value={DEMO_TOPIC_ID}>{title}</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-extrabold text-name">
            Termín
            <input
              type="date"
              name="dueDate"
              required
              defaultValue={inDays(5)}
              min={inDays(0)}
              className="h-11 rounded-xl border-2 border-[#F0E2C4] bg-white px-3 text-base text-outline"
            />
          </label>
          <button type="submit" className="btn-3d btn-primary h-11 rounded-[14px] px-6 text-base font-black uppercase">
            Zadať
          </button>
        </form>
      </Card>
      <Card title="Zadané úlohy">
        {list.length === 0 && <p className="text-sm text-text-muted">Zatiaľ žiadne.</p>}
        <table className="tt w-full text-sm">
          {list.length > 0 && (
            <thead>
              <tr className="text-left text-xs text-text-muted">
                <th className="pb-2 font-extrabold">Téma</th>
                <th className="pb-2 font-extrabold">Termín</th>
                <th className="pb-2 font-extrabold">Zadané</th>
                <th className="pb-2 font-extrabold">Hotovo v triede</th>
                <th className="pb-2 font-extrabold">Celú tému</th>
              </tr>
            </thead>
          )}
          <tbody>
            {list.map((a) => (
              <tr key={a.id} className="border-t border-[#F0E2C4]">
                <td className="font-black">{a.topicTitle}</td>
                <td className="tnum">do {formatDue(a.dueDate)}</td>
                <td className="tnum text-text-muted">{shortDate(a.createdAt)}</td>
                <td className="tnum">
                  <ShareBar value={a.share} width={160} /> <span className="ml-2 font-extrabold">{pct(a.share)}</span>{" "}
                  <span className="text-text-muted">
                    ({a.passedSteps} z {a.allSteps} krokov)
                  </span>
                </td>
                <td className="tnum">
                  {a.studentsDone} z {a.students} žiakov
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
