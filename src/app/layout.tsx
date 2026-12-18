import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Hanken_Grotesk } from "next/font/google";
import { Nav } from "@/components/nav";
import "./globals.css";

const display = Bricolage_Grotesque({ variable: "--font-display-face", subsets: ["latin"] });
const body = Hanken_Grotesk({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "AI full stack tracker", template: "%s · AI full stack tracker" },
  description: "Study plan, streaks and memory quizzes for the road to AI full-stack engineer.",
};

export const viewport: Viewport = { themeColor: "#0b0c16" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} h-full antialiased`}>
      <body className="min-h-full">
        <Nav />
        <main className="mx-auto w-full max-w-[1100px] px-4 pb-20 pt-8 sm:px-8 lg:px-10 lg:pt-12">{children}</main>
      </body>
    </html>
  );
}
