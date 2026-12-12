/* eslint-disable @next/next/no-img-element */
"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import {
  ArrowUpDown,
  CheckCircle2,
  ExternalLink,
  Filter,
  ImageOff,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Wallet,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatEther, parseEther, zeroAddress } from "viem";
import { useAccount, useSwitchChain, useWriteContract } from "wagmi";
import { MarketplaceHero } from "@/components/MarketplaceHero";
import { NftModals } from "@/components/NftModals";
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
  const account = useAccount();
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  const address = mounted ? account.address : undefined;
  const connectedChainId = mounted ? account.chainId : undefined;
  const isConnected = mounted ? account.isConnected : false;
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();

  const [tab, setTab] = useState<TabMode>("marketplace");
  const [listings, setListings] = useState<ActiveListingItem[]>([]);
  const [loadingListings, setLoadingListings] = useState(true);
  const [ownedNfts, setOwnedNfts] = useState<OwnedNftItem[]>([]);
  const [loadingOwned, setLoadingOwned] = useState(false);
  const [pendingEth, setPendingEth] = useState<Record<SupportedChainId, bigint>>({ 1: BigInt(0), 42161: BigInt(0), 8453: BigInt(0) });

  const [showFilters, setShowFilters] = useState(false);
  const [chainFilter, setChainFilter] = useState<SupportedChainId | "all">("all");
  const [versionFilter, setVersionFilter] = useState<PoidhVersion | "all">("all");
  const [collectionFilter, setCollectionFilter] = useState<string>("all");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("latest");
  const [searchQuery, setSearchQuery] = useState("");

  const [statusMsg, setStatusMsg] = useState<{ type: "info" | "success" | "error"; text: string; txUrl?: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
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
    try { setListings(await fetchAllActiveListings()); } finally { setLoadingListings(false); }
  }, []);

  const loadUserData = useCallback(async () => {
    if (!address) {
      setOwnedNfts([]);
      setPendingEth({ 1: BigInt(0), 42161: BigInt(0), 8453: BigInt(0) });
      return;
    }
    setLoadingOwned(true);
    try {
      const [nfts, withdrawals] = await Promise.all([fetchOwnedPoidhNfts(address), fetchPendingWithdrawals(address)]);
      setOwnedNfts(nfts);
      setPendingEth(withdrawals);
    } finally { setLoadingOwned(false); }
  }, [address]);

  useEffect(() => { loadListings(); }, [loadListings]);
  useEffect(() => { loadUserData(); }, [loadUserData]);

  const ensureChain = async (targetChainId: SupportedChainId) => {
    if (connectedChainId !== targetChainId) {
      setStatusMsg({ type: "info", text: `Switching wallet to ${CHAIN_META[targetChainId].name}...` });
      await switchChainAsync({ chainId: targetChainId });
    }
  };

  useEffect(() => {
    if (!listTarget || !address) return;
    const marketAddr = MARKETPLACE_ADDRESSES[listTarget.chainId];
    if (!marketAddr || marketAddr === zeroAddress) { setIsApproved(false); return; }
    setCheckingApproval(true);
    const client = getPublicClient(listTarget.chainId);
    Promise.all([
      client.readContract({ address: listTarget.collection.address, abi: ERC721_ABI, functionName: "getApproved", args: [listTarget.tokenId] }),
      client.readContract({ address: listTarget.collection.address, abi: ERC721_ABI, functionName: "isApprovedForAll", args: [address, marketAddr] }),
    ])
      .then(([approvedAddr, approvedAll]) => setIsApproved(approvedAll || approvedAddr.toLowerCase() === marketAddr.toLowerCase()))
      .catch(() => setIsApproved(false))
      .finally(() => setCheckingApproval(false));
  }, [listTarget, address]);

  const handleBuy = async (item: ActiveListingItem) => {
    if (!isConnected) { setStatusMsg({ type: "error", text: "Please connect your wallet first." }); return; }
    const marketAddr = MARKETPLACE_ADDRESSES[item.chainId];
    if (!marketAddr || marketAddr === zeroAddress) return;
    setBusyKey(`buy-${item.chainId}-${item.nft}-${item.tokenId.toString()}`);
    try {
      await ensureChain(item.chainId);
      setStatusMsg({ type: "info", text: "Confirm purchase transaction in your wallet..." });
      const hash = await writeContractAsync({ chainId: item.chainId, address: marketAddr, abi: MARKETPLACE_ABI, functionName: "buy", args: [item.nft, item.tokenId], value: item.price });
      await getPublicClient(item.chainId).waitForTransactionReceipt({ hash });
      setStatusMsg({ type: "success", text: `Purchased ${item.metadata?.name || `poidh #${item.tokenId}`}!`, txUrl: `${CHAIN_META[item.chainId].explorerUrl}/tx/${hash}` });
      setDetailItem(null);
      await Promise.all([loadListings(), loadUserData()]);
    } catch (err: unknown) {
      setStatusMsg({ type: "error", text: err instanceof Error ? err.message.split("\n")[0] : "Purchase failed" });
    } finally { setBusyKey(null); }
  };

  const handleCancel = async (item: ActiveListingItem) => {
    const marketAddr = MARKETPLACE_ADDRESSES[item.chainId];
    if (!marketAddr || marketAddr === zeroAddress) return;
    setBusyKey(`cancel-${item.chainId}-${item.nft}-${item.tokenId.toString()}`);
    try {
      await ensureChain(item.chainId);
      setStatusMsg({ type: "info", text: "Confirm listing cancellation in your wallet..." });
      const hash = await writeContractAsync({ chainId: item.chainId, address: marketAddr, abi: MARKETPLACE_ABI, functionName: "cancel", args: [item.nft, item.tokenId] });
      await getPublicClient(item.chainId).waitForTransactionReceipt({ hash });
      setStatusMsg({ type: "success", text: `Cancelled listing #${item.tokenId.toString()}.`, txUrl: `${CHAIN_META[item.chainId].explorerUrl}/tx/${hash}` });
      setDetailItem(null);
      await Promise.all([loadListings(), loadUserData()]);
    } catch (err: unknown) {
      setStatusMsg({ type: "error", text: err instanceof Error ? err.message.split("\n")[0] : "Cancel failed" });
    } finally { setBusyKey(null); }
  };

  const handleApprove = async () => {
    if (!listTarget) return;
    const marketAddr = MARKETPLACE_ADDRESSES[listTarget.chainId];
    if (!marketAddr || marketAddr === zeroAddress) return;
    setBusyKey("approve");
    try {
      await ensureChain(listTarget.chainId);
      setStatusMsg({ type: "info", text: "Open your wallet app and confirm Approve..." });
      const hash = await writeContractAsync({ chainId: listTarget.chainId, address: listTarget.collection.address, abi: ERC721_ABI, functionName: "approve", args: [marketAddr, listTarget.tokenId] });
      setStatusMsg({ type: "info", text: "Approve sent! Waiting for confirmation...", txUrl: `${CHAIN_META[listTarget.chainId].explorerUrl}/tx/${hash}` });
      await getPublicClient(listTarget.chainId).waitForTransactionReceipt({ hash, timeout: 30000 }).catch(() => null);
      setIsApproved(true);
      setStatusMsg({ type: "success", text: "Approved! Now click List NFT for Sale.", txUrl: `${CHAIN_META[listTarget.chainId].explorerUrl}/tx/${hash}` });
    } catch (err: unknown) {
      setStatusMsg({ type: "error", text: err instanceof Error ? err.message.split("\n")[0] : "Approval failed" });
    } finally { setBusyKey(null); }
  };

  const handleConfirmList = async () => {
    if (!listTarget) return;
    const marketAddr = MARKETPLACE_ADDRESSES[listTarget.chainId];
    if (!marketAddr || marketAddr === zeroAddress) return;
    let priceWei: bigint;
    try {
      priceWei = parseEther(listPrice.trim());
      if (priceWei <= BigInt(0)) throw new Error();
    } catch { setStatusMsg({ type: "error", text: "Enter a valid ETH price > 0." }); return; }
    setBusyKey("list");
    try {
      await ensureChain(listTarget.chainId);
      setStatusMsg({ type: "info", text: "Open your wallet app and confirm the List transaction..." });
      const hash = await writeContractAsync({ chainId: listTarget.chainId, address: marketAddr, abi: MARKETPLACE_ABI, functionName: "list", args: [listTarget.collection.address, listTarget.tokenId, priceWei] });
      setStatusMsg({ type: "info", text: "Transaction sent! Waiting for block confirmation...", txUrl: `${CHAIN_META[listTarget.chainId].explorerUrl}/tx/${hash}` });
      await getPublicClient(listTarget.chainId).waitForTransactionReceipt({ hash, timeout: 30000 }).catch(() => null);
      setStatusMsg({ type: "success", text: `Listed #${listTarget.tokenId.toString()} for ${listPrice} ETH!`, txUrl: `${CHAIN_META[listTarget.chainId].explorerUrl}/tx/${hash}` });
      setListTarget(null);
      setTab("marketplace");
      await Promise.all([loadListings(), loadUserData()]);
    } catch (err: unknown) {
      setStatusMsg({ type: "error", text: err instanceof Error ? err.message.split("\n")[0] : "Listing failed" });
    } finally { setBusyKey(null); }
  };

  const handleWithdraw = async (chainId: SupportedChainId) => {
    const marketAddr = MARKETPLACE_ADDRESSES[chainId];
    if (!marketAddr || marketAddr === zeroAddress) return;
    setBusyKey(`withdraw-${chainId}`);
    try {
      await ensureChain(chainId);
      const hash = await writeContractAsync({ chainId, address: marketAddr, abi: MARKETPLACE_ABI, functionName: "withdraw" });
      await getPublicClient(chainId).waitForTransactionReceipt({ hash });
      setStatusMsg({ type: "success", text: `Claimed ETH on ${CHAIN_META[chainId].name}!`, txUrl: `${CHAIN_META[chainId].explorerUrl}/tx/${hash}` });
      await loadUserData();
    } catch (err: unknown) {
      setStatusMsg({ type: "error", text: err instanceof Error ? err.message.split("\n")[0] : "Withdraw failed" });
    } finally { setBusyKey(null); }
  };

  const handleManualLookup = async () => {
    if (!address) { setStatusMsg({ type: "error", text: "Connect your wallet first." }); return; }
    const col = POIDH_COLLECTIONS.find((c) => c.id === manualColId);
    if (!col) return;
    let tokenId: bigint;
    try { tokenId = BigInt(manualTokenId.trim()); } catch { setStatusMsg({ type: "error", text: "Invalid numeric Token ID." }); return; }
    setLookingUpManual(true);
    try {
      const owner = await getPublicClient(col.chainId).readContract({ address: col.address, abi: ERC721_ABI, functionName: "ownerOf", args: [tokenId] });
      if (owner.toLowerCase() !== address.toLowerCase()) { setStatusMsg({ type: "error", text: `Owned by ${shortAddr(owner)}, not your wallet.` }); return; }
      const metadata = await fetchTokenMetadata(col.chainId, col.address, tokenId);
      const item: OwnedNftItem = { chainId: col.chainId, collection: col, tokenId, metadata };
      setOwnedNfts((prev) => (prev.some((x) => x.chainId === item.chainId && x.collection.address === item.collection.address && x.tokenId === item.tokenId) ? prev : [item, ...prev]));
      setManualTokenId("");
      setListTarget(item);
    } catch { setStatusMsg({ type: "error", text: `Token #${tokenId.toString()} not found on ${col.shortName}.` }); }
    finally { setLookingUpManual(false); }
  };

  const filteredListings = useMemo(() => {
    let minWei: bigint | null = null;
    let maxWei: bigint | null = null;
    try { if (minPrice.trim()) minWei = parseEther(minPrice.trim()); } catch {}
    try { if (maxPrice.trim()) maxWei = parseEther(maxPrice.trim()); } catch {}
    const list = listings.filter((item) => {
      if (chainFilter !== "all" && item.chainId !== chainFilter) return false;
      if (versionFilter !== "all" && item.collection?.version !== versionFilter) return false;
      if (collectionFilter !== "all" && item.collection?.id !== collectionFilter) return false;
      if (minWei !== null && item.price < minWei) return false;
      if (maxWei !== null && item.price > maxWei) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!item.tokenId.toString().includes(q) && !item.metadata?.name.toLowerCase().includes(q)) return false;
      }
      return true;
    });
    if (sortMode === "price-asc") return [...list].sort((a, b) => (a.price < b.price ? -1 : a.price > b.price ? 1 : 0));
    if (sortMode === "price-desc") return [...list].sort((a, b) => (a.price > b.price ? -1 : a.price < b.price ? 1 : 0));
    return [...list].reverse();
  }, [listings, chainFilter, versionFilter, collectionFilter, minPrice, maxPrice, searchQuery, sortMode]);

  return (
    <div className="min-h-screen flex flex-col bg-[#eef5fc]">
      {/* Modern 2-Tier Header */}
      <header className="sticky top-0 z-30 bg-[#3a7bc8] text-white shadow-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <PoidhLogo />
          <div className="order-3 w-full md:order-2 md:flex-1 md:max-w-lg">
            <div className="relative">
              <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); if (tab !== "marketplace") setTab("marketplace"); }}
                placeholder="Search poidh NFTs by name or token ID..."
                className="w-full rounded-full border border-white/30 bg-white py-2 pl-10 pr-4 text-sm font-medium text-slate-900 placeholder-slate-400 shadow-inner focus:outline-none"
              />
            </div>
          </div>
          <div className="order-2 md:order-3">
            {mounted && <ConnectButton chainStatus="icon" showBalance={false} />}
          </div>
        </div>
        <div className="border-t border-white/15 bg-[#2d69b2]">
          <div className="mx-auto flex max-w-7xl items-center gap-2 overflow-x-auto px-4 py-2 text-xs font-bold">
            <button onClick={() => setTab("marketplace")} className={`shrink-0 rounded-full px-4 py-1.5 transition ${tab === "marketplace" ? "bg-[#ef3e36] text-white shadow" : "text-white/90 hover:bg-white/15"}`}>
              Explore Marketplace ({listings.length})
            </button>
            <button onClick={() => setTab("my-nfts")} className={`shrink-0 rounded-full px-4 py-1.5 transition ${tab === "my-nfts" ? "bg-[#ef3e36] text-white shadow" : "text-white/90 hover:bg-white/15"}`}>
              My poidh NFTs ({ownedNfts.length})
            </button>
            <a href="https://github.com/andryaoe/Poidh_marketplace_nft" target="_blank" rel="noreferrer" className="shrink-0 rounded-full px-3 py-1.5 text-white/80 hover:bg-white/10">
              GitHub (MIT)
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 space-y-8">
        {statusMsg && (
          <div className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-sm shadow-md ${statusMsg.type === "error" ? "border-red-200 bg-red-50 text-red-900" : statusMsg.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-blue-200 bg-white text-slate-800"}`}>
            <div className="flex items-center gap-2 font-medium">
              {statusMsg.type === "info" && <Loader2 className="h-4 w-4 animate-spin text-[#ef3e36] shrink-0" />}
              {statusMsg.type === "success" && <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />}
              <span>{statusMsg.text}</span>
            </div>
            <div className="flex items-center gap-3">
              {statusMsg.txUrl && <a href={statusMsg.txUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#2563eb] underline">View Tx <ExternalLink className="h-3.5 w-3.5" /></a>}
              <button onClick={() => setStatusMsg(null)} className="text-xs font-bold opacity-70 hover:opacity-100">Dismiss</button>
            </div>
          </div>
        )}

        <MarketplaceHero
          listings={listings}
          collectionFilter={collectionFilter}
          onSelectCollection={(id) => { setCollectionFilter(id); setTab("marketplace"); }}
          onSelectChain={(cid) => { setChainFilter(cid); setTab("marketplace"); }}
          onExploreClick={() => { setTab("marketplace"); document.getElementById("explore-grid")?.scrollIntoView({ behavior: "smooth" }); }}
          onListClick={() => setTab("my-nfts")}
          onOpenDetail={(item) => setDetailItem(item)}
        />

        {isConnected && (
          <section className="rounded-2xl bg-gradient-to-r from-[#2459a0] to-[#4b8fe2] p-5 text-white shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/20 backdrop-blur"><Wallet className="h-5 w-5" /></div>
                <div>
                  <h3 className="text-sm font-extrabold">Claimable Sales & Royalty Proceeds (Pull Payments)</h3>
                  <p className="text-xs text-white/80">Accrued ETH safely held in the marketplace contracts for your wallet.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {([1, 42161, 8453] as SupportedChainId[]).map((cid) => {
                  const amount = pendingEth[cid];
                  const hasEth = amount > BigInt(0);
                  return (
                    <button key={cid} disabled={!hasEth || busyKey === `withdraw-${cid}`} onClick={() => handleWithdraw(cid)} className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition ${hasEth ? "bg-emerald-400 text-slate-950 hover:bg-emerald-300 shadow" : "bg-white/15 text-white/60 cursor-not-allowed"}`}>
                      <span>{CHAIN_META[cid].short}: {Number(formatEther(amount)).toFixed(4)} ETH</span>
                      {hasEth && <span className="rounded bg-slate-950 px-1.5 py-0.5 text-[10px] text-white">{busyKey === `withdraw-${cid}` ? "..." : "CLAIM"}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {tab === "marketplace" ? (
          <section id="explore-grid" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold text-slate-900">Active Marketplace Listings</h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">{filteredListings.length}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => setShowFilters((v) => !v)} className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${showFilters ? "border-[#ef3e36] bg-[#ef3e36]/10 text-[#ef3e36]" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
                  <SlidersHorizontal className="h-3.5 w-3.5" /> Filters
                </button>
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                  <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                  <select value={sortMode} onChange={(e) => setSortMode(e.target.value as SortMode)} className="bg-transparent text-xs font-bold text-slate-700 focus:outline-none">
                    <option value="latest">Recently Listed</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                  </select>
                </div>
                <button onClick={() => { loadListings(); loadUserData(); }} className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100" title="Refresh On-Chain">
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
              {showFilters && (
                <aside className="w-full shrink-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:w-64 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase text-slate-800"><Filter className="h-3.5 w-3.5 text-[#ef3e36]" /> Filters</span>
                    <button onClick={() => { setChainFilter("all"); setVersionFilter("all"); setCollectionFilter("all"); setMinPrice(""); setMaxPrice(""); setSearchQuery(""); }} className="text-[11px] font-bold text-[#2563eb] hover:underline">Reset</button>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-slate-700">Network</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["all", 1, 42161, 8453] as const).map((cf) => (
                        <button key={String(cf)} onClick={() => setChainFilter(cf)} className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold border ${chainFilter === cf ? "border-[#ef3e36] bg-[#ef3e36] text-white" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
                          {cf === "all" ? "All" : CHAIN_META[cf].name}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-slate-700">poidh Version</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["all", "v1", "v2", "v3"] as const).map((vf) => (
                        <button key={vf} onClick={() => setVersionFilter(vf)} className={`rounded-xl px-2.5 py-1.5 text-xs font-semibold border ${versionFilter === vf ? "border-[#2563eb] bg-[#2563eb] text-white" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
                          {vf === "all" ? "All" : vf}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-slate-700">Price (ETH)</div>
                    <div className="flex items-center gap-2">
                      <input type="number" step="0.001" min="0" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} placeholder="Min" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold" />
                      <input type="number" step="0.001" min="0" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="Max" className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold" />
                    </div>
                  </div>
                </aside>
              )}

              <div className="flex-1">
                {loadingListings ? (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">{[1, 2, 3, 4].map((n) => <div key={n} className="h-72 animate-pulse rounded-2xl bg-white/80" />)}</div>
                ) : filteredListings.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#62a1e5]/15 text-[#2563eb]"><Tag className="h-6 w-6" /></div>
                    <h3 className="mt-3 text-base font-extrabold text-slate-900">No active listings found</h3>
                    <p className="mt-1 text-sm text-slate-500">Own a poidh NFT? Switch to &quot;My poidh NFTs&quot; to list it in escrow.</p>
                    <button onClick={() => setTab("my-nfts")} className="mt-4 rounded-full bg-[#ef3e36] px-6 py-2.5 text-xs font-bold text-white shadow hover:bg-[#dc2626]">List My poidh NFT</button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                    {filteredListings.map((item) => {
                      const isSeller = address && item.seller.toLowerCase() === address.toLowerCase();
                      const meta = CHAIN_META[item.chainId];
                      const txBusy = busyKey === `${isSeller ? "cancel" : "buy"}-${item.chainId}-${item.nft}-${item.tokenId.toString()}`;
                      return (
                        <div key={`${item.chainId}-${item.nft}-${item.tokenId.toString()}`} className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-2 shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
                          <button type="button" onClick={() => setDetailItem(item)} className="relative flex h-28 sm:h-32 w-full items-center justify-center overflow-hidden rounded-xl bg-slate-100 p-1 text-left">
                            {item.metadata?.image ? (
                              <img src={item.metadata.image} alt={item.metadata.name} onError={(e) => { const img = e.currentTarget; if (!img.dataset.retried) { img.dataset.retried = "1"; img.src = fallbackIpfsUrl(item.metadata?.image); } }} className="max-h-full max-w-full object-contain transition duration-300 group-hover:scale-105" />
                            ) : <div className="flex h-full items-center justify-center text-slate-300"><ImageOff className="h-10 w-10" /></div>}
                            <div className="absolute left-2 top-2 flex gap-1">
                              <span className="rounded-lg bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur">{meta.name}</span>
                              <span className="rounded-lg bg-[#ef3e36] px-2 py-0.5 text-[10px] font-bold text-white">{item.collection?.version || "poidh"}</span>
                            </div>
                          </button>
                          <div className="flex flex-1 flex-col justify-between px-1.5 pt-3 pb-1 space-y-2.5">
                            <div onClick={() => setDetailItem(item)} className="cursor-pointer">
                              <div className="text-[11px] font-semibold text-slate-400">{item.collection?.shortName} • #{item.tokenId.toString()}</div>
                              <h3 className="font-extrabold text-slate-900 line-clamp-1 group-hover:text-[#ef3e36]">{item.metadata?.name || `poidh #${item.tokenId.toString()}`}</h3>
                            </div>
                            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                              <div className="text-xs sm:text-sm font-black text-slate-900">{formatEther(item.price)} ETH</div>
                              {isSeller ? (
                                <button disabled={txBusy} onClick={() => handleCancel(item)} className="rounded-xl bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-200">{txBusy ? "..." : "Cancel"}</button>
                              ) : (
                                <button disabled={txBusy} onClick={() => handleBuy(item)} className="rounded-xl bg-[#ef3e36] px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-[#dc2626]">{txBusy ? "..." : "Buy Now"}</button>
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
          </section>
        ) : (
          <section className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-slate-900">List by Collection & Token ID (Direct On-Chain Lookup)</h3>
              <p className="mt-0.5 text-xs text-slate-500">Verify ownership of any poidh v1/v2/v3 NFT directly on-chain and list it for sale.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <select value={manualColId} onChange={(e) => setManualColId(e.target.value)} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold">
                  {POIDH_COLLECTIONS.map((c) => <option key={c.id} value={c.id}>{c.shortName} ({shortAddr(c.address)})</option>)}
                </select>
                <input value={manualTokenId} onChange={(e) => setManualTokenId(e.target.value)} placeholder="Token ID (e.g. 1)" className="w-40 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm" />
                <button disabled={lookingUpManual} onClick={handleManualLookup} className="rounded-xl bg-[#ef3e36] px-5 py-2 text-sm font-bold text-white shadow hover:bg-[#dc2626]">
                  {lookingUpManual ? "Checking..." : "Find & List"}
                </button>
              </div>
            </div>
            {!isConnected ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm font-semibold text-slate-600">Connect your wallet to view your poidh NFTs.</div>
            ) : loadingOwned ? (
              <div className="flex items-center justify-center rounded-2xl bg-white py-12 text-slate-700 font-semibold"><Loader2 className="mr-2 h-5 w-5 animate-spin text-[#ef3e36]" /> Scanning your poidh NFTs...</div>
            ) : ownedNfts.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">No poidh NFTs detected automatically. Use Direct On-Chain Lookup above.</div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {ownedNfts.map((item) => (
                  <div key={`${item.chainId}-${item.collection.address}-${item.tokenId.toString()}`} className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-sm hover:shadow-xl transition">
                    <div className="relative flex h-28 sm:h-32 items-center justify-center overflow-hidden rounded-xl bg-slate-100 p-1">
                      {item.metadata?.image ? <img src={item.metadata.image} alt={item.metadata.name} className="max-h-full max-w-full object-contain group-hover:scale-105 transition" /> : <div className="flex h-full items-center justify-center text-slate-300"><ImageOff className="h-10 w-10" /></div>}
                      <div className="absolute left-2 top-2 flex gap-1">
                        <span className="rounded-lg bg-slate-900/80 px-2 py-0.5 text-[10px] font-bold text-white">{CHAIN_META[item.chainId].name}</span>
                        <span className="rounded-lg bg-[#ef3e36] px-2 py-0.5 text-[10px] font-bold text-white">{item.collection.version}</span>
                      </div>
                    </div>
                    <div className="p-2 pt-3 space-y-2.5">
                      <div className="text-[11px] font-semibold text-slate-400">{item.collection.shortName} • #{item.tokenId.toString()}</div>
                      <h3 className="font-extrabold text-slate-900 line-clamp-1">{item.metadata?.name || `poidh #${item.tokenId.toString()}`}</h3>
                      <button onClick={() => setListTarget(item)} className="w-full rounded-xl bg-[#ef3e36] py-2 text-xs font-bold text-white hover:bg-[#dc2626]">List for Sale</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <NftModals
        address={address}
        connectedChainId={connectedChainId}
        statusMsg={statusMsg}
        onSwitchChain={(cid) => ensureChain(cid).then(() => setStatusMsg({ type: "success", text: "Network switched!" })).catch((e) => setStatusMsg({ type: "error", text: e instanceof Error ? e.message.split("\n")[0] : "Switch failed" }))}
        detailItem={detailItem}
        listTarget={listTarget}
        listPrice={listPrice}
        setListPrice={setListPrice}
        isApproved={isApproved}
        checkingApproval={checkingApproval}
        busyKey={busyKey}
        onCloseDetail={() => setDetailItem(null)}
        onCloseList={() => setListTarget(null)}
        onBuy={handleBuy}
        onCancel={handleCancel}
        onApprove={handleApprove}
        onConfirmList={handleConfirmList}
      />

      {/* Modern Multi-Column Footer */}
      <footer className="mt-10 bg-[#163561] text-slate-300">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <PoidhLogo />
            <p className="text-xs leading-relaxed text-slate-300">
              Immutable, permissionless, zero-fee NFT marketplace for all six poidh NFT collections across Ethereum, Arbitrum, and Base.
            </p>
          </div>
          <div>
            <h4 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-white">Collections</h4>
            <ul className="space-y-1.5 text-xs">
              {POIDH_COLLECTIONS.map((c) => <li key={c.id}>{c.shortName} ({c.supportsRoyalty ? "5% Royalty" : "0% Royalty"})</li>)}
            </ul>
          </div>
          <div>
            <h4 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-white">Verified Contracts</h4>
            <ul className="space-y-1.5 text-xs">
              {([1, 42161, 8453] as SupportedChainId[]).map((cid) => {
                const addr = MARKETPLACE_ADDRESSES[cid];
                return addr && addr !== zeroAddress ? (
                  <li key={cid}>
                    <a href={`${CHAIN_META[cid].explorerUrl}/address/${addr}#code`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-white underline-offset-2 hover:underline">
                      {CHAIN_META[cid].name} Verified <ExternalLink className="h-3 w-3" />
                    </a>
                  </li>
                ) : null;
              })}
            </ul>
          </div>
          <div>
            <h4 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-white">Open Source & Security</h4>
            <div className="flex items-center gap-2 text-xs text-emerald-300 font-semibold">
              <ShieldCheck className="h-4 w-4" /> Non-Custodial Pull-Payment Escrow
            </div>
            <p className="mt-2 text-xs text-slate-400">MIT Licensed. Built for integration into poidh.xyz/marketplace.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
