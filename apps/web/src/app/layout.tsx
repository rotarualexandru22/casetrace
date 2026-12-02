import type { Metadata } from "next";
import { Source_Code_Pro, Source_Sans_3, Source_Serif_4 } from "next/font/google";
import { Providers } from "@/components/layout/Providers";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const sans = Source_Sans_3({ variable: "--font-source-sans", subsets: ["latin", "latin-ext"] });
const serif = Source_Serif_4({ variable: "--font-source-serif", subsets: ["latin", "latin-ext"] });
const mono = Source_Code_Pro({ variable: "--font-source-code", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "CaseTrace", template: "%s · CaseTrace" },
  description: "AML transaction monitoring and case investigation workbench, on synthetic data.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The theme script edits <html> before React hydrates it.
    <html
      lang="en"
      className={`${sans.variable} ${serif.variable} ${mono.variable} h-full antialiased`}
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
