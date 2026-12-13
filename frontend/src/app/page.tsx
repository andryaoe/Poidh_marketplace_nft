/* eslint-disable @next/next/no-img-element */
"use client";

import { ConnectButton } from "@rainbow-me/rainbowkit";
import { ArrowUpDown, ExternalLink, Home, ImageOff, Layers, Loader2, RefreshCw, Search, ShieldCheck, Tag, Wallet } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { formatEther, parseEther, zeroAddress } from "viem";
import { useAccount, useSwitchChain, useWriteContract } from "wagmi";
import { DetailView } from "@/components/DetailView";
import { HeroSection } from "@/components/HeroSection";
import { PoidhLogo } from "@/components/PoidhLogo";
import { TransactionModals, TxProgressState, TxSuccessState } from "@/components/TransactionModals";
import { ERC721_ABI, MARKETPLACE_ABI } from "@/config/abis";
import { CHAIN_META, MARKETPLACE_ADDRESSES, POIDH_COLLECTIONS, SupportedChainId } from "@/config/contracts";
import { ActiveListingItem, OwnedNftItem, fallbackIpfsUrl, fetchAllActiveListings, fetchOwnedPoidhNfts, fetchPendingWithdrawals, fetchTokenMetadata } from "@/lib/nft";
import { getPublicClient } from "@/lib/wagmi";

