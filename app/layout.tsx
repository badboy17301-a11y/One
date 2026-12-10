import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Nexovanta — Technology. Simplified.", template: "%s | Nexovanta" },
  description: "Managed IT, software, procurement, talent and training for organizations and individuals in Peshawar and across Khyber Pakhtunkhwa.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
