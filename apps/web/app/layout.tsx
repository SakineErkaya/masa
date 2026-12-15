import type { Metadata } from "next";
import { Ysabeau_Office } from "next/font/google";
import "@repo/ui/globals.css";

// latin-ext carries Turkish letters (ğ, ş, ı, İ); without it they fall back to another font
const ysabeau = Ysabeau_Office({ subsets: ["latin", "latin-ext"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: { default: "Masa", template: "%s · Masa" },
  description: "Restoran işletim sistemi",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // data-scroll-behavior: smooth for in-page links, but Next still jumps instantly between pages
    <html
      lang="tr"
      data-scroll-behavior="smooth"
      className={`${ysabeau.variable} font-sans antialiased motion-safe:scroll-smooth`}
    >
      <body>{children}</body>
    </html>
  );
}
