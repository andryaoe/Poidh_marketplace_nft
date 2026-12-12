/* eslint-disable @next/next/no-img-element */
"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  CheckCircle2,
  ExternalLink,
  ImageOff,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Tag,
  Wallet,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatEther, parseEther, zeroAddress } from "viem";
import { useAccount, useSwitchChain, useWriteContract } from "wagmi";
import { ERC721_ABI, MARKETPLACE_ABI } from "@/config/abis";
import {
  CHAIN_META,
  MARKETPLACE_ADDRESSES,
  POIDH_COLLECTIONS,
  PoidhVersion,
  SupportedChainId,
} from "@/config/contracts";
import {
  ActiveListingItem,
  OwnedNftItem,
  fallbackIpfsUrl,
  fetchAllActiveListings,
  fetchOwnedPoidhNfts,
  fetchPendingWithdrawals,
  fetchTokenMetadata,
} from "@/lib/nft";
import { getPublicClient } from "@/lib/wagmi";

type TabMode = "marketplace" | "my-nfts";

function shortAddr(addr: string) {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export default function MarketplacePage() {
  const { address, chainId: connectedChainId, isConnected } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();

  const [tab, setTab] = useState<TabMode>("marketplace");
  const [listings, setListings] = useState<ActiveListingItem[]>([]);
  const [loadingListings, setLoadingListings] = useState(true);

  const [ownedNfts, setOwnedNfts] = useState<OwnedNftItem[]>([]);
  const [loadingOwned, setLoadingOwned] = useState(false);

  const [pendingEth, setPendingEth] = useState<Record<SupportedChainId, bigint>>({
    1: BigInt(0),
    42161: BigInt(0),
    8453: BigInt(0),
  });

  const [chainFilter, setChainFilter] = useState<SupportedChainId | "all">("all");
  const [versionFilter, setVersionFilter] = useState<PoidhVersion | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [statusMsg, setStatusMsg] = useState<{
    type: "info" | "success" | "error";
    text: string;
    txUrl?: string;
  } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // List modal state
  const [listTarget, setListTarget] = useState<OwnedNftItem | null>(null);
  const [listPrice, setListPrice] = useState("0.01");
  const [isApproved, setIsApproved] = useState(false);
  const [checkingApproval, setCheckingApproval] = useState(false);

  // Manual lookup by Token ID (for permissionless fallback across all 6 collections)
  const [manualColId, setManualColId] = useState(POIDH_COLLECTIONS[0].id);
  const [manualTokenId, setManualTokenId] = useState("");
  const [lookingUpManual, setLookingUpManual] = useState(false);

  const loadListings = useCallback(async () => {
    setLoadingListings(true);
    try {
      const data = await fetchAllActiveListings();
      setListings(data);
    } finally {
      setLoadingListings(false);
    }
  }, []);

  const loadUserData = useCallback(async () => {
    if (!address) {
      setOwnedNfts([]);
      setPendingEth({ 1: BigInt(0), 42161: BigInt(0), 8453: BigInt(0) });
      return;
    }
    setLoadingOwned(true);
    try {
      const [nfts, withdrawals] = await Promise.all([
        fetchOwnedPoidhNfts(address),
        fetchPendingWithdrawals(address),
      ]);
      setOwnedNfts(nfts);
      setPendingEth(withdrawals);
    } finally {
      setLoadingOwned(false);
    }
  }, [address]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  useEffect(() => {
    loadUserData();
  }, [loadUserData]);

  const ensureChain = async (targetChainId: SupportedChainId) => {
    if (connectedChainId !== targetChainId) {
      setStatusMsg({
        type: "info",
        text: `Switching wallet to ${CHAIN_META[targetChainId].name}...`,
      });
      await switchChainAsync({ chainId: targetChainId });
    }
  };

  const checkNftApproval = useCallback(
    async (item: OwnedNftItem) => {
      if (!address) return;
      const marketAddr = MARKETPLACE_ADDRESSES[item.chainId];
      if (!marketAddr || marketAddr === zeroAddress) {
        setIsApproved(false);
        return;
      }
      setCheckingApproval(true);
      try {
        const client = getPublicClient(item.chainId);
        const [approvedAddr, approvedAll] = await Promise.all([
          client.readContract({
            address: item.collection.address,
            abi: ERC721_ABI,
            functionName: "getApproved",
            args: [item.tokenId],
          }),
          client.readContract({
            address: item.collection.address,
            abi: ERC721_ABI,
            functionName: "isApprovedForAll",
            args: [address, marketAddr],
          }),
        ]);
        setIsApproved(
          approvedAll || approvedAddr.toLowerCase() === marketAddr.toLowerCase()
        );
      } catch {
        setIsApproved(false);
      } finally {
        setCheckingApproval(false);
      }
    },
    [address]
  );

  useEffect(() => {
    if (listTarget) checkNftApproval(listTarget);
  }, [listTarget, checkNftApproval]);

  const handleBuy = async (item: ActiveListingItem) => {
    if (!isConnected) {
      setStatusMsg({ type: "error", text: "Please connect your wallet first." });
      return;
    }
    const marketAddr = MARKETPLACE_ADDRESSES[item.chainId];
    if (!marketAddr || marketAddr === zeroAddress) {
      setStatusMsg({ type: "error", text: "Marketplace contract not configured for this network." });
      return;
    }

    const key = `buy-${item.chainId}-${item.nft}-${item.tokenId.toString()}`;
    setBusyKey(key);
    try {
      await ensureChain(item.chainId);
      setStatusMsg({ type: "info", text: "Confirm purchase transaction in your wallet..." });
      const hash = await writeContractAsync({
        chainId: item.chainId,
        address: marketAddr,
        abi: MARKETPLACE_ABI,
        functionName: "buy",
        args: [item.nft, item.tokenId],
        value: item.price,
      });
      setStatusMsg({
        type: "info",
        text: "Transaction submitted, waiting for confirmation...",
        txUrl: `${CHAIN_META[item.chainId].explorerUrl}/tx/${hash}`,
      });
      await getPublicClient(item.chainId).waitForTransactionReceipt({ hash });
      setStatusMsg({
        type: "success",
        text: `Purchased ${item.metadata?.name || `poidh #${item.tokenId}`}!`,
        txUrl: `${CHAIN_META[item.chainId].explorerUrl}/tx/${hash}`,
      });
      await Promise.all([loadListings(), loadUserData()]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message.split("\n")[0] : "Purchase failed";
      setStatusMsg({ type: "error", text: msg });
    } finally {
      setBusyKey(null);
    }
  };

  const handleCancel = async (item: ActiveListingItem) => {
    const marketAddr = MARKETPLACE_ADDRESSES[item.chainId];
    if (!marketAddr || marketAddr === zeroAddress) return;
    const key = `cancel-${item.chainId}-${item.nft}-${item.tokenId.toString()}`;
    setBusyKey(key);
    try {
      await ensureChain(item.chainId);
      setStatusMsg({ type: "info", text: "Confirm listing cancellation in your wallet..." });
      const hash = await writeContractAsync({
        chainId: item.chainId,
        address: marketAddr,
        abi: MARKETPLACE_ABI,
        functionName: "cancel",
        args: [item.nft, item.tokenId],
      });
      await getPublicClient(item.chainId).waitForTransactionReceipt({ hash });
      setStatusMsg({
        type: "success",
        text: `Cancelled listing and returned #${item.tokenId.toString()} to your wallet.`,
        txUrl: `${CHAIN_META[item.chainId].explorerUrl}/tx/${hash}`,
      });
      await Promise.all([loadListings(), loadUserData()]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message.split("\n")[0] : "Cancel failed";
      setStatusMsg({ type: "error", text: msg });
    } finally {
      setBusyKey(null);
    }
  };

  const handleApprove = async () => {
    if (!listTarget) return;
    const marketAddr = MARKETPLACE_ADDRESSES[listTarget.chainId];
    if (!marketAddr || marketAddr === zeroAddress) {
      setStatusMsg({ type: "error", text: "Marketplace not deployed on this network yet." });
      return;
    }
    setBusyKey("approve");
    try {
      await ensureChain(listTarget.chainId);
      setStatusMsg({ type: "info", text: "Approve marketplace to escrow this NFT..." });
      const hash = await writeContractAsync({
        chainId: listTarget.chainId,
        address: listTarget.collection.address,
        abi: ERC721_ABI,
        functionName: "approve",
        args: [marketAddr, listTarget.tokenId],
      });
      await getPublicClient(listTarget.chainId).waitForTransactionReceipt({ hash });
      setIsApproved(true);
      setStatusMsg({
        type: "success",
        text: "NFT approved! Now click List NFT to complete listing.",
        txUrl: `${CHAIN_META[listTarget.chainId].explorerUrl}/tx/${hash}`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message.split("\n")[0] : "Approval failed";
      setStatusMsg({ type: "error", text: msg });
    } finally {
      setBusyKey(null);
    }
  };

  const handleConfirmList = async () => {
    if (!listTarget) return;
    const marketAddr = MARKETPLACE_ADDRESSES[listTarget.chainId];
    if (!marketAddr || marketAddr === zeroAddress) {
      setStatusMsg({ type: "error", text: "Marketplace not deployed on this network yet." });
      return;
    }
    let priceWei: bigint;
    try {
      priceWei = parseEther(listPrice.trim());
      if (priceWei <= BigInt(0)) throw new Error("Price must be greater than 0");
    } catch {
      setStatusMsg({ type: "error", text: "Enter a valid ETH price greater than 0." });
      return;
    }

    setBusyKey("list");
    try {
      await ensureChain(listTarget.chainId);
      setStatusMsg({ type: "info", text: "Confirm listing transaction in your wallet..." });
      const hash = await writeContractAsync({
        chainId: listTarget.chainId,
        address: marketAddr,
        abi: MARKETPLACE_ABI,
        functionName: "list",
        args: [listTarget.collection.address, listTarget.tokenId, priceWei],
      });
      await getPublicClient(listTarget.chainId).waitForTransactionReceipt({ hash });
      setStatusMsg({
        type: "success",
        text: `Listed #${listTarget.tokenId.toString()} for ${listPrice} ETH!`,
        txUrl: `${CHAIN_META[listTarget.chainId].explorerUrl}/tx/${hash}`,
      });
      setListTarget(null);
      setTab("marketplace");
      await Promise.all([loadListings(), loadUserData()]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message.split("\n")[0] : "Listing failed";
      setStatusMsg({ type: "error", text: msg });
    } finally {
      setBusyKey(null);
    }
  };

  const handleWithdraw = async (chainId: SupportedChainId) => {
    const marketAddr = MARKETPLACE_ADDRESSES[chainId];
    if (!marketAddr || marketAddr === zeroAddress) return;
    setBusyKey(`withdraw-${chainId}`);
    try {
      await ensureChain(chainId);
      setStatusMsg({ type: "info", text: `Withdrawing ETH on ${CHAIN_META[chainId].name}...` });
      const hash = await writeContractAsync({
        chainId,
        address: marketAddr,
        abi: MARKETPLACE_ABI,
        functionName: "withdraw",
      });
      await getPublicClient(chainId).waitForTransactionReceipt({ hash });
      setStatusMsg({
        type: "success",
        text: `Claimed ETH proceeds on ${CHAIN_META[chainId].name}!`,
        txUrl: `${CHAIN_META[chainId].explorerUrl}/tx/${hash}`,
      });
      await loadUserData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message.split("\n")[0] : "Withdraw failed";
      setStatusMsg({ type: "error", text: msg });
    } finally {
      setBusyKey(null);
    }
  };

  const handleManualLookup = async () => {
    if (!address) {
      setStatusMsg({ type: "error", text: "Connect your wallet first to verify ownership." });
      return;
    }
    const col = POIDH_COLLECTIONS.find((c) => c.id === manualColId);
    if (!col) return;

    let tokenId: bigint;
    try {
      tokenId = BigInt(manualTokenId.trim());
    } catch {
      setStatusMsg({ type: "error", text: "Enter a valid numeric Token ID." });
      return;
    }

    setLookingUpManual(true);
    try {
      const client = getPublicClient(col.chainId);
      const owner = await client.readContract({
        address: col.address,
        abi: ERC721_ABI,
        functionName: "ownerOf",
        args: [tokenId],
      });
      if (owner.toLowerCase() !== address.toLowerCase()) {
        setStatusMsg({
          type: "error",
          text: `Token #${tokenId.toString()} on ${col.shortName} is owned by ${shortAddr(owner)}, not your wallet.`,
        });
        return;
      }
      const metadata = await fetchTokenMetadata(col.chainId, col.address, tokenId);
      const item: OwnedNftItem = { chainId: col.chainId, collection: col, tokenId, metadata };
      setOwnedNfts((prev) => {
        const exists = prev.some(
          (x) =>
            x.chainId === item.chainId &&
            x.collection.address.toLowerCase() === item.collection.address.toLowerCase() &&
            x.tokenId === item.tokenId
        );
        return exists ? prev : [item, ...prev];
      });
      setManualTokenId("");
      setListTarget(item);
    } catch {
      setStatusMsg({ type: "error", text: `Token #${tokenId.toString()} does not exist on ${col.shortName}.` });
    } finally {
      setLookingUpManual(false);
    }
  };

  const filteredListings = useMemo(() => {
    return listings.filter((item) => {
      if (chainFilter !== "all" && item.chainId !== chainFilter) return false;
      if (versionFilter !== "all" && item.collection?.version !== versionFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchId = item.tokenId.toString().includes(q);
        const matchName = item.metadata?.name.toLowerCase().includes(q);
        if (!matchId && !matchName) return false;
      }
      return true;
    });
  }, [listings, chainFilter, versionFilter, searchQuery]);

  const totalPendingChains = ([1, 42161, 8453] as SupportedChainId[]).filter(
    (cid) => pendingEth[cid] > BigInt(0)
  );

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090d16]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-400/15 border border-cyan-400/40 font-black text-cyan-300">
              P
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-white sm:text-lg">
                poidh NFT Marketplace
              </h1>
              <p className="text-xs text-slate-400">
                Immutable Escrow • 0% Marketplace Fee • ETH / ARB / BASE
              </p>
            </div>
          </div>
          <ConnectButton chainStatus="icon" showBalance={false} />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 space-y-6">
        {/* Status Toast */}
        {statusMsg && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
              statusMsg.type === "error"
                ? "border-rose-500/40 bg-rose-500/10 text-rose-200"
                : statusMsg.type === "success"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                : "border-cyan-500/40 bg-cyan-500/10 text-cyan-200"
            }`}
          >
            <div className="flex items-center gap-2">
              {statusMsg.type === "info" && <Loader2 className="h-4 w-4 animate-spin shrink-0" />}
              {statusMsg.type === "success" && <CheckCircle2 className="h-4 w-4 shrink-0" />}
              <span>{statusMsg.text}</span>
            </div>
            <div className="flex items-center gap-3">
              {statusMsg.txUrl && (
                <a
                  href={statusMsg.txUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 underline font-medium"
                >
                  View Tx <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <button
                onClick={() => setStatusMsg(null)}
                className="text-xs opacity-75 hover:opacity-100"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Pull Payment Claim Banner */}
        {isConnected && (
          <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Wallet className="h-5 w-5 text-emerald-400" />
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Claimable Sales & Royalty Proceeds (Pull Payments)
                  </h2>
                  <p className="text-xs text-slate-400">
                    ETH earned from completed sales accrues safely in the marketplace contracts.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {([1, 42161, 8453] as SupportedChainId[]).map((cid) => {
                  const amount = pendingEth[cid];
                  const hasEth = amount > BigInt(0);
                  return (
                    <button
                      key={cid}
                      disabled={!hasEth || busyKey === `withdraw-${cid}`}
                      onClick={() => handleWithdraw(cid)}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        hasEth
                          ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                          : "border-slate-700/60 bg-slate-800/40 text-slate-500 cursor-not-allowed"
                      }`}
                    >
                      <span>
                        {CHAIN_META[cid].short}: {Number(formatEther(amount)).toFixed(4)} ETH
                      </span>
                      {hasEth && (
                        <span className="rounded bg-emerald-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">
                          {busyKey === `withdraw-${cid}` ? "..." : "CLAIM"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            {totalPendingChains.length === 0 && (
              <p className="mt-2 text-xs text-slate-500">
                No pending ETH to withdraw right now.
              </p>
            )}
          </section>
        )}

        {/* Navigation Tabs & Refresh */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-900/80 p-1">
            <button
              onClick={() => setTab("marketplace")}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === "marketplace"
                  ? "bg-cyan-400 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Browse Marketplace ({listings.length})
            </button>
            <button
              onClick={() => setTab("my-nfts")}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                tab === "my-nfts"
                  ? "bg-cyan-400 text-slate-950"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              My poidh NFTs ({ownedNfts.length})
            </button>
          </div>

          <button
            onClick={() => {
              loadListings();
              loadUserData();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh On-Chain
          </button>
        </div>

        {/* TAB 1: MARKETPLACE */}
        {tab === "marketplace" && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/40 p-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by NFT name or token ID..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(["all", 1, 42161, 8453] as const).map((cf) => (
                  <button
                    key={String(cf)}
                    onClick={() => setChainFilter(cf)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border transition ${
                      chainFilter === cf
                        ? "border-cyan-400 bg-cyan-400/20 text-cyan-200"
                        : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                    }`}
                  >
                    {cf === "all" ? "All Chains" : CHAIN_META[cf].name}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(["all", "v1", "v2", "v3"] as const).map((vf) => (
                  <button
                    key={vf}
                    onClick={() => setVersionFilter(vf)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border transition ${
                      versionFilter === vf
                        ? "border-cyan-400 bg-cyan-400/20 text-cyan-200"
                        : "border-slate-700 bg-slate-950 text-slate-400 hover:text-white"
                    }`}
                  >
                    {vf === "all" ? "All Versions" : vf}
                  </button>
                ))}
              </div>
            </div>

            {/* Listings Grid */}
            {loadingListings ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-80 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/50"
                  />
                ))}
              </div>
            ) : filteredListings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center">
                <Tag className="mx-auto h-8 w-8 text-slate-500" />
                <h3 className="mt-3 text-base font-semibold text-white">No active listings found</h3>
                <p className="mt-1 text-sm text-slate-400">
                  Own a poidh NFT on Ethereum, Arbitrum, or Base? Switch to &quot;My poidh NFTs&quot; to list it!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredListings.map((item) => {
                  const isSeller =
                    address && item.seller.toLowerCase() === address.toLowerCase();
                  const meta = CHAIN_META[item.chainId];
                  const txBusy =
                    busyKey ===
                    `${isSeller ? "cancel" : "buy"}-${item.chainId}-${item.nft}-${item.tokenId.toString()}`;

                  return (
                    <div
                      key={`${item.chainId}-${item.nft}-${item.tokenId.toString()}`}
                      className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 transition hover:border-slate-700"
                    >
                      <div className="relative aspect-square bg-slate-950">
                        {item.metadata?.image ? (
                          <img
                            src={item.metadata.image}
                            alt={item.metadata.name}
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (!img.dataset.retried) {
                                img.dataset.retried = "1";
                                img.src = fallbackIpfsUrl(item.metadata?.image);
                              }
                            }}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-slate-600">
                            <ImageOff className="h-10 w-10" />
                          </div>
                        )}
                        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold backdrop-blur ${meta.badgeClass}`}
                          >
                            {meta.name}
                          </span>
                          <span className="rounded-md border border-slate-600/60 bg-slate-950/80 px-2 py-0.5 text-[11px] font-semibold text-cyan-300 backdrop-blur">
                            {item.collection?.version || "poidh"}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-semibold text-white line-clamp-1">
                              {item.metadata?.name || `poidh #${item.tokenId.toString()}`}
                            </h3>
                            <span className="shrink-0 text-xs text-slate-400">
                              #{item.tokenId.toString()}
                            </span>
                          </div>
                          {item.metadata?.description && (
                            <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                              {item.metadata.description}
                            </p>
                          )}
                          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                            <span>Seller: {shortAddr(item.seller)}</span>
                            <span>
                              {item.collection?.supportsRoyalty
                                ? `${item.collection.royaltyPercent}% royalty`
                                : "0% royalty"}
                            </span>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                          <div>
                            <div className="text-[11px] text-slate-400">Price</div>
                            <div className="text-base font-bold text-white">
                              {formatEther(item.price)} ETH
                            </div>
                          </div>
                          {isSeller ? (
                            <button
                              disabled={txBusy}
                              onClick={() => handleCancel(item)}
                              className="rounded-xl border border-amber-500/50 bg-amber-500/20 px-3.5 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/30 disabled:opacity-50"
                            >
                              {txBusy ? "Cancelling..." : "Cancel Listing"}
                            </button>
                          ) : (
                            <button
                              disabled={txBusy}
                              onClick={() => handleBuy(item)}
                              className="rounded-xl bg-cyan-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                            >
                              {txBusy ? "Buying..." : "Buy Now"}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MY POIDH NFTS */}
        {tab === "my-nfts" && (
          <div className="space-y-5">
            {/* Manual Lookup Fallback */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <h3 className="text-sm font-semibold text-white">
                List by Collection & Token ID (Direct On-Chain Lookup)
              </h3>
              <p className="mt-0.5 text-xs text-slate-400">
                Verify ownership of any poidh v1/v2/v3 NFT directly on-chain and list it for sale.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <select
                  value={manualColId}
                  onChange={(e) => setManualColId(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                >
                  {POIDH_COLLECTIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortName} ({shortAddr(c.address)})
                    </option>
                  ))}
                </select>
                <input
                  value={manualTokenId}
                  onChange={(e) => setManualTokenId(e.target.value)}
                  placeholder="Token ID (e.g. 1)"
                  className="w-40 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500"
                />
                <button
                  disabled={lookingUpManual}
                  onClick={handleManualLookup}
                  className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                >
                  {lookingUpManual ? "Checking..." : "Find & List"}
                </button>
              </div>
            </div>

            {!isConnected ? (
              <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center">
                <p className="text-sm text-slate-300">
                  Connect your wallet to view your poidh NFTs across Ethereum, Arbitrum, and Base.
                </p>
              </div>
            ) : loadingOwned ? (
              <div className="flex items-center justify-center py-12 text-slate-400">
                <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Scanning your poidh NFTs...
              </div>
            ) : ownedNfts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-700 p-10 text-center text-sm text-slate-400">
                No poidh NFTs detected automatically. Use the Direct On-Chain Lookup above if you know your Token ID.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {ownedNfts.map((item) => {
                  const meta = CHAIN_META[item.chainId];
                  return (
                    <div
                      key={`${item.chainId}-${item.collection.address}-${item.tokenId.toString()}`}
                      className="flex flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70"
                    >
                      <div className="relative aspect-square bg-slate-950">
                        {item.metadata?.image ? (
                          <img
                            src={item.metadata.image}
                            alt={item.metadata.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-slate-600">
                            <ImageOff className="h-10 w-10" />
                          </div>
                        )}
                        <div className="absolute left-2.5 top-2.5 flex gap-1.5">
                          <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}>
                            {meta.name}
                          </span>
                          <span className="rounded-md border border-slate-600/60 bg-slate-950/80 px-2 py-0.5 text-[11px] font-semibold text-cyan-300">
                            {item.collection.version}
                          </span>
                        </div>
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                        <div>
                          <h3 className="font-semibold text-white line-clamp-1">
                            {item.metadata?.name || `poidh #${item.tokenId.toString()}`}
                          </h3>
                          <p className="text-xs text-slate-400">
                            {item.collection.shortName} • #{item.tokenId.toString()}
                          </p>
                        </div>
                        <button
                          onClick={() => setListTarget(item)}
                          className="w-full rounded-xl bg-cyan-400 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300"
                        >
                          List for Sale
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* List Modal */}
      {listTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0f1523] p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-white">
                  List {listTarget.metadata?.name || `poidh #${listTarget.tokenId.toString()}`}
                </h3>
                <p className="text-xs text-slate-400">
                  {listTarget.collection.shortName} • Held in escrow by immutable marketplace
                </p>
              </div>
              <button
                onClick={() => setListTarget(null)}
                className="text-sm text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300">Sale Price (ETH)</label>
              <input
                type="number"
                step="0.0001"
                min="0"
                value={listPrice}
                onChange={(e) => setListPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
              <p className="text-[11px] text-slate-400">
                0% marketplace fee.{" "}
                {listTarget.collection.supportsRoyalty
                  ? `${listTarget.collection.royaltyPercent}% ERC-2981 royalty applies on sale.`
                  : "No ERC-2981 royalty on this v3 collection."}
              </p>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              {!isApproved && (
                <button
                  disabled={checkingApproval || busyKey === "approve"}
                  onClick={handleApprove}
                  className="w-full rounded-xl border border-cyan-400/50 bg-cyan-400/20 py-2.5 text-sm font-semibold text-cyan-200 hover:bg-cyan-400/30 disabled:opacity-50"
                >
                  {checkingApproval
                    ? "Checking Approval..."
                    : busyKey === "approve"
                    ? "Approving..."
                    : "Step 1: Approve Marketplace"}
                </button>
              )}
              <button
                disabled={!isApproved || busyKey === "list"}
                onClick={handleConfirmList}
                className="w-full rounded-xl bg-cyan-400 py-2.5 text-sm font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-40"
              >
                {busyKey === "list"
                  ? "Listing..."
                  : isApproved
                  ? "List NFT for Sale"
                  : "Step 2: List NFT (Approve First)"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer with Verified Contract Links */}
      <footer className="border-t border-slate-800/80 bg-slate-950/60 py-5 text-xs text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
            <span>MIT Open Source • Non-custodial Pull-Payment Escrow</span>
          </div>
          <div className="flex flex-wrap gap-3">
            {([1, 42161, 8453] as SupportedChainId[]).map((cid) => {
              const addr = MARKETPLACE_ADDRESSES[cid];
              const configured = addr && addr !== zeroAddress;
              return configured ? (
                <a
                  key={cid}
                  href={`${CHAIN_META[cid].explorerUrl}/address/${addr}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 hover:text-cyan-300"
                >
                  {CHAIN_META[cid].name} Contract <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span key={cid} className="text-slate-600">
                  {CHAIN_META[cid].name}: Pending Deploy
                </span>
              );
            })}
          </div>
        </div>
      </footer>
    </div>
  );
}
