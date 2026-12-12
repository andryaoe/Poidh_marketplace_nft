import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: "poidh NFT Marketplace | Ethereum, Arbitrum & Base",
  description:
    "Open-source, immutable, zero-fee NFT marketplace for poidh v1, v2, and v3 collections across Ethereum, Arbitrum, and Base.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#090d16] text-slate-100 antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
