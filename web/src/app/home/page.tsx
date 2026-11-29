import { redirect } from "next/navigation";
import { Header, HeaderActions } from "@/components/ui/Header";
import { getScreenLines } from "@/server/content/catLines";
import { getDb } from "@/server/db";
import { getNavView } from "@/server/homeView";
import { getCurrentCat } from "@/server/session";
import { HomeScreen } from "./HomeScreen";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const cat = await getCurrentCat();
  if (!cat) redirect("/");
  const view = getNavView(getDb(), cat);
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <Header catName={view.catName} progress={view.progress} right={<HeaderActions streak={view.streak} />} />
      <HomeScreen homeLine={view.homeLine} petLines={getScreenLines().pet} />
    </main>
  );
}