type TabMode = "marketplace" | "my-nfts" | "my-listings";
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

  const [chainFilter, setChainFilter] = useState<SupportedChainId | "all">("all");
  const [collectionFilter, setCollectionFilter] = useState<string>("all");
  const [sortMode, setSortMode] = useState<SortMode>("latest");
  const [searchQuery, setSearchQuery] = useState("");
  const [heroIndex, setHeroIndex] = useState(0);

  const [detailItem, setDetailItem] = useState<ActiveListingItem | null>(null);
  const [listTarget, setListTarget] = useState<OwnedNftItem | null>(null);
  const [buyTarget, setBuyTarget] = useState<ActiveListingItem | null>(null);
  const [claimOpen, setClaimOpen] = useState(false);

  const [listPrice, setListPrice] = useState("0.01");
  const [isApproved, setIsApproved] = useState(false);
  const [checkingApproval, setCheckingApproval] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [txProgress, setTxProgress] = useState<TxProgressState | null>(null);
  const [txSuccess, setTxSuccess] = useState<TxSuccessState | null>(null);

  const [manualColId, setManualColId] = useState(POIDH_COLLECTIONS[0].id);
  const [manualTokenId, setManualTokenId] = useState("");
  const [lookingUpManual, setLookingUpManual] = useState(false);

  const loadListings = useCallback(async () => {
    setLoadingListings(true);
    try { setListings(await fetchAllActiveListings()); } finally { setLoadingListings(false); }
  }, []);

  const loadUserData = useCallback(async () => {
    if (!address) { setOwnedNfts([]); setPendingEth({ 1: BigInt(0), 42161: BigInt(0), 8453: BigInt(0) }); return; }
    setLoadingOwned(true);
    try {
      const [nfts, w] = await Promise.all([fetchOwnedPoidhNfts(address), fetchPendingWithdrawals(address)]);
      setOwnedNfts(nfts); setPendingEth(w);
    } finally { setLoadingOwned(false); }
  }, [address]);

  useEffect(() => { loadListings(); }, [loadListings]);
  useEffect(() => { loadUserData(); }, [loadUserData]);
  useEffect(() => {
    if (listings.length > 0) setHeroIndex(Math.floor(Math.random() * listings.length));
  }, [listings.length]);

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
      .then(([a, all]) => setIsApproved(all || a.toLowerCase() === marketAddr.toLowerCase()))
      .catch(() => setIsApproved(false))
      .finally(() => setCheckingApproval(false));
  }, [listTarget, address]);

  const handleSwitchChain = async (cid: SupportedChainId) => {
    setModalError(null);
    try { await switchChainAsync({ chainId: cid }); }
    catch (err: unknown) { setModalError(err instanceof Error ? err.message.split("\n")[0] : "Switch network failed"); }
  };

  const handleApprove = async () => {
    if (!listTarget) return;
    const marketAddr = MARKETPLACE_ADDRESSES[listTarget.chainId];
    setModalError(null); setBusyKey("approve");
    setTxProgress({ title: "Approving NFT...", step: 1 });
    try {
      const hash = await writeContractAsync({ chainId: listTarget.chainId, address: listTarget.collection.address, abi: ERC721_ABI, functionName: "approve", args: [marketAddr, listTarget.tokenId] });
      setTxProgress({ title: "Approving NFT...", step: 2 });
      await getPublicClient(listTarget.chainId).waitForTransactionReceipt({ hash, timeout: 30000 }).catch(() => null);
      setIsApproved(true);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message.split("\n")[0] : "Approval failed");
    } finally { setTxProgress(null); setBusyKey(null); }
  };

  const handleConfirmList = async () => {
    if (!listTarget) return;
    const marketAddr = MARKETPLACE_ADDRESSES[listTarget.chainId];
    let priceWei: bigint;
    try { priceWei = parseEther(listPrice.trim()); if (priceWei <= BigInt(0)) throw new Error(); }
    catch { setModalError("Enter a valid ETH price greater than 0."); return; }
    setModalError(null); setBusyKey("list");
    setTxProgress({ title: "Processing Listing...", step: 1 });
    try {
      const hash = await writeContractAsync({ chainId: listTarget.chainId, address: marketAddr, abi: MARKETPLACE_ABI, functionName: "list", args: [listTarget.collection.address, listTarget.tokenId, priceWei] });
      setTxProgress({ title: "Processing Listing...", step: 2 });
      await getPublicClient(listTarget.chainId).waitForTransactionReceipt({ hash, timeout: 30000 }).catch(() => null);
      setListTarget(null); setTab("marketplace");
      setTxSuccess({ title: "Listing Successful!", subtitle: `${listTarget.metadata?.name || `poidh #${listTarget.tokenId}`} is now live in escrow for ${listPrice} ETH.`, txUrl: `${CHAIN_META[listTarget.chainId].explorerUrl}/tx/${hash}` });
      await Promise.all([loadListings(), loadUserData()]);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message.split("\n")[0] : "Listing failed");
    } finally { setTxProgress(null); setBusyKey(null); }
  };

  const handleConfirmBuy = async (item: ActiveListingItem) => {
    const marketAddr = MARKETPLACE_ADDRESSES[item.chainId];
    setModalError(null);
    setTxProgress({ title: "Processing Transaction...", step: 1 });
    try {
      const hash = await writeContractAsync({ chainId: item.chainId, address: marketAddr, abi: MARKETPLACE_ABI, functionName: "buy", args: [item.nft, item.tokenId], value: item.price });
      setTxProgress({ title: "Processing Transaction...", step: 2 });
      await getPublicClient(item.chainId).waitForTransactionReceipt({ hash, timeout: 30000 }).catch(() => null);
      setBuyTarget(null); setDetailItem(null);
      setTxSuccess({ title: "Purchase Successful!", subtitle: `You now own ${item.metadata?.name || `poidh #${item.tokenId}`}.`, txUrl: `${CHAIN_META[item.chainId].explorerUrl}/tx/${hash}` });
      await Promise.all([loadListings(), loadUserData()]);
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message.split("\n")[0] : "Purchase failed");
    } finally { setTxProgress(null); }
  };

  const handleCancel = async (item: ActiveListingItem) => {
    const marketAddr = MARKETPLACE_ADDRESSES[item.chainId];
    setTxProgress({ title: "Cancelling Listing...", step: 1 });
    try {
      if (connectedChainId !== item.chainId) await switchChainAsync({ chainId: item.chainId });
      const hash = await writeContractAsync({ chainId: item.chainId, address: marketAddr, abi: MARKETPLACE_ABI, functionName: "cancel", args: [item.nft, item.tokenId] });
      setTxProgress({ title: "Cancelling Listing...", step: 2 });
      await getPublicClient(item.chainId).waitForTransactionReceipt({ hash, timeout: 30000 }).catch(() => null);
      setDetailItem(null);
      setTxSuccess({ title: "Listing Cancelled!", subtitle: `NFT #${item.tokenId.toString()} has been returned to your wallet.`, txUrl: `${CHAIN_META[item.chainId].explorerUrl}/tx/${hash}` });
      await Promise.all([loadListings(), loadUserData()]);
    } catch {} finally { setTxProgress(null); }
  };

  const handleWithdraw = async (cid: SupportedChainId) => {
    const marketAddr = MARKETPLACE_ADDRESSES[cid];
    setModalError(null);
    setTxProgress({ title: "Withdrawing ETH...", step: 1 });
    try {
      const hash = await writeContractAsync({ chainId: cid, address: marketAddr, abi: MARKETPLACE_ABI, functionName: "withdraw" });
      setTxProgress({ title: "Withdrawing ETH...", step: 2 });
      await getPublicClient(cid).waitForTransactionReceipt({ hash, timeout: 30000 }).catch(() => null);
      setClaimOpen(false);
      setTxSuccess({ title: "Withdrawal Complete!", subtitle: `ETH proceeds on ${CHAIN_META[cid].name} sent to your wallet.`, txUrl: `${CHAIN_META[cid].explorerUrl}/tx/${hash}` });
      await loadUserData();
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message.split("\n")[0] : "Withdraw failed");
    } finally { setTxProgress(null); }
  };

  const handleManualLookup = async () => {
    if (!address) return;
    const col = POIDH_COLLECTIONS.find((c) => c.id === manualColId);
    if (!col) return;
    let tokenId: bigint;
    try { tokenId = BigInt(manualTokenId.trim()); } catch { return; }
    setLookingUpManual(true); setModalError(null);
    try {
      const owner = await getPublicClient(col.chainId).readContract({ address: col.address, abi: ERC721_ABI, functionName: "ownerOf", args: [tokenId] });
      if (owner.toLowerCase() !== address.toLowerCase()) { alert(`Owned by ${shortAddr(owner)}, not your wallet.`); return; }
      const metadata = await fetchTokenMetadata(col.chainId, col.address, tokenId);
      const item: OwnedNftItem = { chainId: col.chainId, collection: col, tokenId, metadata };
      setOwnedNfts((prev) => (prev.some((x) => x.chainId === item.chainId && x.collection.address === item.collection.address && x.tokenId === item.tokenId) ? prev : [item, ...prev]));
      setManualTokenId(""); setListTarget(item);
    } catch { alert(`Token #${tokenId.toString()} not found on ${col.shortName}.`); }
    finally { setLookingUpManual(false); }
  };

  const filteredListings = useMemo(() => {
    const base = tab === "my-listings" && address ? listings.filter((x) => x.seller.toLowerCase() === address.toLowerCase()) : listings;
    const list = base.filter((item) => {
      if (chainFilter !== "all" && item.chainId !== chainFilter) return false;
      if (collectionFilter !== "all" && item.collection?.id !== collectionFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!item.tokenId.toString().includes(q) && !item.metadata?.name.toLowerCase().includes(q)) return false;
      }
      return true;
    });
    if (sortMode === "price-asc") return [...list].sort((a, b) => (a.price < b.price ? -1 : a.price > b.price ? 1 : 0));
    if (sortMode === "price-desc") return [...list].sort((a, b) => (a.price > b.price ? -1 : a.price < b.price ? 1 : 0));
    return [...list].reverse();
  }, [listings, tab, address, chainFilter, collectionFilter, searchQuery, sortMode]);

  const heroItem = listings.length > 0 ? listings[heroIndex % listings.length] : null;
  const totalClaimableWei = pendingEth[1] + pendingEth[42161] + pendingEth[8453];

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#69a9eb] via-[#62a1e5] to-[#4c8ed6]">
      {/* Frosted Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-white/25 bg-[#5294db]/90 backdrop-blur-lg">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-6">
            <button onClick={() => { setDetailItem(null); setTab("marketplace"); }} className="text-left">
              <PoidhLogo />
            </button>
            <nav className="hidden md:flex items-center gap-1 text-xs font-extrabold">
              {[
                { id: "marketplace" as const, label: "Marketplace" },
                { id: "my-nfts" as const, label: `My NFTs (${ownedNfts.length})` },
                { id: "my-listings" as const, label: "My Listings" },
              ].map((n) => (
                <button
                  key={n.id}
                  onClick={() => { setDetailItem(null); setTab(n.id); }}
                  className={`rounded-xl px-3.5 py-2 transition ${tab === n.id && !detailItem ? "bg-white text-[#ef3e36] shadow-sm" : "text-white/95 hover:bg-white/15"}`}
                >
                  {n.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="hidden sm:block flex-1 max-w-sm">
            <div className="relative">
              <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-white/80" />
              <input
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setDetailItem(null); if (tab === "my-nfts") setTab("marketplace"); }}
                placeholder="Search Poidh NFTs..."
                className="w-full rounded-full border border-white/35 bg-white/20 py-2 pl-10 pr-4 text-xs font-semibold text-white placeholder-white/80 focus:border-white focus:bg-white focus:text-slate-900 focus:placeholder-slate-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mounted && (
              <button
                onClick={() => { setModalError(null); setClaimOpen(true); }}
                title="Wallet & Claim Proceeds"
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/40 bg-white/20 text-white backdrop-blur transition hover:bg-white/30"
              >
                <Wallet className="h-4 w-4" />
                {totalClaimableWei > BigInt(0) && (
                  <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border border-white bg-emerald-400" />
                )}
              </button>
            )}
            {mounted && <ConnectButton chainStatus="icon" showBalance={false} />}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 pb-24 md:pb-10 space-y-6">
        {detailItem ? (
          <DetailView
            item={detailItem}
            address={address}
            connectedChainId={connectedChainId}
            onBack={() => setDetailItem(null)}
            onSwitchChain={handleSwitchChain}
            onBuyClick={(it) => { setModalError(null); setBuyTarget(it); }}
            onCancelClick={handleCancel}
          />
        ) : tab !== "my-nfts" ? (
          <>
            <HeroSection
              heroItem={heroItem}
              onExplore={() => document.getElementById("market-grid")?.scrollIntoView({ behavior: "smooth" })}
              onOpenDetail={(it) => setDetailItem(it)}
            />

            {/* Filter Strip & Sort */}
            <section id="market-grid" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["all", 1, 42161, 8453] as const).map((cf) => (
                    <button
                      key={String(cf)}
                      onClick={() => setChainFilter(cf)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                        chainFilter === cf ? "bg-white text-[#ef3e36] shadow-md" : "border border-white/35 bg-white/20 text-white backdrop-blur hover:bg-white/30"
                      }`}
                    >
                      {cf === "all" ? "All Networks" : CHAIN_META[cf].name}
                    </button>
                  ))}
                  {collectionFilter !== "all" && (
                    <button onClick={() => setCollectionFilter("all")} className="rounded-full bg-[#ef3e36] px-3 py-1.5 text-xs font-bold text-white">
                      {POIDH_COLLECTIONS.find((c) => c.id === collectionFilter)?.shortName} ✕
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-white bg-white/90 px-3 py-1.5 shadow-sm">
                    <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                    <select value={sortMode} onChange={(e) => setSortMode(e.target.value as SortMode)} className="bg-transparent text-xs font-bold text-slate-700 focus:outline-none">
                      <option value="latest">Sort by: Latest</option>
                      <option value="price-asc">Price: Low to High</option>
                      <option value="price-desc">Price: High to Low</option>
                    </select>
                  </div>
                  <button onClick={() => { loadListings(); loadUserData(); }} className="rounded-full border border-white bg-white/90 p-2 text-slate-600 shadow-sm hover:bg-white">
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* 4-Column Grid + Right Top Collections Sidebar */}
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
                <div className="lg:col-span-9">
                  {loadingListings ? (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{[1, 2, 3, 4].map((n) => <div key={n} className="h-64 animate-pulse rounded-2xl bg-white/70" />)}</div>
                  ) : filteredListings.length === 0 ? (
                    <div className="rounded-3xl border border-white/80 bg-white/90 p-10 text-center shadow-sm">
                      <Tag className="mx-auto h-8 w-8 text-[#2563eb]" />
                      <h3 className="mt-3 text-base font-extrabold text-slate-900">
                        {tab === "my-listings" ? "You have no active listings" : "No active listings found"}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">List a poidh NFT from your wallet to appear here.</p>
                      <button onClick={() => setTab("my-nfts")} className="mt-4 rounded-full bg-[#2563eb] px-5 py-2 text-xs font-bold text-white hover:bg-[#1d4ed8]">
                        Go to My NFTs
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
                      {filteredListings.map((item) => {
                        const isSeller = address && item.seller.toLowerCase() === address.toLowerCase();
                        const meta = CHAIN_META[item.chainId];
                        return (
                          <div key={`${item.chainId}-${item.nft}-${item.tokenId.toString()}`} className="group flex flex-col overflow-hidden rounded-2xl border border-white bg-white p-2 shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
                            <button type="button" onClick={() => setDetailItem(item)} className="relative flex h-32 sm:h-36 w-full items-center justify-center overflow-hidden rounded-xl bg-slate-100 p-1 text-left">
                              {item.metadata?.image ? (
                                <img src={item.metadata.image} alt={item.metadata.name} onError={(e) => { const img = e.currentTarget; if (!img.dataset.retried) { img.dataset.retried = "1"; img.src = fallbackIpfsUrl(item.metadata?.image); } }} className="max-h-full max-w-full object-contain transition group-hover:scale-105" />
                              ) : <ImageOff className="h-8 w-8 text-slate-300" />}
                              <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold text-slate-800 shadow-sm">{meta.name}</span>
                            </button>
                            <div className="flex flex-1 flex-col justify-between px-1 pt-2.5 pb-1 space-y-2">
                              <div onClick={() => setDetailItem(item)} className="cursor-pointer">
                                <h3 className="truncate text-xs font-extrabold text-slate-900 sm:text-sm">{item.metadata?.name || `poidh #${item.tokenId.toString()}`}</h3>
                                <div className="text-[11px] font-semibold text-slate-400">poidh {item.collection?.version} • {meta.name}</div>
                              </div>
                              <div className="space-y-1.5 pt-1">
                                <div className="text-xs font-black text-slate-900 sm:text-sm">{formatEther(item.price)} ETH</div>
                                {isSeller ? (
                                  <button onClick={() => handleCancel(item)} className="w-full rounded-xl border border-amber-300 bg-amber-50 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100">Cancel</button>
                                ) : (
                                  <button onClick={() => { setModalError(null); setBuyTarget(item); }} className="w-full rounded-xl bg-[#2563eb] py-1.5 text-xs font-bold text-white hover:bg-[#1d4ed8]">Buy Now</button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Right Sidebar: Top Collections (6 Official POIDH Collections) */}
                <aside className="rounded-3xl border border-white/80 bg-white/90 p-4 shadow-sm backdrop-blur lg:col-span-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-slate-900">Top Collections</h3>
                    <span className="text-[10px] font-bold text-[#2563eb]">On-Chain</span>
                  </div>
                  <div className="space-y-1.5">
                    {POIDH_COLLECTIONS.map((col) => {
                      const cnt = listings.filter((x) => x.chainId === col.chainId && x.nft.toLowerCase() === col.address.toLowerCase()).length;
                      return (
                        <button
                          key={col.id}
                          onClick={() => setCollectionFilter(collectionFilter === col.id ? "all" : col.id)}
                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition ${
                            collectionFilter === col.id ? "bg-[#2563eb] text-white" : "hover:bg-[#eef4fc]"
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className={`flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-black ${collectionFilter === col.id ? "bg-white text-[#2563eb]" : "bg-[#62a1e5]/20 text-[#1d4ed8]"}`}>
                              {col.version}
                            </span>
                            <span className="font-bold">{col.shortName}</span>
                          </div>
                          <span className={`font-bold ${collectionFilter === col.id ? "text-white/90" : "text-slate-500"}`}>{cnt} listed</span>
                        </button>
                      );
                    })}
                  </div>
                </aside>
              </div>
            </section>
          </>
        ) : (
          /* My NFTs Portfolio View */
          <section className="space-y-4">
            <div className="rounded-3xl border border-white/80 bg-white/95 p-5 shadow-sm">
              <h2 className="text-base font-extrabold text-slate-900">My poidh NFTs</h2>
              <p className="text-xs text-slate-500">Or verify ownership directly on-chain by Collection & Token ID:</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <select value={manualColId} onChange={(e) => setManualColId(e.target.value)} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold">
                  {POIDH_COLLECTIONS.map((c) => <option key={c.id} value={c.id}>{c.shortName} ({shortAddr(c.address)})</option>)}
                </select>
                <input value={manualTokenId} onChange={(e) => setManualTokenId(e.target.value)} placeholder="Token ID" className="w-32 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold" />
                <button disabled={lookingUpManual} onClick={handleManualLookup} className="rounded-xl bg-[#2563eb] px-4 py-2 text-xs font-bold text-white hover:bg-[#1d4ed8]">
                  {lookingUpManual ? "Checking..." : "Find & List"}
                </button>
              </div>
            </div>

            {!isConnected ? (
              <div className="rounded-3xl border border-white bg-white/90 p-10 text-center text-sm font-semibold text-slate-600">Connect your wallet to view your poidh NFTs.</div>
            ) : loadingOwned ? (
              <div className="flex items-center justify-center rounded-3xl bg-white/90 py-12 text-sm font-semibold text-slate-700"><Loader2 className="mr-2 h-5 w-5 animate-spin text-[#2563eb]" /> Scanning your poidh NFTs...</div>
            ) : ownedNfts.length === 0 ? (
              <div className="rounded-3xl border border-white bg-white/90 p-10 text-center text-xs text-slate-500">No poidh NFTs found in your wallet. Use the lookup above if you know your Token ID.</div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                {ownedNfts.map((item) => (
                  <div key={`${item.chainId}-${item.collection.address}-${item.tokenId.toString()}`} className="flex flex-col overflow-hidden rounded-2xl border border-white bg-white p-2 shadow-sm">
                    <div className="relative flex h-32 sm:h-36 items-center justify-center overflow-hidden rounded-xl bg-slate-100 p-1">
                      {item.metadata?.image ? <img src={item.metadata.image} alt="" className="max-h-full max-w-full object-contain" /> : <ImageOff className="h-8 w-8 text-slate-300" />}
                      <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold text-slate-800">{CHAIN_META[item.chainId].name}</span>
                    </div>
                    <div className="p-1 pt-2.5 space-y-2">
                      <div className="truncate text-xs font-extrabold text-slate-900">{item.metadata?.name || `poidh #${item.tokenId.toString()}`}</div>
                      <div className="text-[11px] font-semibold text-slate-400">{item.collection.shortName} • #{item.tokenId.toString()}</div>
                      <button onClick={() => { setModalError(null); setListTarget(item); }} className="w-full rounded-xl bg-[#2563eb] py-1.5 text-xs font-bold text-white hover:bg-[#1d4ed8]">List for Sale</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      <TransactionModals
        address={address}
        connectedChainId={connectedChainId}
        onGoToPortfolio={() => { setClaimOpen(false); setDetailItem(null); setTab("my-nfts"); }}
        modalError={modalError}
        listTarget={listTarget}
        buyTarget={buyTarget}
        listPrice={listPrice}
        setListPrice={setListPrice}
        isApproved={isApproved}
        checkingApproval={checkingApproval}
        busyKey={busyKey}
        txProgress={txProgress}
        txSuccess={txSuccess}
        claimOpen={claimOpen}
        pendingEth={pendingEth}
        onSwitchChain={handleSwitchChain}
        onCloseList={() => setListTarget(null)}
        onCloseBuy={() => setBuyTarget(null)}
        onCloseSuccess={() => setTxSuccess(null)}
        onCloseClaim={() => setClaimOpen(false)}
        onApprove={handleApprove}
        onConfirmList={handleConfirmList}
        onConfirmBuy={handleConfirmBuy}
        onWithdraw={handleWithdraw}
      />

      {/* Mobile Sticky Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex md:hidden border-t border-slate-200 bg-white/95 px-2 py-1.5 backdrop-blur">
        {[
          { id: "marketplace" as const, icon: Home, label: "Home" },
          { id: "my-nfts" as const, icon: Layers, label: "My NFTs" },
          { id: "my-listings" as const, icon: Tag, label: "My Listings" },
        ].map((item) => (
          <button key={item.id} onClick={() => { setDetailItem(null); setTab(item.id); }} className={`flex flex-1 flex-col items-center gap-0.5 py-1 text-[10px] font-bold ${tab === item.id && !detailItem ? "text-[#2563eb]" : "text-slate-500"}`}>
            <item.icon className="h-4 w-4" />
            <span>{item.label}</span>
          </button>
        ))}
        <button onClick={() => { setModalError(null); setClaimOpen(true); }} className="flex flex-1 flex-col items-center gap-0.5 py-1 text-[10px] font-bold text-slate-500">
          <Wallet className="h-4 w-4" />
          <span>Claim</span>
        </button>
      </nav>

      {/* Footer */}
      <footer className="hidden md:block border-t border-white/25 bg-[#4686cc]/85 py-5 text-xs text-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4">
          <div className="flex items-center gap-2 font-bold text-white"><ShieldCheck className="h-4 w-4 text-white" /> MIT Open Source • Immutable Escrow</div>
          <div className="flex flex-wrap gap-4 font-bold">
            {([1, 42161, 8453] as SupportedChainId[]).map((cid) => (
              <a key={cid} href={`${CHAIN_META[cid].explorerUrl}/address/${MARKETPLACE_ADDRESSES[cid]}#code`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-[#2563eb]">
                {CHAIN_META[cid].name} Verified <ExternalLink className="h-3 w-3" />
              </a>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
