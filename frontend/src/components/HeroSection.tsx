/* eslint-disable @next/next/no-img-element */
"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import { formatEther } from "viem";
import { CHAIN_META } from "@/config/contracts";
import { ActiveListingItem } from "@/lib/nft";

interface HeroSectionProps {
  heroItem: ActiveListingItem | null;
  onExplore: () => void;
  onOpenDetail: (item: ActiveListingItem) => void;
}

export function HeroSection({
  heroItem,
  onExplore,
  onOpenDetail,
}: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden rounded-3xl border border-white/40 bg-gradient-to-br from-[#4789d1] via-[#62a1e5] to-[#74b2f2] p-6 text-white shadow-xl shadow-blue-950/15 sm:p-9 min-h-[230px] sm:min-h-[270px] flex items-center">
      {heroItem?.metadata?.image ? (
        <div
          onClick={() => onOpenDetail(heroItem)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === "Enter" && onOpenDetail(heroItem)}
          className="absolute inset-y-0 right-0 w-full sm:w-[55%] cursor-pointer overflow-hidden"
          title={`Featured: ${heroItem.metadata.name}`}
        >
          <img
            src={heroItem.metadata.image}
            alt={heroItem.metadata.name}
            className="h-full w-full object-cover object-center opacity-35 sm:opacity-95 transition duration-500 hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#4b8dd6] via-[#5899df]/85 sm:via-[#5899df]/50 to-transparent" />
          <div className="absolute bottom-3 right-3 hidden sm:flex items-center gap-2 rounded-full border border-white/60 bg-white/90 px-3 py-1 text-[11px] font-bold text-slate-900 shadow backdrop-blur">
            <span>{heroItem.metadata.name}</span>
            <span className="text-[#ef3e36]">{formatEther(heroItem.price)} ETH</span>
            <span className="rounded bg-[#62a1e5]/20 px-1.5 py-0.5 text-[10px] text-[#1d4ed8]">
              {CHAIN_META[heroItem.chainId].short}
            </span>
          </div>
        </div>
      ) : (
        <div className="pointer-events-none absolute -right-12 -top-12 h-72 w-72 rounded-full bg-white/20 blur-3xl" />
      )}

      <div className="relative z-10 max-w-lg space-y-3.5">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-white/20 px-3 py-1 text-[11px] font-bold text-white backdrop-blur">
          <Sparkles className="h-3.5 w-3.5 text-[#ffd6d4]" />
          <span>0% Fee • Immutable On-Chain Escrow</span>
        </div>

        <h1 className="text-3xl font-black leading-[1.08] tracking-tight text-white sm:text-5xl drop-shadow-sm">
          Poidh NFT Marketplace
        </h1>

        <p className="text-sm font-extrabold text-white/95 sm:text-base">
          Collect. Trade. Earn.
        </p>
        <p className="text-xs leading-relaxed text-white/90 sm:text-sm">
          Discover and trade official poidh v1, v2, and v3 NFTs across Ethereum, Arbitrum, and Base.
        </p>

        <div className="pt-1">
          <button
            onClick={onExplore}
            className="inline-flex items-center gap-2 rounded-full bg-[#ef3e36] px-6 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-red-950/25 transition hover:bg-[#dc2626] sm:text-sm"
          >
            Explore Marketplace <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
