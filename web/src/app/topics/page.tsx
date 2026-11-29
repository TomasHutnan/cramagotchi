import { redirect } from "next/navigation";

/** Topics now live under subjects. */
export default function TopicsRedirect() {
  redirect("/subjects");
}
