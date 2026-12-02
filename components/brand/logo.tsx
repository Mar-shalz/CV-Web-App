import { APP_NAME } from "@/lib/config";

// The brix mark (Aptbrix Brand Identity): a 2x2 grid, three cells Clarity Teal for evidence
// found, one open. No letters, so a rename only changes the wordmark (APP_NAME in config/app.json).
const CELLS = [
  { x: 7, y: 7, on: true },
  { x: 17, y: 7, on: true },
  { x: 7, y: 17, on: true },
  { x: 17, y: 17, on: false },
];

export function Mark({ size = 32, tone = "brand" }: { size?: number; tone?: "brand" | "onDark" }) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-grid shrink-0 place-items-center overflow-hidden ${tone === "brand" ? "bg-brand-900" : "border border-white/35 bg-white/15"}`}
      style={{ width: size, height: size, borderRadius: size * 0.28 }}
    >
      <svg width={size} height={size} viewBox="0 0 32 32" focusable="false" className="absolute inset-0">
        {CELLS.map((c) => (
          <rect key={`${c.x}${c.y}`} x={c.x} y={c.y} width="8" height="8" rx="1.6" fill={c.on ? "#00b8a0" : "none"} stroke={c.on ? "none" : "#ffffff"} strokeOpacity="0.55" strokeWidth="1.4" />
        ))}
      </svg>
    </span>
  );
}

export function Logo({ tone = "brand", size = 34, collapsed = false }: { tone?: "brand" | "onDark"; size?: number; collapsed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark size={size} tone={tone} />
      {collapsed ? (
        <span className="sr-only">{APP_NAME}</span>
      ) : (
        <span className={`font-display text-[1.3125rem] font-semibold tracking-[-0.02em] ${tone === "onDark" ? "text-white" : "text-brand-900"}`}>{APP_NAME}</span>
      )}
    </span>
  );
}
