import Link from "next/link";

/**
 * Phones (founder round 54): Jobs for You and My Experience share one tab in the bottom bar,
 * so the two screens carry a switch at the top. Wider screens use the sidebar instead.
 */
export function JobsSwitch({ on }: { on: "matches" | "experience" }) {
  const tab = (href: string, label: string, active: boolean) => (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 flex-1 items-center justify-center rounded-xl text-[0.9375rem] transition-colors ${active ? "bg-white font-semibold text-ink-900 shadow-card" : "font-medium text-ink-600"}`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Jobs and experience" className="flex gap-1 rounded-2xl bg-ink-75 p-1 lg:hidden">
      {tab("/matches", "Jobs for You", on === "matches")}
      {tab("/experience", "My Experience", on === "experience")}
    </nav>
  );
}
