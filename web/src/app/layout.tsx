import type { Metadata, Viewport } from "next";
import "@fontsource/nunito/700.css";
import "@fontsource/nunito/800.css";
import "@fontsource/nunito/900.css";
import "@fontsource/caveat/500.css";
import "@fontsource/caveat/700.css";
import "./globals.css";
import { DebugMenu } from "@/components/DebugMenu";
import { LOCALE, t } from "@/lib/i18n";

export const metadata: Metadata = {
  title: t().appName,
  description: t().tagline,
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f2d06c" };

/** Student screens are designed for 440 x 956 (iPhone 16 Pro Max); wider windows get a centered 440 px column. */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={LOCALE} className="h-full antialiased">
      {/* suppressHydrationWarning: browser extensions (e.g. ColorZilla adds cz-shortcut-listen) write attributes on <body>. */}
      <body className="min-h-full bg-stone-200" suppressHydrationWarning>
        <div className="app-column relative mx-auto flex h-dvh w-full max-w-[440px] flex-col overflow-hidden bg-background shadow-xl">
          {children}
          {process.env.NEXT_PUBLIC_DEBUG_TOOLS === "1" && <DebugMenu />}
        </div>
      </body>
    </html>
  );
}
