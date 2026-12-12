/* eslint-disable @next/next/no-img-element */
"use client";

import {
  ArrowRight,
  BadgeCheck,
  Globe,
  ImageOff,
  Layers,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { formatEther } from "viem";
import { CHAIN_META, POIDH_COLLECTIONS, SupportedChainId } from "@/config/contracts";
import { ActiveListingItem } from "@/lib/nft";

interface HeroProps {
  listings: ActiveListingItem[];
  collectionFilter: string;
  onSelectCollection: (id: string) => void;
  onSelectChain: (chainId: SupportedChainId | "all") => void;
  onExploreClick: () => void;
  onListClick: () => void;
  onOpenDetail: (item: ActiveListingItem) => void;
}

export function MarketplaceHero({
  listings,
  collectionFilter,
  onSelectCollection,
  onSelectChain,
  onExploreClick,
  onListClick,
  onOpenDetail,
}: HeroProps) {
  const featured = listings.slice(0, 3);
  const countByChain = (cid: SupportedChainId) => listings.filter((x) => x.chainId === cid).length;

  return (
    <div className="space-y-6">
      {/* Vibrant POIDH Sky-Blue Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1b4a8c] via-[#3d82cf] to-[#62a1e5] px-5 pt-7 pb-14 text-white shadow-2xl shadow-blue-950/20 sm:px-8 sm:pt-10 sm:pb-16">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-[#ef3e36]/20 blur-3xl" />

        <div className="relative grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur-md">
              <BadgeCheck className="h-4 w-4 text-white" />
              <span>Official 6 poidh NFT Collections • Zero Platform Fee</span>
            </div>

            <h1 className="text-3xl font-black leading-tight tracking-tight sm:text-5xl">
              Your Next <span className="text-[#ffd6d4]">poidh NFT</span>
              <br />
              Marketplace
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-white/90 sm:text-base">
              Buy and sell verified poidh v1, v2, and v3 NFTs across Ethereum, Arbitrum, and Base. Secured by immutable smart contract escrow and pull payments.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={onExploreClick}
                className="inline-flex items-center gap-2 rounded-full bg-[#ef3e36] px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-red-950/25 transition hover:bg-[#dc2626]"
              >
                Explore Now <ArrowRight className="h-4 w-4" />
              </button>
              <button
                onClick={onListClick}
                className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-white/15 px-6 py-3 text-sm font-bold text-white backdrop-blur-md transition hover:bg-white/25"
              >
                List My NFT
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4">
              {[
                { icon: ShieldCheck, label: "Immutable Escrow" },
                { icon: Sparkles, label: "0% Market Fee" },
                { icon: Wallet, label: "Pull Payments" },
                { icon: Globe, label: "3 Networks Live" },
              ].map((item) => (
                <div key={item.label} className="flex items-center gap-2 text-xs font-semibold text-white/90">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 backdrop-blur">
                    <item.icon className="h-4 w-4" />
                  </div>
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right Floating Showcase Cards */}
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            {featured.length > 0 ? (
              featured.slice(0, 2).map((item) => (
                <button
                  key={`${item.chainId}-${item.nft}-${item.tokenId.toString()}`}
                  onClick={() => onOpenDetail(item)}
                  className="group overflow-hidden rounded-2xl border border-white/30 bg-white/15 p-2.5 text-left backdrop-blur-md transition hover:-translate-y-1 hover:bg-white/25"
                >
                  <div className="aspect-square overflow-hidden rounded-xl bg-slate-950/25">
                    {item.metadata?.image ? (
                      <img src={item.metadata.image} alt={item.metadata.name} className="h-full w-full object-contain group-hover:scale-105 transition" />
                    ) : (
                      <div className="flex h-full items-center justify-center"><ImageOff className="h-8 w-8 text-white/60" /></div>
                    )}
                  </div>
                  <div className="mt-2 truncate text-xs font-extrabold text-white">{item.metadata?.name || `poidh #${item.tokenId.toString()}`}</div>
                  <div className="text-[11px] font-bold text-[#ffd6d4]">{formatEther(item.price)} ETH • {CHAIN_META[item.chainId].short}</div>
                </button>
              ))
            ) : (
              [
                { title: "Arbitrum v1–v3", sub: "5% Royalty (v1/v2)", cid: 42161 as SupportedChainId, badge: "ARB" },
                { title: "Base v2–v3", sub: "Low Gas Escrow", cid: 8453 as SupportedChainId, badge: "BASE" },
                { title: "Ethereum v3", sub: "Mainnet Claims", cid: 1 as SupportedChainId, badge: "ETH" },
                { title: "ERC-2981", sub: "Creator Royalties", cid: "all" as const, badge: "5%" },
              ].map((card) => (
                <button
                  key={card.title}
                  onClick={() => onSelectChain(card.cid)}
                  className="rounded-2xl border border-white/30 bg-white/15 p-4 text-left backdrop-blur-md transition hover:-translate-y-1 hover:bg-white/25"
                >
                  <span className="inline-block rounded-lg bg-[#ef3e36] px-2 py-0.5 text-[10px] font-black text-white">{card.badge}</span>
                  <div className="mt-2.5 text-sm font-extrabold text-white">{card.title}</div>
                  <div className="text-[11px] text-white/80">{card.sub}</div>
                </button>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Overlapping White Pill Bar (6 Collections) */}
      <div className="relative z-10 mx-auto -mt-12 max-w-6xl px-2">
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xl shadow-blue-950/10 sm:grid-cols-4 lg:grid-cols-7">
          <button
            onClick={() => onSelectCollection("all")}
            className={`flex flex-col items-center justify-center gap-1 rounded-xl p-2.5 text-center transition ${
              collectionFilter === "all" ? "bg-[#ef3e36] text-white shadow-sm" : "bg-slate-50 text-slate-700 hover:bg-slate-100"
            }`}
          >
            <Layers className="h-4 w-4" />
            <span className="text-xs font-extrabold">All (6)</span>
          </button>
          {POIDH_COLLECTIONS.map((col) => (
            <button
              key={col.id}
              onClick={() => onSelectCollection(collectionFilter === col.id ? "all" : col.id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl p-2.5 text-center transition ${
                collectionFilter === col.id ? "bg-[#ef3e36] text-white shadow-sm" : "bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              <span className="text-xs font-extrabold">{col.shortName}</span>
              <span className={`text-[10px] font-semibold ${collectionFilter === col.id ? "text-white/85" : "text-slate-400"}`}>
                {col.supportsRoyalty ? "5% Royalty" : "0% Royalty"}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Trending Network Collections Cards */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900">Collections by Network</h2>
          <button onClick={() => onSelectChain("all")} className="text-xs font-bold text-[#2563eb] hover:underline">
            View All →
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            { cid: 42161 as SupportedChainId, title: "poidh on Arbitrum", desc: "Supports v1, v2 (5% royalty), and v3", bg: "from-sky-100 to-blue-200 border-sky-200" },
            { cid: 8453 as SupportedChainId, title: "poidh on Base", desc: "Supports v2 (5% royalty) and v3", bg: "from-blue-100 to-indigo-200 border-blue-200" },
            { cid: 1 as SupportedChainId, title: "poidh on Ethereum", desc: "Supports Mainnet v3 claims", bg: "from-rose-100 to-orange-100 border-rose-200" },
          ].map((net) => (
            <button
              key={net.cid}
              onClick={() => onSelectChain(net.cid)}
              className={`flex items-center justify-between rounded-2xl border bg-gradient-to-br ${net.bg} p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md`}
            >
              <div>
                <div className="text-sm font-extrabold text-slate-900">{net.title}</div>
                <div className="text-xs text-slate-600">{net.desc}</div>
                <div className="mt-2 inline-block rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
                  {countByChain(net.cid)} Active Listings
                </div>
              </div>
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-slate-900 shadow-sm">
                <ArrowRight className="h-4 w-4" />
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
