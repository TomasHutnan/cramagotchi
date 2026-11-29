"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/server/db";
import { teacherClassId } from "@/server/teacher/current";
import { sendBack } from "@/server/teacher/sendBack";

export async function sendBackAction(form: FormData): Promise<void> {
  const misconceptionId = String(form.get("misconceptionId") ?? "");
  if (!misconceptionId) return;
  sendBack(getDb(), await teacherClassId(), misconceptionId);
  revalidatePath("/teacher");
}
