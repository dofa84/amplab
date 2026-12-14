/** Wordmark: an original pixel mark (ink block + green pixel), not the brand's logo. */
export function Logo({ size = "md" }: { size?: "md" | "lg" }) {
  const box = size === "lg" ? "size-9" : "size-7";
  return (
    <div className="flex items-center gap-3">
      <span className={`relative ${box} bg-ink`}><i className="absolute right-0 top-0 size-1/3 bg-pg" /></span>
      <div className="leading-tight">
        <p className="text-[10px] font-bold tracking-[0.25em] text-sub">AMPLAB</p>
        <p className={`font-bold ${size === "lg" ? "text-xl" : "text-base"}`}>벤더 API 허브</p>
      </div>
    </div>
  );
}
