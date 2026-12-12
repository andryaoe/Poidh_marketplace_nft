import { Address, zeroAddress } from "viem";
import { arbitrum, base, mainnet } from "wagmi/chains";

export type PoidhVersion = "v1" | "v2" | "v3";
export type SupportedChainId = 1 | 42161 | 8453;

export interface CollectionConfig {
  id: string;
  name: string;
  shortName: string;
  chainId: SupportedChainId;
  chainName: string;
  version: PoidhVersion;
  address: Address;
  supportsRoyalty: boolean;
  royaltyPercent: number;
  isEnumerable: boolean;
}

export const MARKETPLACE_ADDRESSES: Record<SupportedChainId, Address> = {
  1: (process.env.NEXT_PUBLIC_ETH_MARKETPLACE as Address) || "0x7A9E32d104056B9f63010192bE8cA0806514bc02",
  42161: (process.env.NEXT_PUBLIC_ARB_MARKETPLACE as Address) || "0x7A9E32d104056B9f63010192bE8cA0806514bc02",
  8453: (process.env.NEXT_PUBLIC_BASE_MARKETPLACE as Address) || "0xE0ACCE9a4f72CD4FD00f926AEEd5f4F3Cf2d0063",
};

export const CHAIN_META: Record<
  SupportedChainId,
  {
    chain: typeof mainnet | typeof arbitrum | typeof base;
    name: string;
    short: string;
    badgeClass: string;
    explorerUrl: string;
    blockscoutApi: string;
    rpcUrls: string[];
  }
> = {
  1: {
    chain: mainnet,
    name: "Ethereum",
    short: "ETH",
    badgeClass: "bg-slate-700/80 text-slate-100 border-slate-500/40",
    explorerUrl: "https://etherscan.io",
    blockscoutApi: "https://eth.blockscout.com/api/v2",
    rpcUrls: [
      process.env.NEXT_PUBLIC_ETH_RPC_URL || "",
      "https://ethereum-rpc.publicnode.com",
      "https://eth.llamarpc.com",
    ].filter(Boolean),
  },
  42161: {
    chain: arbitrum,
    name: "Arbitrum",
    short: "ARB",
    badgeClass: "bg-sky-900/70 text-sky-200 border-sky-500/40",
    explorerUrl: "https://arbiscan.io",
    blockscoutApi: "https://arbitrum.blockscout.com/api/v2",
    rpcUrls: [
      process.env.NEXT_PUBLIC_ARB_RPC_URL || "",
      "https://arbitrum-one-rpc.publicnode.com",
      "https://arb1.arbitrum.io/rpc",
    ].filter(Boolean),
  },
  8453: {
    chain: base,
    name: "Base",
    short: "BASE",
    badgeClass: "bg-blue-700/70 text-blue-100 border-blue-400/40",
    explorerUrl: "https://basescan.org",
    blockscoutApi: "https://base.blockscout.com/api/v2",
    rpcUrls: [
      process.env.NEXT_PUBLIC_BASE_RPC_URL || "",
      "https://base-rpc.publicnode.com",
      "https://mainnet.base.org",
    ].filter(Boolean),
  },
};

export const POIDH_COLLECTIONS: CollectionConfig[] = [
  {
    id: "arb-v1",
    name: "poidh Arbitrum v1",
    shortName: "Arbitrum v1",
    chainId: 42161,
    chainName: "Arbitrum",
    version: "v1",
    address: "0xdfFE8A4a4103f968Ffd61fd082D08c41dCf9b940",
    supportsRoyalty: true,
    royaltyPercent: 5,
    isEnumerable: true,
  },
  {
    id: "arb-v2",
    name: "poidh Arbitrum v2",
    shortName: "Arbitrum v2",
    chainId: 42161,
    chainName: "Arbitrum",
    version: "v2",
    address: "0xDdfb1A53E7b73Dba09f79FCA24765C593D447a80",
    supportsRoyalty: true,
    royaltyPercent: 5,
    isEnumerable: true,
  },
  {
    id: "arb-v3",
    name: "poidh Arbitrum v3",
    shortName: "Arbitrum v3",
    chainId: 42161,
    chainName: "Arbitrum",
    version: "v3",
    address: "0x27E117Cc9A8DA363442e7Bd0618939E3EEEACF6A",
    supportsRoyalty: false,
    royaltyPercent: 0,
    isEnumerable: false,
  },
  {
    id: "base-v2",
    name: "poidh Base v2",
    shortName: "Base v2",
    chainId: 8453,
    chainName: "Base",
    version: "v2",
    address: "0xDdfb1A53E7b73Dba09f79FCA24765C593D447a80",
    supportsRoyalty: true,
    royaltyPercent: 5,
    isEnumerable: true,
  },
  {
    id: "base-v3",
    name: "poidh Base v3",
    shortName: "Base v3",
    chainId: 8453,
    chainName: "Base",
    version: "v3",
    address: "0x27E117Cc9A8DA363442e7Bd0618939E3EEEACF6A",
    supportsRoyalty: false,
    royaltyPercent: 0,
    isEnumerable: false,
  },
  {
    id: "eth-v3",
    name: "poidh Ethereum v3",
    shortName: "Ethereum v3",
    chainId: 1,
    chainName: "Ethereum",
    version: "v3",
    address: "0x9c5F45D5e1382e4058D334d93C6c01442012a4D9",
    supportsRoyalty: false,
    royaltyPercent: 0,
    isEnumerable: false,
  },
];

export function findCollection(chainId: number, address: string): CollectionConfig | undefined {
  return POIDH_COLLECTIONS.find(
    (c) => c.chainId === chainId && c.address.toLowerCase() === address.toLowerCase()
  );
}
