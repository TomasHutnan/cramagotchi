"use server";

import { revalidatePath } from "next/cache";
import { LEVELS, type Level } from "@/server/content/topics";
import { getDb } from "@/server/db";
import { setClassTopicLevel } from "@/server/db/repo";

/** "Náročnosť" for a class and topic: later checks and exams of the class use this content level. */
export async function setLevelAction(form: FormData): Promise<void> {
  const classId = String(form.get("classId") ?? "");
  const topicId = String(form.get("topicId") ?? "");
  const level = String(form.get("level") ?? "") as Level;
  if (!classId || !topicId || !LEVELS.includes(level)) return;
  setClassTopicLevel(getDb(), classId, topicId, level);
  revalidatePath("/teacher");
}
