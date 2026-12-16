import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LUXIONEX — Beyond the Known",
  description:
    "An evidence-first governance architecture connecting principles, standards, policies, controls, and verification.",
  applicationName: "LUXIONEX",
  openGraph: {
    title: "LUXIONEX — Beyond the Known",
    description:
      "One coherent governance system. From authority to action, built around evidence.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "LUXIONEX — Beyond the Known",
    description:
      "An evidence-first governance architecture for complex systems.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
