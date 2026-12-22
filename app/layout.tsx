import type { Metadata, Viewport } from "next";
import { Bagel_Fat_One, Onest } from "next/font/google";
import "./globals.css";
import { getRole } from "@/lib/role.server";
import { RoleProvider } from "@/components/role/RoleProvider";
import { RolePicker } from "@/components/role/RolePicker";
import { TabBar } from "@/components/nav/TabBar";

const bagel = Bagel_Fat_One({ subsets: ["latin"], variable: "--font-bagel", display: "swap", weight: "400" });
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
  themeColor: "#1f3fc4",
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
      className={`${bagel.variable} ${onest.variable} h-full antialiased`}
    >
      <body className="min-h-full selection:bg-yolk/60">
        {/* The iPhone clock is white on whatever scrolls under it, so keep it on the enamel blue. */}
        <div aria-hidden className="fixed inset-x-0 top-0 z-[35] h-[env(safe-area-inset-top)] bg-brand print:hidden" />
        <RoleProvider role={role}>
          {/* bottom padding clears the tab bar + home indicator */}
          <div className="pb-[calc(5rem+env(safe-area-inset-bottom))] print:pb-0">{children}</div>
          <TabBar />
          <RolePicker />
        </RoleProvider>
      </body>
    </html>
  );
}
