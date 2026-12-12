/* eslint-disable @next/next/no-img-element */
"use client";

import { ImageOff, X } from "lucide-react";
import { formatEther } from "viem";
import { CHAIN_META } from "@/config/contracts";
import { ActiveListingItem, OwnedNftItem } from "@/lib/nft";

function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

interface ModalsProps {
  address?: string;
  detailItem: ActiveListingItem | null;
  listTarget: OwnedNftItem | null;
  listPrice: string;
  setListPrice: (v: string) => void;
  isApproved: boolean;
  checkingApproval: boolean;
  busyKey: string | null;
  onCloseDetail: () => void;
  onCloseList: () => void;
  onBuy: (item: ActiveListingItem) => void;
  onCancel: (item: ActiveListingItem) => void;
  onApprove: () => void;
  onConfirmList: () => void;
}

export function NftModals({
  address,
  detailItem,
  listTarget,
  listPrice,
  setListPrice,
  isApproved,
  checkingApproval,
  busyKey,
  onCloseDetail,
  onCloseList,
  onBuy,
  onCancel,
  onApprove,
  onConfirmList,
}: ModalsProps) {
  return (
    <>
      {detailItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <button onClick={onCloseDetail} className="absolute right-4 top-4 z-10 rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900">
              <X className="h-4 w-4" />
            </button>
            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="bg-slate-100 aspect-square md:aspect-auto md:h-full">
                {detailItem.metadata?.image ? (
                  <img src={detailItem.metadata.image} alt={detailItem.metadata.name} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full min-h-[260px] items-center justify-center text-slate-300"><ImageOff className="h-12 w-12" /></div>
                )}
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-[#2563eb]">
                    <span>{detailItem.collection?.name || CHAIN_META[detailItem.chainId].name}</span>
                    <span className="rounded bg-[#ef3e36]/10 px-1.5 py-0.5 text-[#ef3e36]">{detailItem.collection?.version || "poidh"}</span>
                  </div>
                  <h2 className="mt-1 text-xl font-extrabold text-slate-900">{detailItem.metadata?.name || `poidh #${detailItem.tokenId.toString()}`}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Escrow Seller:{" "}
                    <a href={`${CHAIN_META[detailItem.chainId].explorerUrl}/address/${detailItem.seller}`} target="_blank" rel="noreferrer" className="font-semibold text-[#2563eb] hover:underline">
                      {shortAddr(detailItem.seller)}
                    </a>
                  </p>
                </div>
                {detailItem.metadata?.description && (
                  <p className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 border border-slate-100">{detailItem.metadata.description}</p>
                )}
                {detailItem.metadata?.attributes && detailItem.metadata.attributes.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {detailItem.metadata.attributes.slice(0, 6).map((attr, idx) => (
                      <div key={idx} className="rounded-lg border border-blue-100 bg-blue-50/50 px-2.5 py-1.5">
                        <div className="text-[10px] font-bold uppercase text-[#2563eb]">{attr.trait_type || "Trait"}</div>
                        <div className="text-xs font-bold text-slate-800 truncate">{String(attr.value ?? "")}</div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Current Price</span>
                    <span>{detailItem.collection?.supportsRoyalty ? `Includes ${detailItem.collection.royaltyPercent}% ERC-2981 royalty` : "0% royalty • 0% fee"}</span>
                  </div>
                  <div className="text-2xl font-black text-slate-900">{formatEther(detailItem.price)} ETH</div>
                  {address && detailItem.seller.toLowerCase() === address.toLowerCase() ? (
                    <button onClick={() => onCancel(detailItem)} className="w-full rounded-xl border border-amber-300 bg-amber-100 py-2.5 text-sm font-bold text-amber-900 hover:bg-amber-200">
                      Cancel Listing & Recover NFT
                    </button>
                  ) : (
                    <button onClick={() => onBuy(detailItem)} className="w-full rounded-xl bg-[#ef3e36] py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#dc2626]">
                      Buy Now for {formatEther(detailItem.price)} ETH
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {listTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">List {listTarget.metadata?.name || `poidh #${listTarget.tokenId.toString()}`}</h3>
                <p className="text-xs text-slate-500">{listTarget.collection.shortName} • Held in escrow by immutable marketplace</p>
              </div>
              <button onClick={onCloseList} className="text-sm font-bold text-slate-400 hover:text-slate-700">✕</button>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Sale Price (ETH)</label>
              <input type="number" step="0.0001" min="0" value={listPrice} onChange={(e) => setListPrice(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 focus:border-[#62a1e5] focus:bg-white focus:outline-none" />
              <p className="text-[11px] text-slate-500">
                0% marketplace fee. {listTarget.collection.supportsRoyalty ? `${listTarget.collection.royaltyPercent}% ERC-2981 royalty applies on sale.` : "No ERC-2981 royalty on this v3 collection."}
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-2">
              {!isApproved && (
                <button disabled={checkingApproval || busyKey === "approve"} onClick={onApprove} className="w-full rounded-xl border border-[#62a1e5] bg-[#62a1e5]/15 py-2.5 text-sm font-bold text-[#1d4ed8] hover:bg-[#62a1e5]/25 disabled:opacity-50">
                  {checkingApproval ? "Checking Approval..." : busyKey === "approve" ? "Approving..." : "Step 1: Approve Marketplace"}
                </button>
              )}
              <button disabled={!isApproved || busyKey === "list"} onClick={onConfirmList} className="w-full rounded-xl bg-[#ef3e36] py-2.5 text-sm font-bold text-white hover:bg-[#dc2626] disabled:opacity-40">
                {busyKey === "list" ? "Listing..." : isApproved ? "List NFT for Sale" : "Step 2: List NFT (Approve First)"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
