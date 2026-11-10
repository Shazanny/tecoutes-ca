import type { Metadata } from "next";
import { Bungee, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Police des annonces style arcade (« OBVIOUS », « MASTERCLASS »…) à la révélation.
const bungee = Bungee({ variable: "--font-bungee", subsets: ["latin"], weight: "400" });

export const metadata: Metadata = {
  title: "Qui écoute ça ?",
  description: "Devinez à qui appartient chaque morceau.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${geistSans.variable} ${geistMono.variable} ${bungee.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
