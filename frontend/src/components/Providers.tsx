"use client";

import "@rainbow-me/rainbowkit/styles.css";
import { lightTheme, RainbowKitProvider } from "@rainbow-me/rainbowkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode, useState } from "react";
import { useAccountEffect, WagmiProvider } from "wagmi";
import { wagmiConfig } from "@/lib/wagmi";

function DisconnectCleaner() {
  useAccountEffect({
    onDisconnect() {
      try {
        Object.keys(localStorage).forEach((k) => {
          if (k.startsWith("wc@2") || k.startsWith("WALLETCONNECT")) {
            localStorage.removeItem(k);
          }
        });
      } catch {}
    },
  });
  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <DisconnectCleaner />
        <RainbowKitProvider
          theme={lightTheme({
            accentColor: "#ef3e36",
            accentColorForeground: "#ffffff",
            borderRadius: "large",
          })}
        >
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
