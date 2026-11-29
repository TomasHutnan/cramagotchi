"use server";

import { revalidatePath } from "next/cache";
import { DEMO_TOPIC_ID } from "@/server/content/topics";
import { getDb } from "@/server/db";
import { DEMO_CLASS_ID } from "@/server/db/repo";
import { createAssignment } from "@/server/teacher/assignments";

/** "Zadať": the demo has one class and one topic (Fotosyntéza). */
export async function addAssignment(formData: FormData): Promise<void> {
  const due = String(formData.get("dueDate") ?? "");
  const topic = String(formData.get("topicId") ?? DEMO_TOPIC_ID);
  if (topic !== DEMO_TOPIC_ID || !/^\d{4}-\d{2}-\d{2}$/.test(due)) return;
  createAssignment(getDb(), DEMO_CLASS_ID, topic, due);
  revalidatePath("/teacher/assignments");
}
