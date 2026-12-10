import type { Metadata } from "next";
import { Overpass, Overpass_Mono } from "next/font/google";
import { Providers } from "@/components/layout/Providers";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const sans = Overpass({ variable: "--font-overpass", subsets: ["latin", "latin-ext"] });
const mono = Overpass_Mono({ variable: "--font-overpass-mono", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: { default: "CaseTrace", template: "%s · CaseTrace" },
  description: "AML transaction monitoring and case investigation workbench, on synthetic data.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The theme script edits <html> before React hydrates it.
    <html
      lang="en"
      className={`${sans.variable} ${mono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
