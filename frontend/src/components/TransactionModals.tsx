/* eslint-disable @next/next/no-img-element */
"use client";

import { AlertCircle, ArrowLeftRight, CheckCircle2, ExternalLink, ImageOff, Loader2, Wallet, X } from "lucide-react";
import { formatEther } from "viem";
import { CHAIN_META, SupportedChainId } from "@/config/contracts";
import { ActiveListingItem, OwnedNftItem } from "@/lib/nft";

export interface TxProgressState {
  title: string;
  step: 1 | 2 | 3; // 1: Wallet Confirmation, 2: Blockchain Processing, 3: Complete
}

export interface TxSuccessState {
  title: string;
  subtitle: string;
  txUrl?: string;
}

interface TransactionModalsProps {
  address?: string;
  connectedChainId?: number;
  onGoToPortfolio?: () => void;
  modalError: string | null;
  listTarget: OwnedNftItem | null;
  buyTarget: ActiveListingItem | null;
  listPrice: string;
  setListPrice: (v: string) => void;
  isApproved: boolean;
  checkingApproval: boolean;
  busyKey: string | null;
  txProgress: TxProgressState | null;
  txSuccess: TxSuccessState | null;
  claimOpen: boolean;
  pendingEth: Record<SupportedChainId, bigint>;
  onSwitchChain: (cid: SupportedChainId) => void;
  onCloseList: () => void;
  onCloseBuy: () => void;
  onCloseSuccess: () => void;
  onCloseClaim: () => void;
  onApprove: () => void;
  onConfirmList: () => void;
  onConfirmBuy: (item: ActiveListingItem) => void;
  onWithdraw: (cid: SupportedChainId) => void;
}

