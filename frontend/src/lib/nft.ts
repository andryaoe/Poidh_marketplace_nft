import { Address, zeroAddress } from "viem";
import { ERC721_ABI, MARKETPLACE_ABI } from "@/config/abis";
import {
  CHAIN_META,
  CollectionConfig,
  MARKETPLACE_ADDRESSES,
  POIDH_COLLECTIONS,
  SupportedChainId,
  findCollection,
} from "@/config/contracts";
import { getPublicClient } from "./wagmi";

export interface NftMetadata {
  name: string;
  description: string;
  image: string;
  externalUrl?: string;
}

export interface ActiveListingItem {
  chainId: SupportedChainId;
  nft: Address;
  tokenId: bigint;
  seller: Address;
  price: bigint;
  collection?: CollectionConfig;
  metadata?: NftMetadata;
}

export interface OwnedNftItem {
  chainId: SupportedChainId;
  collection: CollectionConfig;
  tokenId: bigint;
  metadata?: NftMetadata;
}

export function resolveIpfsUrl(uri?: string): string {
  if (!uri) return "";
  if (uri.startsWith("ipfs://")) {
    return `https://beige-impossible-dragon-883.mypinata.cloud/ipfs/${uri.slice(7)}`;
  }
  return uri;
}

export function fallbackIpfsUrl(uri?: string): string {
  if (!uri) return "";
  const match = uri.match(/\/ipfs\/([^?#]+)/);
  if (match) return `https://ipfs.io/ipfs/${match[1]}`;
  if (uri.startsWith("ipfs://")) return `https://ipfs.io/ipfs/${uri.slice(7)}`;
  return uri;
}

export async function fetchMetadataFromUri(rawUri: string, tokenId: bigint): Promise<NftMetadata> {
  const fallbackMeta: NftMetadata = {
    name: `poidh #${tokenId.toString()}`,
    description: "",
    image: "",
  };

  try {
    let json: Record<string, unknown> | null = null;

    if (rawUri.startsWith("data:application/json;base64,")) {
      const b64 = rawUri.split(",")[1];
      json = JSON.parse(atob(b64));
    } else if (rawUri.startsWith("data:application/json")) {
      const text = decodeURIComponent(rawUri.split(",")[1] || "{}");
      json = JSON.parse(text);
    } else {
      const url = resolveIpfsUrl(rawUri);
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        json = await res.json();
      } else {
        const alt = await fetch(fallbackIpfsUrl(rawUri), { signal: AbortSignal.timeout(8000) });
        if (alt.ok) json = await alt.json();
      }
    }

    if (!json) return fallbackMeta;
    return {
      name: (json.name as string) || fallbackMeta.name,
      description: (json.description as string) || "",
      image: resolveIpfsUrl((json.image as string) || ""),
      externalUrl: (json.external_url as string) || undefined,
    };
  } catch {
    return fallbackMeta;
  }
}

export async function fetchTokenMetadata(
  chainId: SupportedChainId,
  nft: Address,
  tokenId: bigint
): Promise<NftMetadata> {
  try {
    const client = getPublicClient(chainId);
    const uri = await client.readContract({
      address: nft,
      abi: ERC721_ABI,
      functionName: "tokenURI",
      args: [tokenId],
    });
    return await fetchMetadataFromUri(uri, tokenId);
  } catch {
    return { name: `poidh #${tokenId.toString()}`, description: "", image: "" };
  }
}

export async function fetchAllActiveListings(): Promise<ActiveListingItem[]> {
  const chainIds: SupportedChainId[] = [1, 42161, 8453];

  const perChain = await Promise.all(
    chainIds.map(async (chainId) => {
      const marketAddr = MARKETPLACE_ADDRESSES[chainId];
      if (!marketAddr || marketAddr === zeroAddress) return [];

      try {
        const client = getPublicClient(chainId);
        const raw = await client.readContract({
          address: marketAddr,
          abi: MARKETPLACE_ABI,
          functionName: "getActiveListings",
          args: [BigInt(0), BigInt(200)],
        });

        const enriched = await Promise.all(
          raw.map(async (item) => {
            const collection = findCollection(chainId, item.nft);
            const metadata = await fetchTokenMetadata(chainId, item.nft, item.tokenId);
            return {
              chainId,
              nft: item.nft,
              tokenId: item.tokenId,
              seller: item.seller,
              price: item.price,
              collection,
              metadata,
            } satisfies ActiveListingItem;
          })
        );
        return enriched;
      } catch {
        return [];
      }
    })
  );

  return perChain.flat();
}

export async function fetchPendingWithdrawals(owner: Address): Promise<Record<SupportedChainId, bigint>> {
  const result: Record<SupportedChainId, bigint> = { 1: BigInt(0), 42161: BigInt(0), 8453: BigInt(0) };
  const chainIds: SupportedChainId[] = [1, 42161, 8453];

  await Promise.all(
    chainIds.map(async (chainId) => {
      const marketAddr = MARKETPLACE_ADDRESSES[chainId];
      if (!marketAddr || marketAddr === zeroAddress) return;
      try {
        const client = getPublicClient(chainId);
        result[chainId] = await client.readContract({
          address: marketAddr,
          abi: MARKETPLACE_ABI,
          functionName: "pendingWithdrawals",
          args: [owner],
        });
      } catch {
        result[chainId] = BigInt(0);
      }
    })
  );

  return result;
}

export async function fetchOwnedPoidhNfts(owner: Address): Promise<OwnedNftItem[]> {
  const foundMap = new Map<string, OwnedNftItem>();

  // 1. On-chain ERC721Enumerable for v1 & v2 collections
  await Promise.all(
    POIDH_COLLECTIONS.filter((c) => c.isEnumerable).map(async (col) => {
      try {
        const client = getPublicClient(col.chainId);
        const bal = await client.readContract({
          address: col.address,
          abi: ERC721_ABI,
          functionName: "balanceOf",
          args: [owner],
        });
        const count = Number(bal > BigInt(50) ? BigInt(50) : bal);
        for (let i = 0; i < count; i++) {
          const tokenId = await client.readContract({
            address: col.address,
            abi: ERC721_ABI,
            functionName: "tokenOfOwnerByIndex",
            args: [owner, BigInt(i)],
          });
          const key = `${col.chainId}-${col.address.toLowerCase()}-${tokenId.toString()}`;
          if (!foundMap.has(key)) {
            const metadata = await fetchTokenMetadata(col.chainId, col.address, tokenId);
            foundMap.set(key, { chainId: col.chainId, collection: col, tokenId, metadata });
          }
        }
      } catch {
        // ignore per-collection error
      }
    })
  );

  // 2. Blockscout public API for v3 (and cross-check) without API key required
  const chainIds: SupportedChainId[] = [1, 42161, 8453];
  await Promise.all(
    chainIds.map(async (chainId) => {
      try {
        const res = await fetch(
          `${CHAIN_META[chainId].blockscoutApi}/addresses/${owner}/nft?type=ERC-721`,
          { signal: AbortSignal.timeout(8000) }
        );
        if (!res.ok) return;
        const data = await res.json();
        const items = Array.isArray(data?.items) ? data.items : [];
        for (const entry of items) {
          const tokenAddr = entry?.token?.address_hash || entry?.token?.address;
          const idStr = entry?.id;
          if (!tokenAddr || idStr === undefined) continue;
          const col = findCollection(chainId, tokenAddr);
          if (!col) continue;

          const tokenId = BigInt(idStr);
          const key = `${chainId}-${col.address.toLowerCase()}-${tokenId.toString()}`;
          if (!foundMap.has(key)) {
            const metaJson = entry?.metadata;
            const metadata: NftMetadata = metaJson
              ? {
                  name: metaJson.name || `poidh #${tokenId.toString()}`,
                  description: metaJson.description || "",
                  image: resolveIpfsUrl(metaJson.image || entry?.image_url || ""),
                }
              : await fetchTokenMetadata(chainId, col.address, tokenId);
            foundMap.set(key, { chainId, collection: col, tokenId, metadata });
          }
        }
      } catch {
        // silent fallback; user can still list via Token ID input
      }
    })
  );

  return Array.from(foundMap.values());
}
