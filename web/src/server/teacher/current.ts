/** The class the teacher app shows (TASK11): a cookie set by the sidebar switcher, default 8.B. */
import { cookies } from "next/headers";
import { DEMO_CLASS_ID } from "../db/repo";

export const TEACHER_CLASS_COOKIE = "teacherClass";

export async function teacherClassId(): Promise<string> {
  return (await cookies()).get(TEACHER_CLASS_COOKIE)?.value ?? DEMO_CLASS_ID;
}
