import type { Metadata, Viewport } from "next";
import { Nunito, Nunito_Sans } from "next/font/google";
import "./globals.css";

const heading = Nunito({ subsets: ["latin"], weight: ["700", "800"], variable: "--font-heading" });
const body = Nunito_Sans({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-body" });

export const metadata: Metadata = {
  title: { default: "HOne BEO", template: "%s · HOne BEO" },
  description: "Banquet Event Order dan operasional event untuk hotel, resort, dan venue",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5fbfb" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1415" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${heading.variable} ${body.variable} h-full antialiased`}>
      <body className="flex min-h-dvh flex-col">{children}</body>
    </html>
  );
}
