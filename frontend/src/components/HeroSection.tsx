/* eslint-disable @next/next/no-img-element */
"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import { ArrowRight, ShieldCheck, Sparkles, Wallet } from "lucide-react";
import { formatEther } from "viem";
import { CHAIN_META } from "@/config/contracts";
import { ActiveListingItem } from "@/lib/nft";

interface HeroSectionProps {
  heroItem: ActiveListingItem | null;
  mounted: boolean;
  address?: string;
  isConnected: boolean;
  totalClaimableWei: bigint;
  onExplore: () => void;
  onOpenDetail: (item: ActiveListingItem) => void;
  onViewPortfolio: () => void;
  onOpenClaim: () => void;
}

function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export function HeroSection({
  heroItem,
  mounted,
  address,
  isConnected,
  totalClaimableWei,
  onExplore,
  onOpenDetail,
  onViewPortfolio,
  onOpenClaim,
}: HeroSectionProps) {
  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* Main Hero Banner with Random Listing Image Inline Behind/Beside Text */}
      <div className="relative overflow-hidden rounded-3xl border border-white/80 bg-gradient-to-br from-[#d9eafd] via-[#eaf3fe] to-[#98c4f4] p-6 shadow-xl shadow-blue-950/10 sm:p-8 lg:col-span-9 min-h-[250px] sm:min-h-[290px] flex items-center">
        {heroItem?.metadata?.image ? (
          <div
            onClick={() => onOpenDetail(heroItem)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === "Enter" && onOpenDetail(heroItem)}
            className="absolute inset-y-0 right-0 w-full sm:w-[58%] cursor-pointer overflow-hidden"
            title={`Featured: ${heroItem.metadata.name}`}
          >
            <img
              src={heroItem.metadata.image}
              alt={heroItem.metadata.name}
              className="h-full w-full object-cover object-center opacity-30 sm:opacity-95 transition duration-500 hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#eaf3fe] via-[#eaf3fe]/85 sm:via-[#eaf3fe]/55 to-transparent" />
            <div className="absolute bottom-3 right-3 hidden sm:flex items-center gap-2 rounded-full border border-white/60 bg-white/85 px-3 py-1 text-[11px] font-bold text-slate-800 shadow backdrop-blur">
              <span>{heroItem.metadata.name}</span>
              <span className="text-[#2563eb]">{formatEther(heroItem.price)} ETH</span>
              <span className="rounded bg-[#62a1e5]/20 px-1.5 py-0.5 text-[10px] text-[#1d4ed8]">
                {CHAIN_META[heroItem.chainId].short}
              </span>
            </div>
          </div>
        ) : (
          <div className="pointer-events-none absolute -right-12 -top-12 h-72 w-72 rounded-full bg-[#62a1e5]/35 blur-3xl" />
        )}

        <div className="relative z-10 max-w-md space-y-3.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#62a1e5]/40 bg-white/80 px-3 py-1 text-[11px] font-bold text-[#1d4ed8] backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-[#ef3e36]" />
            <span>0% Fee • Immutable On-Chain Escrow</span>
          </div>

          <h1 className="text-3xl font-black leading-[1.08] tracking-tight text-slate-900 sm:text-5xl">
            Poidh NFT
            <br />
            Marketplace
          </h1>

          <p className="text-sm font-bold text-[#1e4d92] sm:text-base">
            Collect. Trade. Earn.
          </p>
          <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
            Discover and trade official poidh v1, v2, and v3 NFTs across Ethereum, Arbitrum, and Base.
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-2.5">
            <button
              onClick={onExplore}
              className="inline-flex items-center gap-2 rounded-full bg-[#2563eb] px-5 py-2.5 text-xs font-extrabold text-white shadow-lg shadow-blue-600/25 transition hover:bg-[#1d4ed8] sm:text-sm"
            >
              Explore Marketplace <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Right Card: Your Wallet (Desktop + Tablet) */}
      <div className="rounded-3xl border border-white/80 bg-white/90 p-5 shadow-xl shadow-blue-950/10 backdrop-blur-md lg:col-span-3 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500">Your Wallet</span>
            <ShieldCheck className="h-4 w-4 text-[#2563eb]" />
          </div>

          {mounted && isConnected && address ? (
            <>
              <div className="flex items-center gap-2.5 rounded-2xl bg-[#eef4fc] px-3 py-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#62a1e5] text-xs font-black text-white">
                  P
                </div>
                <span className="font-mono text-xs font-bold text-slate-800">{shortAddr(address)}</span>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-400">Claimable Proceeds</div>
                <div className="text-2xl font-black tracking-tight text-slate-900">
                  {Number(formatEther(totalClaimableWei)).toFixed(4)} <span className="text-sm font-bold text-[#2563eb]">ETH</span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">Accrued from sales & royalties</p>
              </div>
            </>
          ) : (
            <div className="space-y-3 py-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#62a1e5]/15 text-[#2563eb]">
                <Wallet className="h-5 w-5" />
              </div>
              <p className="text-xs text-slate-500">
                Connect your wallet to list poidh NFTs or claim ETH proceeds.
              </p>
              {mounted && <ConnectButton chainStatus="icon" showBalance={false} />}
            </div>
          )}
        </div>

        {mounted && isConnected && (
          <div className="space-y-2 pt-1">
            <button
              onClick={onViewPortfolio}
              className="w-full rounded-xl border border-slate-200 bg-white py-2 text-xs font-bold text-slate-800 transition hover:bg-slate-50"
            >
              View Portfolio
            </button>
            <button
              onClick={onOpenClaim}
              className="w-full rounded-xl bg-[#2563eb] py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#1d4ed8]"
            >
              Withdraw ETH
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
