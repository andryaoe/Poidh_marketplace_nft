"use client";

import { AlertCircle, RefreshCw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const handleHardReset = () => {
    try {
      Object.keys(localStorage).forEach((k) => {
        if (k.startsWith("wc@") || k.startsWith("wagmi") || k.startsWith("rk-")) {
          localStorage.removeItem(k);
        }
      });
    } catch {}
    window.location.reload();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#eef5fc] p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-xl space-y-4">
        <AlertCircle className="mx-auto h-10 w-10 text-[#ef3e36]" />
        <h2 className="text-lg font-extrabold text-slate-900">Something went wrong</h2>
        <p className="text-xs text-slate-500 break-words">
          {error?.message || "Wallet session changed after switching browser view."}
        </p>
        <div className="flex flex-col gap-2">
          <button
            onClick={() => reset()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#ef3e36] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#dc2626]"
          >
            <RefreshCw className="h-4 w-4" /> Try Again
          </button>
          <button
            onClick={handleHardReset}
            className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
          >
            Reset Wallet Session & Reload
          </button>
        </div>
      </div>
    </div>
  );
}
