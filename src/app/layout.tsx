import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "membership-engine",
  description: "Subscription membership MVP with billing confirmation and add-ons",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="zh-Hant"
      className={`${geistSans.variable} ${geistMono.variable} min-h-dvh bg-white antialiased text-zinc-900`}
      suppressHydrationWarning
    >
      <body className="flex min-h-dvh flex-col bg-white" suppressHydrationWarning>
        <div className="flex min-h-dvh flex-1 flex-col bg-white">{children}</div>
      </body>
    </html>
  );
}
