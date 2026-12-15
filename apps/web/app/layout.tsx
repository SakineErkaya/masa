import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "@repo/ui/globals.css";

// latin-ext carries Turkish letters (ğ, ş, ı, İ); without it they fall back to another font
const geist = Geist({ subsets: ["latin", "latin-ext"], variable: "--font-sans" });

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
    <html lang="tr" className={`${geist.variable} font-sans antialiased`}>
      <body>{children}</body>
    </html>
  );
}
