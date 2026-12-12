export function PoidhLogo() {
  return (
    <div className="inline-flex items-center gap-2 select-none">
      <div
        className="relative inline-flex items-baseline text-[28px] font-black leading-none tracking-[-0.04em] text-[#ef3e36] sm:text-[32px]"
        style={{
          WebkitTextStroke: "1.5px rgba(255,255,255,0.92)",
          textShadow: "0 2px 10px rgba(15, 23, 42, 0.16)",
        }}
        aria-label="poidh"
      >
        <span>po</span>
        <span className="relative inline-block">
          <span>&#305;</span>
          <span
            className="absolute left-1/2 top-[2px] h-[8px] w-[8px] -translate-x-1/2 rounded-full border border-white/95 bg-[#ef3e36] shadow-sm"
            style={{
              background:
                "radial-gradient(circle at 35% 35%, #ff9b96 0%, #ef3e36 55%, #dc2626 100%)",
            }}
          />
        </span>
        <span>dh</span>
      </div>
      <span className="hidden rounded-full border border-white/40 bg-white/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-sm sm:inline-block">
        Marketplace
      </span>
    </div>
  );
}
