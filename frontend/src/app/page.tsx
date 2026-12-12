/* eslint-disable @next/next/no-img-element */
"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  ArrowUpDown,
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  Filter,
  ImageOff,
  Layers,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Wallet,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatEther, parseEther, zeroAddress } from "viem";
import { useAccount, useSwitchChain, useWriteContract } from "wagmi";
import { PoidhLogo } from "@/components/PoidhLogo";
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
type SortMode = "latest" | "price-asc" | "price-desc";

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

  // Filters & OpenSea Toolbar
  const [showFilters, setShowFilters] = useState(true);
  const [chainFilter, setChainFilter] = useState<SupportedChainId | "all">("all");
  const [versionFilter, setVersionFilter] = useState<PoidhVersion | "all">("all");
  const [collectionFilter, setCollectionFilter] = useState<string>("all");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("latest");
  const [searchQuery, setSearchQuery] = useState("");

  const [statusMsg, setStatusMsg] = useState<{
    type: "info" | "success" | "error";
    text: string;
    txUrl?: string;
  } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Modals
  const [detailItem, setDetailItem] = useState<ActiveListingItem | null>(null);
  const [listTarget, setListTarget] = useState<OwnedNftItem | null>(null);
  const [listPrice, setListPrice] = useState("0.01");
  const [isApproved, setIsApproved] = useState(false);
  const [checkingApproval, setCheckingApproval] = useState(false);

  const [manualColId, setManualColId] = useState(POIDH_COLLECTIONS[0].id);
  const [manualTokenId, setManualTokenId] = useState("");
  const [lookingUpManual, setLookingUpManual] = useState(false);

  const loadListings = useCallback(async () => {
    setLoadingListings(true);
    try {
      setListings(await fetchAllActiveListings());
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
    if (!marketAddr || marketAddr === zeroAddress) return;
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
      setDetailItem(null);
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
      setDetailItem(null);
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
    if (!marketAddr || marketAddr === zeroAddress) return;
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
    if (!marketAddr || marketAddr === zeroAddress) return;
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
    let minWei: bigint | null = null;
    let maxWei: bigint | null = null;
    try {
      if (minPrice.trim()) minWei = parseEther(minPrice.trim());
    } catch {}
    try {
      if (maxPrice.trim()) maxWei = parseEther(maxPrice.trim());
    } catch {}

    const list = listings.filter((item) => {
      if (chainFilter !== "all" && item.chainId !== chainFilter) return false;
      if (versionFilter !== "all" && item.collection?.version !== versionFilter) return false;
      if (collectionFilter !== "all" && item.collection?.id !== collectionFilter) return false;
      if (minWei !== null && item.price < minWei) return false;
      if (maxWei !== null && item.price > maxWei) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchId = item.tokenId.toString().includes(q);
        const matchName = item.metadata?.name.toLowerCase().includes(q);
        if (!matchId && !matchName) return false;
      }
      return true;
    });

    if (sortMode === "price-asc") {
      return [...list].sort((a, b) => (a.price < b.price ? -1 : a.price > b.price ? 1 : 0));
    }
    if (sortMode === "price-desc") {
      return [...list].sort((a, b) => (a.price > b.price ? -1 : a.price < b.price ? 1 : 0));
    }
    return [...list].reverse();
  }, [listings, chainFilter, versionFilter, collectionFilter, minPrice, maxPrice, searchQuery, sortMode]);

  const floorPriceEth = useMemo(() => {
    if (filteredListings.length === 0) return null;
    let min = filteredListings[0].price;
    for (const item of filteredListings) {
      if (item.price < min) min = item.price;
    }
    return formatEther(min);
  }, [filteredListings]);

  const resetFilters = () => {
    setChainFilter("all");
    setVersionFilter("all");
    setCollectionFilter("all");
    setMinPrice("");
    setMaxPrice("");
    setSearchQuery("");
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#69a9eb] via-[#62a1e5] to-[#4f8fd6]">
      <header className="sticky top-0 z-30 border-b border-white/25 bg-[#5899de]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-6">
            <PoidhLogo />
            <nav className="hidden md:flex items-center gap-1 rounded-xl bg-white/15 p-1 border border-white/25">
              <button
                onClick={() => setTab("marketplace")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  tab === "marketplace" ? "bg-white text-[#ef3e36] shadow-sm" : "text-white hover:bg-white/10"
                }`}
              >
                Explore ({listings.length})
              </button>
              <button
                onClick={() => setTab("my-nfts")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  tab === "my-nfts" ? "bg-white text-[#ef3e36] shadow-sm" : "text-white hover:bg-white/10"
                }`}
              >
                My NFTs ({ownedNfts.length})
              </button>
            </nav>
          </div>

          <div className="order-3 w-full md:order-2 md:flex-1 md:max-w-md">
            <div className="relative">
              <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-white/75" />
              <input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (tab !== "marketplace") setTab("marketplace");
                }}
                placeholder="Search poidh NFTs by name or token ID..."
                className="w-full rounded-xl border border-white/30 bg-white/20 py-2 pl-10 pr-4 text-sm font-medium text-white placeholder-white/75 backdrop-blur-sm focus:border-white focus:bg-white focus:text-slate-900 focus:placeholder-slate-400 focus:outline-none transition"
              />
            </div>
          </div>

          <div className="order-2 md:order-3 flex items-center gap-2">
            <ConnectButton chainStatus="icon" showBalance={false} />
          </div>
        </div>

        <div className="flex md:hidden border-t border-white/20 px-4 py-2 gap-2">
          <button
            onClick={() => setTab("marketplace")}
            className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition ${
              tab === "marketplace" ? "bg-white text-[#ef3e36]" : "bg-white/15 text-white"
            }`}
          >
            Explore ({listings.length})
          </button>
          <button
            onClick={() => setTab("my-nfts")}
            className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition ${
              tab === "my-nfts" ? "bg-white text-[#ef3e36]" : "bg-white/15 text-white"
            }`}
          >
            My poidh NFTs ({ownedNfts.length})
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 space-y-5">
        {statusMsg && (
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm shadow-lg ${
              statusMsg.type === "error"
                ? "border-red-200 bg-red-50 text-red-900"
                : statusMsg.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-blue-200 bg-white text-slate-800"
            }`}
          >
            <div className="flex items-center gap-2 font-medium">
              {statusMsg.type === "info" && <Loader2 className="h-4 w-4 animate-spin text-[#ef3e36] shrink-0" />}
              {statusMsg.type === "success" && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
              <span>{statusMsg.text}</span>
            </div>
            <div className="flex items-center gap-3">
              {statusMsg.txUrl && (
                <a href={statusMsg.txUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#2563eb] underline">
                  View Tx <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <button onClick={() => setStatusMsg(null)} className="text-xs font-bold opacity-70 hover:opacity-100">
                Dismiss
              </button>
            </div>
          </div>
        )}

        <section className="rounded-2xl border border-white/60 bg-white/95 p-5 shadow-xl shadow-blue-950/10">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                  poidh Official Collections
                </h1>
                <BadgeCheck className="h-5 w-5 text-[#2563eb]" />
              </div>
              <p className="text-xs text-slate-500 sm:text-sm">
                Immutable on-chain escrow marketplace across Ethereum, Arbitrum, and Base. 0% marketplace fee.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Listed</div>
                <div className="text-base font-extrabold text-slate-900">{listings.length}</div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Floor</div>
                <div className="text-base font-extrabold text-slate-900">
                  {floorPriceEth ? `${floorPriceEth} ETH` : "—"}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Networks</div>
                <div className="text-base font-extrabold text-slate-900">3 Chains</div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Fee</div>
                <div className="text-base font-extrabold text-emerald-600">0%</div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3.5">
            <span className="mr-1 inline-flex items-center gap-1 text-xs font-bold text-slate-500">
              <Layers className="h-3.5 w-3.5" /> Collections:
            </span>
            <button
              onClick={() => { setCollectionFilter("all"); setTab("marketplace"); }}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                collectionFilter === "all" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              All (6)
            </button>
            {POIDH_COLLECTIONS.map((col) => (
              <button
                key={col.id}
                onClick={() => { setCollectionFilter(collectionFilter === col.id ? "all" : col.id); setTab("marketplace"); }}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  collectionFilter === col.id ? "bg-[#ef3e36] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {col.shortName}
              </button>
            ))}
          </div>
        </section>

        {isConnected && (
          <section className="rounded-2xl border border-white/60 bg-white/95 px-4 py-3 shadow-md shadow-blue-950/10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200">
                  <Wallet className="h-4 w-4" />
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-900">Claimable Proceeds (Pull Payments)</span>
                  <p className="text-[11px] text-slate-500">Withdraw ETH earned from completed sales or royalties.</p>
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
                      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        hasEth ? "border-emerald-500 bg-emerald-500 text-white hover:bg-emerald-600" : "border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed"
                      }`}
                    >
                      <span>{CHAIN_META[cid].short}: {Number(formatEther(amount)).toFixed(4)} ETH</span>
                      {hasEth && (
                        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                          {busyKey === `withdraw-${cid}` ? "..." : "CLAIM"}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {tab === "marketplace" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/60 bg-white/95 px-4 py-2.5 shadow-md shadow-blue-950/10">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowFilters((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    showFilters ? "border-[#ef3e36] bg-[#ef3e36]/10 text-[#ef3e36]" : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" /> Filters
                </button>
                <span className="text-xs font-bold text-slate-500">
                  {filteredListings.length} {filteredListings.length === 1 ? "item" : "items"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                  <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    className="bg-transparent text-xs font-bold text-slate-700 focus:outline-none"
                  >
                    <option value="latest">Recently Listed</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                  </select>
                </div>
                <button
                  onClick={() => { loadListings(); loadUserData(); }}
                  title="Refresh On-Chain"
                  className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
              {showFilters && (
                <aside className="w-full shrink-0 rounded-2xl border border-white/60 bg-white/95 p-4 shadow-lg shadow-blue-950/10 lg:w-64 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-800">
                      <Filter className="h-3.5 w-3.5 text-[#ef3e36]" /> Filter Options
                    </span>
                    <button onClick={resetFilters} className="text-[11px] font-bold text-[#2563eb] hover:underline">
                      Reset
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-slate-700">Network</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["all", 1, 42161, 8453] as const).map((cf) => (
                        <button
                          key={String(cf)}
                          onClick={() => setChainFilter(cf)}
                          className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold border transition ${
                            chainFilter === cf ? "border-[#ef3e36] bg-[#ef3e36] text-white" : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {cf === "all" ? "All" : CHAIN_META[cf].name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-slate-700">poidh Version</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["all", "v1", "v2", "v3"] as const).map((vf) => (
                        <button
                          key={vf}
                          onClick={() => setVersionFilter(vf)}
                          className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold border transition ${
                            versionFilter === vf ? "border-[#2563eb] bg-[#2563eb] text-white" : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          {vf === "all" ? "All" : vf}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-slate-700">Price Range (ETH)</div>
                    <div className="flex items-center gap-2">
                      <input type="number" step="0.001" min="0" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} placeholder="Min" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#62a1e5] focus:bg-white focus:outline-none" />
                      <span className="text-xs text-slate-400">to</span>
                      <input type="number" step="0.001" min="0" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="Max" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-[#62a1e5] focus:bg-white focus:outline-none" />
                    </div>
                  </div>
                </aside>
              )}

              <div className="flex-1">
                {loadingListings ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                    {[1, 2, 3, 4].map((n) => (
                      <div key={n} className="h-80 animate-pulse rounded-2xl border border-white/50 bg-white/40" />
                    ))}
                  </div>
                ) : filteredListings.length === 0 ? (
                  <div className="rounded-2xl border border-white/60 bg-white/95 p-12 text-center shadow-lg shadow-blue-950/10">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#62a1e5]/15 text-[#2563eb]">
                      <Tag className="h-6 w-6" />
                    </div>
                    <h3 className="mt-3 text-base font-extrabold text-slate-900">No active listings found</h3>
                    <p className="mt-1 text-sm text-slate-500">
                      Own a poidh NFT on Ethereum, Arbitrum, or Base? Switch to &quot;My NFTs&quot; to list it in escrow.
                    </p>
                    <button onClick={() => setTab("my-nfts")} className="mt-4 rounded-xl bg-[#ef3e36] px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#dc2626]">
                      List My poidh NFT
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                    {filteredListings.map((item) => {
                      const isSeller = address && item.seller.toLowerCase() === address.toLowerCase();
                      const meta = CHAIN_META[item.chainId];
                      const txBusy = busyKey === `${isSeller ? "cancel" : "buy"}-${item.chainId}-${item.nft}-${item.tokenId.toString()}`;
                      return (
                        <div key={`${item.chainId}-${item.nft}-${item.tokenId.toString()}`} className="group flex flex-col overflow-hidden rounded-2xl border border-white/80 bg-white shadow-md shadow-blue-950/10 transition duration-200 hover:-translate-y-1 hover:shadow-xl">
                          <button type="button" onClick={() => setDetailItem(item)} className="relative aspect-square w-full overflow-hidden bg-slate-100 text-left">
                            {item.metadata?.image ? (
                              <img
                                src={item.metadata.image}
                                alt={item.metadata.name}
                                onError={(e) => {
                                  const img = e.currentTarget;
                                  if (!img.dataset.retried) { img.dataset.retried = "1"; img.src = fallbackIpfsUrl(item.metadata?.image); }
                                }}
                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            ) : (
                              <div className="flex h-full items-center justify-center text-slate-300"><ImageOff className="h-10 w-10" /></div>
                            )}
                            <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
                              <span className="rounded-lg bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur">{meta.name}</span>
                              <span className="rounded-lg bg-[#ef3e36] px-2 py-0.5 text-[10px] font-bold text-white shadow-sm">{item.collection?.version || "poidh"}</span>
                            </div>
                          </button>

                          <div className="flex flex-1 flex-col justify-between p-3.5 space-y-3">
                            <div onClick={() => setDetailItem(item)} className="cursor-pointer space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
                                <span>{item.collection?.shortName || meta.name}</span>
                                <span>#{item.tokenId.toString()}</span>
                              </div>
                              <h3 className="font-extrabold text-slate-900 line-clamp-1 group-hover:text-[#ef3e36] transition">
                                {item.metadata?.name || `poidh #${item.tokenId.toString()}`}
                              </h3>
                            </div>
                            <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                              <div>
                                <div className="text-[10px] font-bold uppercase text-slate-400">Price</div>
                                <div className="text-sm font-extrabold text-slate-900">{formatEther(item.price)} ETH</div>
                              </div>
                              {isSeller ? (
                                <button disabled={txBusy} onClick={() => handleCancel(item)} className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50">
                                  {txBusy ? "..." : "Cancel"}
                                </button>
                              ) : (
                                <button disabled={txBusy} onClick={() => handleBuy(item)} className="rounded-xl bg-[#ef3e36] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-[#dc2626] disabled:opacity-50">
                                  {txBusy ? "..." : "Buy Now"}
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
            </div>
          </div>
        )}

        {tab === "my-nfts" && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-white/60 bg-white/95 p-4 shadow-lg shadow-blue-950/10">
              <h3 className="text-sm font-extrabold text-slate-900">List by Collection & Token ID (Direct On-Chain Lookup)</h3>
              <p className="mt-0.5 text-xs text-slate-500">Verify ownership of any poidh v1/v2/v3 NFT directly on-chain and list it for sale.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <select value={manualColId} onChange={(e) => setManualColId(e.target.value)} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800">
                  {POIDH_COLLECTIONS.map((c) => (
                    <option key={c.id} value={c.id}>{c.shortName} ({shortAddr(c.address)})</option>
                  ))}
                </select>
                <input value={manualTokenId} onChange={(e) => setManualTokenId(e.target.value)} placeholder="Token ID (e.g. 1)" className="w-40 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder-slate-400" />
                <button disabled={lookingUpManual} onClick={handleManualLookup} className="rounded-xl bg-[#ef3e36] px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#dc2626] disabled:opacity-50">
                  {lookingUpManual ? "Checking..." : "Find & List"}
                </button>
              </div>
            </div>

            {!isConnected ? (
              <div className="rounded-2xl border border-white/60 bg-white/95 p-10 text-center text-sm font-semibold text-slate-600 shadow-md">
                Connect your wallet to view your poidh NFTs across Ethereum, Arbitrum, and Base.
              </div>
            ) : loadingOwned ? (
              <div className="flex items-center justify-center rounded-2xl bg-white/90 py-12 text-slate-700 font-semibold">
                <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#ef3e36]" /> Scanning your poidh NFTs...
              </div>
            ) : ownedNfts.length === 0 ? (
              <div className="rounded-2xl border border-white/60 bg-white/95 p-10 text-center text-sm text-slate-500 shadow-md">
                No poidh NFTs detected automatically. Use the Direct On-Chain Lookup above if you know your Token ID.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {ownedNfts.map((item) => {
                  const meta = CHAIN_META[item.chainId];
                  return (
                    <div key={`${item.chainId}-${item.collection.address}-${item.tokenId.toString()}`} className="group flex flex-col overflow-hidden rounded-2xl border border-white/80 bg-white shadow-md shadow-blue-950/10 hover:-translate-y-1 hover:shadow-xl transition">
                      <div className="relative aspect-square bg-slate-100 overflow-hidden">
                        {item.metadata?.image ? (
                          <img src={item.metadata.image} alt={item.metadata.name} className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300" />
                        ) : (
                          <div className="flex h-full items-center justify-center text-slate-300"><ImageOff className="h-10 w-10" /></div>
                        )}
                        <div className="absolute left-2.5 top-2.5 flex gap-1.5">
                          <span className="rounded-lg bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white">{meta.name}</span>
                          <span className="rounded-lg bg-[#ef3e36] px-2 py-0.5 text-[10px] font-bold text-white">{item.collection.version}</span>
                        </div>
                      </div>
                      <div className="p-3.5 flex-1 flex flex-col justify-between space-y-3">
                        <div>
                          <div className="text-[11px] font-semibold text-slate-400">{item.collection.shortName} • #{item.tokenId.toString()}</div>
                          <h3 className="font-extrabold text-slate-900 line-clamp-1">{item.metadata?.name || `poidh #${item.tokenId.toString()}`}</h3>
                        </div>
                        <button onClick={() => setListTarget(item)} className="w-full rounded-xl bg-[#ef3e36] py-2 text-xs font-bold text-white shadow-sm hover:bg-[#dc2626]">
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

      {detailItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-sm">
          <div className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <button onClick={() => setDetailItem(null)} className="absolute right-4 top-4 z-10 rounded-full bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900">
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
                    <button onClick={() => handleCancel(detailItem)} className="w-full rounded-xl border border-amber-300 bg-amber-100 py-2.5 text-sm font-bold text-amber-900 hover:bg-amber-200">
                      Cancel Listing & Recover NFT
                    </button>
                  ) : (
                    <button onClick={() => handleBuy(detailItem)} className="w-full rounded-xl bg-[#ef3e36] py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#dc2626]">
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
              <button onClick={() => setListTarget(null)} className="text-sm font-bold text-slate-400 hover:text-slate-700">✕</button>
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
                <button disabled={checkingApproval || busyKey === "approve"} onClick={handleApprove} className="w-full rounded-xl border border-[#62a1e5] bg-[#62a1e5]/15 py-2.5 text-sm font-bold text-[#1d4ed8] hover:bg-[#62a1e5]/25 disabled:opacity-50">
                  {checkingApproval ? "Checking Approval..." : busyKey === "approve" ? "Approving..." : "Step 1: Approve Marketplace"}
                </button>
              )}
              <button disabled={!isApproved || busyKey === "list"} onClick={handleConfirmList} className="w-full rounded-xl bg-[#ef3e36] py-2.5 text-sm font-bold text-white hover:bg-[#dc2626] disabled:opacity-40">
                {busyKey === "list" ? "Listing..." : isApproved ? "List NFT for Sale" : "Step 2: List NFT (Approve First)"}
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="border-t border-white/25 bg-[#4a88cc]/75 py-5 text-xs text-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-4 w-4 text-white" />
            <span>MIT Open Source • Non-custodial Pull-Payment Escrow</span>
          </div>
          <div className="flex flex-wrap gap-3 font-bold">
            {([1, 42161, 8453] as SupportedChainId[]).map((cid) => {
              const addr = MARKETPLACE_ADDRESSES[cid];
              const configured = addr && addr !== zeroAddress;
              return configured ? (
                <a key={cid} href={`${CHAIN_META[cid].explorerUrl}/address/${addr}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
                  {CHAIN_META[cid].name} Contract <ExternalLink className="h-3 w-3" />
                </a>
              ) : (
                <span key={cid} className="text-white/60">{CHAIN_META[cid].name}: Pending Deploy</span>
              );
            })}
          </div>
        </div>
      </footer>
    </div>
  );
}
