import { redirect } from "next/navigation";

/** Topics now live under subjects (TASK9 part 3). */
export default function TopicsRedirect() {
  redirect("/subjects");
}
