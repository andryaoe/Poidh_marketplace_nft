import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: "poidh NFT Marketplace | Ethereum, Arbitrum & Base",
  description:
    "Immutable, permissionless, zero-fee NFT marketplace for poidh v1, v2, and v3 collections across Ethereum, Arbitrum, and Base.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#eef4fc] text-slate-900 antialiased selection:bg-[#2563eb] selection:text-white">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
