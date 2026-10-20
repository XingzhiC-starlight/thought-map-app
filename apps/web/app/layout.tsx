import type { Metadata } from "next";
import { Lexend_Deca, Manrope } from "next/font/google";
import "./globals.css";

const heading = Manrope({ variable: "--font-heading", subsets: ["latin"], weight: ["700", "800"] });
const body = Lexend_Deca({ variable: "--font-body", subsets: ["latin"], weight: ["400"] });

export const metadata: Metadata = {
  title: "Thought Map",
  description: "Map the questions. Compile the answers.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${heading.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