export function TransactionModals({
  address,
  connectedChainId,
  onGoToPortfolio,
  modalError,
  listTarget,
  buyTarget,
  listPrice,
  setListPrice,
  isApproved,
  checkingApproval,
  busyKey,
  txProgress,
  txSuccess,
  claimOpen,
  pendingEth,
  onSwitchChain,
  onCloseList,
  onCloseBuy,
  onCloseSuccess,
  onCloseClaim,
  onApprove,
  onConfirmList,
  onConfirmBuy,
  onWithdraw,
}: TransactionModalsProps) {
  const totalWei = pendingEth[1] + pendingEth[42161] + pendingEth[8453];

  const renderErr = () =>
    modalError ? (
      <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-2.5 text-xs font-semibold text-red-800">
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span className="break-all">{modalError}</span>
      </div>
    ) : null;

  return (
    <>
      {/* 1. List NFT for Sale Modal */}
      {listTarget && !txProgress && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">List NFT for Sale</h3>
              <button onClick={onCloseList} className="rounded-full p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-[#f5f8fe] p-3 border border-blue-100">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100 flex items-center justify-center">
                {listTarget.metadata?.image ? <img src={listTarget.metadata.image} alt="" className="max-h-full max-w-full object-contain" /> : <ImageOff className="h-6 w-6 text-slate-300" />}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold text-slate-900">{listTarget.metadata?.name || `poidh #${listTarget.tokenId.toString()}`}</div>
                <div className="text-xs font-semibold text-slate-500">{listTarget.collection.shortName} • #{listTarget.tokenId.toString()}</div>
              </div>
            </div>
            {renderErr()}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">Price (ETH)</label>
              <input type="number" step="0.0001" min="0" value={listPrice} onChange={(e) => setListPrice(e.target.value)} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-extrabold text-slate-900 focus:border-[#2563eb] focus:bg-white focus:outline-none" />
              <div className="rounded-xl bg-blue-50/70 p-2.5 text-[11px] font-medium text-slate-600">
                Your NFT will be held in escrow until the listing is canceled or sold. {listTarget.collection.supportsRoyalty ? `Includes ${listTarget.collection.royaltyPercent}% ERC-2981 royalty.` : "0% royalty."}
              </div>
            </div>
            {connectedChainId !== listTarget.chainId ? (
              <button onClick={() => onSwitchChain(listTarget.chainId)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563eb] py-2.5 text-sm font-bold text-white hover:bg-[#1d4ed8]">
                <ArrowLeftRight className="h-4 w-4" /> Switch Network to {CHAIN_META[listTarget.chainId].name}
              </button>
            ) : (
              <div className="space-y-2">
                {!isApproved && (
                  <button disabled={checkingApproval || busyKey === "approve"} onClick={onApprove} className="w-full rounded-xl border border-[#2563eb] bg-blue-50 py-2.5 text-sm font-bold text-[#2563eb] hover:bg-blue-100 disabled:opacity-50">
                    {checkingApproval ? "Checking Approval..." : busyKey === "approve" ? "Approving..." : "Step 1: Approve Marketplace"}
                  </button>
                )}
                <button disabled={!isApproved || busyKey === "list"} onClick={onConfirmList} className="w-full rounded-xl bg-[#2563eb] py-2.5 text-sm font-bold text-white shadow hover:bg-[#1d4ed8] disabled:opacity-40">
                  {isApproved ? "Confirm Listing" : "Step 2: Confirm Listing (Approve First)"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. Confirm Purchase Modal */}
      {buyTarget && !txProgress && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Confirm Purchase</h3>
              <button onClick={onCloseBuy} className="rounded-full p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-[#f5f8fe] p-3 border border-blue-100">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100 flex items-center justify-center">
                {buyTarget.metadata?.image ? <img src={buyTarget.metadata.image} alt="" className="max-h-full max-w-full object-contain" /> : <ImageOff className="h-6 w-6 text-slate-300" />}
              </div>
              <div className="min-w-0">
                <div className="truncate text-sm font-extrabold text-slate-900">{buyTarget.metadata?.name || `poidh #${buyTarget.tokenId.toString()}`}</div>
                <div className="text-xs font-semibold text-slate-500">{buyTarget.collection?.shortName} • #{buyTarget.tokenId.toString()}</div>
              </div>
            </div>
            {renderErr()}
            <div className="space-y-2 rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-xs">
              <div className="flex justify-between font-semibold"><span className="text-slate-500">Price</span><span className="font-extrabold text-slate-900">{formatEther(buyTarget.price)} ETH</span></div>
              <div className="flex justify-between font-semibold"><span className="text-slate-500">Marketplace Fee</span><span className="text-emerald-600 font-bold">0 ETH (0%)</span></div>
              <div className="flex justify-between font-semibold"><span className="text-slate-500">Creator Royalty</span><span className="text-slate-700">{buyTarget.collection?.supportsRoyalty ? `${buyTarget.collection.royaltyPercent}% (Included)` : "0%"}</span></div>
            </div>
            {connectedChainId !== buyTarget.chainId ? (
              <button onClick={() => onSwitchChain(buyTarget.chainId)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563eb] py-2.5 text-sm font-bold text-white hover:bg-[#1d4ed8]">
                <ArrowLeftRight className="h-4 w-4" /> Switch Network to {CHAIN_META[buyTarget.chainId].name}
              </button>
            ) : (
              <div className="space-y-2">
                <button onClick={() => onConfirmBuy(buyTarget)} className="w-full rounded-xl bg-[#2563eb] py-2.5 text-sm font-bold text-white shadow hover:bg-[#1d4ed8]">Buy Now</button>
                <button onClick={onCloseBuy} className="w-full rounded-xl border border-slate-200 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50">Cancel</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. Processing Transaction Stepper Modal */}
      {txProgress && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center space-y-4 shadow-2xl">
            <Loader2 className="mx-auto h-12 w-12 animate-spin text-[#2563eb]" />
            <div>
              <h3 className="text-base font-extrabold text-slate-900">{txProgress.title}</h3>
              <p className="mt-1 text-xs text-slate-500">Please confirm the transaction in your wallet.</p>
            </div>
            <div className="space-y-2 rounded-2xl bg-[#f5f8fe] p-3.5 text-left text-xs font-semibold">
              {[
                { n: 1, label: "Wallet Confirmation" },
                { n: 2, label: "Blockchain Processing" },
                { n: 3, label: "Complete" },
              ].map((s) => (
                <div key={s.n} className="flex items-center gap-2.5">
                  {txProgress.step > s.n ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                  ) : txProgress.step === s.n ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#2563eb] shrink-0" />
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-slate-300 shrink-0" />
                  )}
                  <span className={txProgress.step >= s.n ? "text-slate-900" : "text-slate-400"}>{s.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. Transaction Successful Modal */}
      {txSuccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center space-y-4 shadow-2xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">{txSuccess.title}</h3>
              <p className="mt-1 text-xs text-slate-500">{txSuccess.subtitle}</p>
            </div>
            <div className="space-y-2 pt-1">
              <button onClick={onCloseSuccess} className="w-full rounded-xl bg-[#2563eb] py-2.5 text-sm font-bold text-white hover:bg-[#1d4ed8]">Continue</button>
              {txSuccess.txUrl && (
                <a href={txSuccess.txUrl} target="_blank" rel="noreferrer" className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50">
                  View Transaction <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. Claim Your ETH (Settlement) Modal */}
      {claimOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2"><Wallet className="h-5 w-5 text-[#2563eb]" /><h3 className="text-base font-extrabold text-slate-900">Your Wallet & Proceeds</h3></div>
              <button onClick={onCloseClaim} className="rounded-full p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            {address && (
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs border border-slate-100">
                <span className="font-mono font-bold text-slate-700">{address.slice(0, 6)}...{address.slice(-4)}</span>
                {onGoToPortfolio && (
                  <button onClick={onGoToPortfolio} className="font-bold text-[#2563eb] hover:underline">
                    View My NFTs →
                  </button>
                )}
              </div>
            )}
            <div className="rounded-2xl bg-[#f5f8fe] p-4 text-center border border-blue-100">
              <div className="text-xs font-semibold text-slate-500">Available Balance</div>
              <div className="mt-1 text-3xl font-black text-slate-900">{Number(formatEther(totalWei)).toFixed(4)} ETH</div>
              <p className="mt-1 text-[11px] text-slate-500">Earned ETH from completed sales and royalties.</p>
            </div>
            {renderErr()}
            <div className="space-y-2">
              {([1, 42161, 8453] as SupportedChainId[]).map((cid) => {
                const amt = pendingEth[cid];
                const hasEth = amt > BigInt(0);
                return (
                  <div key={cid} className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5">
                    <div>
                      <div className="text-xs font-extrabold text-slate-900">{CHAIN_META[cid].name}</div>
                      <div className="text-xs font-semibold text-slate-500">{Number(formatEther(amt)).toFixed(4)} ETH</div>
                    </div>
                    {!hasEth ? (
                      <span className="text-[11px] font-bold text-slate-400">0 ETH</span>
                    ) : connectedChainId !== cid ? (
                      <button onClick={() => onSwitchChain(cid)} className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#2563eb] hover:bg-blue-100">Switch</button>
                    ) : (
                      <button onClick={() => onWithdraw(cid)} className="rounded-lg bg-[#2563eb] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1d4ed8]">Withdraw ETH</button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
