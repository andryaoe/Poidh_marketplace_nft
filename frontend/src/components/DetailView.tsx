/* eslint-disable @next/next/no-img-element */
"use client";

import { ArrowLeft, ArrowLeftRight, ExternalLink, ImageOff, Tag } from "lucide-react";
import { useState } from "react";
import { formatEther } from "viem";
import { CHAIN_META, MARKETPLACE_ADDRESSES, SupportedChainId } from "@/config/contracts";
import { ActiveListingItem } from "@/lib/nft";

function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

interface DetailViewProps {
  item: ActiveListingItem;
  address?: string;
  connectedChainId?: number;
  onBack: () => void;
  onSwitchChain: (cid: SupportedChainId) => void;
  onBuyClick: (item: ActiveListingItem) => void;
  onCancelClick: (item: ActiveListingItem) => void;
}

export function DetailView({
  item,
  address,
  connectedChainId,
  onBack,
  onSwitchChain,
  onBuyClick,
  onCancelClick,
}: DetailViewProps) {
  const [subTab, setSubTab] = useState<"details" | "contract">("details");
  const meta = CHAIN_META[item.chainId];
  const isSeller = address && item.seller.toLowerCase() === address.toLowerCase();
  const marketAddr = MARKETPLACE_ADDRESSES[item.chainId];

  return (
    <div className="rounded-3xl border border-white/80 bg-white/95 p-4 shadow-xl shadow-blue-950/10 sm:p-6 space-y-5">
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Marketplace
        </button>
        <span className="rounded-full bg-[#62a1e5]/15 px-3 py-1 text-xs font-bold text-[#1d4ed8]">
          {meta.name} • {item.collection?.version || "poidh"}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
        <div className="flex items-center justify-center overflow-hidden rounded-2xl bg-slate-100 p-3 md:col-span-5 max-h-[360px]">
          {item.metadata?.image ? (
            <img src={item.metadata.image} alt={item.metadata.name} className="max-h-[330px] max-w-full object-contain rounded-xl" />
          ) : (
            <ImageOff className="h-16 w-16 text-slate-300" />
          )}
        </div>

        <div className="space-y-4 md:col-span-7">
          <div>
            <div className="text-xs font-bold text-[#2563eb]">{item.collection?.name || meta.name}</div>
            <h2 className="mt-1 text-2xl font-black text-slate-900">
              {item.metadata?.name || `poidh #${item.tokenId.toString()}`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">Token #{item.tokenId.toString()} • Held in immutable escrow</p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-[#f6f9fe] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold">Current Price</span>
              <span className="font-semibold">
                {item.collection?.supportsRoyalty ? `${item.collection.royaltyPercent}% ERC-2981 Royalty` : "0% Royalty • 0% Fee"}
              </span>
            </div>
            <div className="text-3xl font-black text-slate-900">{formatEther(item.price)} ETH</div>

            {connectedChainId !== item.chainId ? (
              <button
                onClick={() => onSwitchChain(item.chainId)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563eb] py-3 text-sm font-bold text-white hover:bg-[#1d4ed8]"
              >
                <ArrowLeftRight className="h-4 w-4" /> Switch Network to {meta.name}
              </button>
            ) : isSeller ? (
              <button
                onClick={() => onCancelClick(item)}
                className="w-full rounded-xl border border-amber-300 bg-amber-100 py-3 text-sm font-bold text-amber-900 hover:bg-amber-200"
              >
                Cancel Listing & Recover NFT
              </button>
            ) : (
              <button
                onClick={() => onBuyClick(item)}
                className="w-full rounded-xl bg-[#2563eb] py-3 text-sm font-bold text-white shadow-md shadow-blue-600/20 hover:bg-[#1d4ed8]"
              >
                Buy Now for {formatEther(item.price)} ETH
              </button>
            )}
          </div>

          {/* Tabs: Details / Contract */}
          <div>
            <div className="flex gap-4 border-b border-slate-200 text-xs font-bold">
              <button
                onClick={() => setSubTab("details")}
                className={`pb-2 transition ${subTab === "details" ? "border-b-2 border-[#2563eb] text-[#2563eb]" : "text-slate-400"}`}
              >
                Details
              </button>
              <button
                onClick={() => setSubTab("contract")}
                className={`pb-2 transition ${subTab === "contract" ? "border-b-2 border-[#2563eb] text-[#2563eb]" : "text-slate-400"}`}
              >
                Contract & Seller
              </button>
            </div>

            {subTab === "details" ? (
              <div className="pt-3 space-y-3">
                <p className="text-xs leading-relaxed text-slate-600">
                  {item.metadata?.description || "Official poidh NFT held safely in non-custodial escrow."}
                </p>
                {item.metadata?.attributes && item.metadata.attributes.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {item.metadata.attributes.slice(0, 6).map((a, idx) => (
                      <div key={idx} className="rounded-xl border border-blue-100 bg-blue-50/50 p-2">
                        <div className="text-[10px] font-bold uppercase text-[#2563eb]">{a.trait_type || "Trait"}</div>
                        <div className="truncate text-xs font-bold text-slate-800">{String(a.value ?? "")}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="pt-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">NFT Collection</span>
                  <a href={`${meta.explorerUrl}/address/${item.nft}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono font-bold text-[#2563eb] hover:underline">
                    {shortAddr(item.nft)} <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Escrow Marketplace</span>
                  <a href={`${meta.explorerUrl}/address/${marketAddr}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono font-bold text-[#2563eb] hover:underline">
                    {shortAddr(marketAddr)} <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Seller</span>
                  <a href={`${meta.explorerUrl}/address/${item.seller}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono font-bold text-[#2563eb] hover:underline">
                    {shortAddr(item.seller)} <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Standard</span>
                  <span className="inline-flex items-center gap-1 font-bold text-slate-700"><Tag className="h-3 w-3" /> ERC-721</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
