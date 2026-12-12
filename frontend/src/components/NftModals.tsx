/* eslint-disable @next/next/no-img-element */
"use client";

import { AlertCircle, ArrowLeftRight, CheckCircle2, ExternalLink, ImageOff, Loader2, X } from "lucide-react";
import { formatEther } from "viem";
import { CHAIN_META, SupportedChainId } from "@/config/contracts";
import { ActiveListingItem, OwnedNftItem } from "@/lib/nft";

function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

interface ModalsProps {
  address?: string;
  connectedChainId?: number;
  statusMsg: { type: "info" | "success" | "error"; text: string; txUrl?: string } | null;
  detailItem: ActiveListingItem | null;
  listTarget: OwnedNftItem | null;
  listPrice: string;
  setListPrice: (v: string) => void;
  isApproved: boolean;
  checkingApproval: boolean;
  busyKey: string | null;
  onSwitchChain: (chainId: SupportedChainId) => void;
  onCloseDetail: () => void;
  onCloseList: () => void;
  onBuy: (item: ActiveListingItem) => void;
  onCancel: (item: ActiveListingItem) => void;
  onApprove: () => void;
  onConfirmList: () => void;
}

export function NftModals({
  address,
  connectedChainId,
  statusMsg,
  detailItem,
  listTarget,
  listPrice,
  setListPrice,
  isApproved,
  checkingApproval,
  busyKey,
  onSwitchChain,
  onCloseDetail,
  onCloseList,
  onBuy,
  onCancel,
  onApprove,
  onConfirmList,
}: ModalsProps) {
  const renderInlineStatus = () =>
    statusMsg ? (
      <div
        className={`flex flex-col gap-1 rounded-xl border p-2.5 text-xs font-semibold ${
          statusMsg.type === "error"
            ? "border-red-200 bg-red-50 text-red-800"
            : statusMsg.type === "success"
            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
            : "border-blue-200 bg-blue-50 text-blue-900"
        }`}
      >
        <div className="flex items-start gap-2">
          {statusMsg.type === "info" && <Loader2 className="mt-0.5 h-3.5 w-3.5 animate-spin shrink-0" />}
          {statusMsg.type === "error" && <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
          {statusMsg.type === "success" && <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />}
          <span className="break-all">{statusMsg.text}</span>
        </div>
        {statusMsg.txUrl && (
          <a href={statusMsg.txUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[#2563eb] underline">
            View Transaction <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    ) : null;

  return (
    <>
      {detailItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <button onClick={onCloseDetail} className="absolute right-4 top-4 z-10 rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900">
              <X className="h-4 w-4" />
            </button>
            <div className="grid grid-cols-1 md:grid-cols-2">
              <div className="bg-slate-100 h-64 md:h-full md:max-h-[420px] flex items-center justify-center">
                {detailItem.metadata?.image ? (
                  <img src={detailItem.metadata.image} alt={detailItem.metadata.name} className="max-h-full w-full object-contain" />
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
                {renderInlineStatus()}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Current Price</span>
                    <span>{detailItem.collection?.supportsRoyalty ? `Includes ${detailItem.collection.royaltyPercent}% ERC-2981 royalty` : "0% royalty • 0% fee"}</span>
                  </div>
                  <div className="text-2xl font-black text-slate-900">{formatEther(detailItem.price)} ETH</div>
                  {connectedChainId !== detailItem.chainId ? (
                    <button onClick={() => onSwitchChain(detailItem.chainId)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563eb] py-2.5 text-sm font-bold text-white hover:bg-blue-700">
                      <ArrowLeftRight className="h-4 w-4" /> Switch Network to {CHAIN_META[detailItem.chainId].name}
                    </button>
                  ) : address && detailItem.seller.toLowerCase() === address.toLowerCase() ? (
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
            {renderInlineStatus()}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Sale Price (ETH)</label>
              <input type="number" step="0.0001" min="0" value={listPrice} onChange={(e) => setListPrice(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-900 focus:border-[#62a1e5] focus:bg-white focus:outline-none" />
              <p className="text-[11px] text-slate-500">
                0% marketplace fee. {listTarget.collection.supportsRoyalty ? `${listTarget.collection.royaltyPercent}% ERC-2981 royalty applies on sale.` : "No ERC-2981 royalty on this v3 collection."}
              </p>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              {connectedChainId !== listTarget.chainId ? (
                <button onClick={() => onSwitchChain(listTarget.chainId)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563eb] py-2.5 text-sm font-bold text-white hover:bg-blue-700">
                  <ArrowLeftRight className="h-4 w-4" /> Switch Network to {CHAIN_META[listTarget.chainId].name}
                </button>
              ) : (
                <>
                  {!isApproved && (
                    <button disabled={checkingApproval || busyKey === "approve"} onClick={onApprove} className="w-full rounded-xl border border-[#62a1e5] bg-[#62a1e5]/15 py-2.5 text-sm font-bold text-[#1d4ed8] hover:bg-[#62a1e5]/25 disabled:opacity-50">
                      {checkingApproval ? "Checking Approval..." : busyKey === "approve" ? "Approving in Wallet..." : "Step 1: Approve Marketplace"}
                    </button>
                  )}
                  <button disabled={!isApproved || busyKey === "list"} onClick={onConfirmList} className="w-full rounded-xl bg-[#ef3e36] py-2.5 text-sm font-bold text-white hover:bg-[#dc2626] disabled:opacity-40">
                    {busyKey === "list" ? "Listing in Wallet..." : isApproved ? "List NFT for Sale" : "Step 2: List NFT (Approve First)"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
