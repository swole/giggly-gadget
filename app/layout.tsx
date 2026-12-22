import type { Metadata, Viewport } from "next";
import { Onest, Sansita } from "next/font/google";
import "./globals.css";
import { getRole } from "@/lib/role.server";
import { RoleProvider } from "@/components/role/RoleProvider";
import { RolePicker } from "@/components/role/RolePicker";
import { DeleteToast } from "@/components/library/DeleteToast";
import { TabBar } from "@/components/nav/TabBar";

const sansita = Sansita({ subsets: ["latin"], variable: "--font-sansita", display: "swap", weight: "800" });
const onest = Onest({ subsets: ["latin"], variable: "--font-onest", display: "swap", weight: "variable" });

export const metadata: Metadata = {
  title: "Giggly Gadget",
  description: "What's for dinner?",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Giggly Gadget",
  },
};

export const viewport: Viewport = {
  themeColor: "#d3a868",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const role = await getRole();
  return (
    <html
      lang="en"
      className={`${sansita.variable} ${onest.variable} h-full antialiased`}
    >
      <body className="min-h-full selection:bg-yolk/60">
        {/* The iPhone clock is white on whatever scrolls under it, so keep it on the leaf green. */}
        <div aria-hidden className="fixed inset-x-0 top-0 z-[35] h-[env(safe-area-inset-top)] bg-brand print:hidden" />
        <RoleProvider role={role}>
          {/* bottom padding clears the tab bar + home indicator */}
          <div className="pb-[calc(5rem+env(safe-area-inset-bottom))] print:pb-0">{children}</div>
          <TabBar />
          <DeleteToast />
          <RolePicker />
        </RoleProvider>
      </body>
    </html>
  );
}
