import { getDefaultConfig } from "@rainbow-me/rainbowkit";
import { createPublicClient, fallback, http } from "viem";
import { arbitrum, base, mainnet } from "wagmi/chains";
import { CHAIN_META, SupportedChainId } from "@/config/contracts";

const projectId =
  process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID || "b6ff0fef32f957ba9be955629514055e";

export const wagmiConfig = getDefaultConfig({
  appName: "poidh NFT Marketplace",
  projectId,
  chains: [mainnet, arbitrum, base],
  transports: {
    [mainnet.id]: fallback(CHAIN_META[1].rpcUrls.map((u) => http(u))),
    [arbitrum.id]: fallback(CHAIN_META[42161].rpcUrls.map((u) => http(u))),
    [base.id]: fallback(CHAIN_META[8453].rpcUrls.map((u) => http(u))),
  },
  ssr: true,
});

export function getPublicClient(chainId: SupportedChainId) {
  const meta = CHAIN_META[chainId];
  return createPublicClient({
    chain: meta.chain,
    transport: fallback(meta.rpcUrls.map((u) => http(u))),
  });
}
