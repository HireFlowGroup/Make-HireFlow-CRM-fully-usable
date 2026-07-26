import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HireFlow CRM",
  description: "Acquisitie-CRM voor HireFlow Group",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#071426",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="nl"><body>{children}</body></html>;
}
