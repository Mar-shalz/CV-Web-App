"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { saveMatchRoles } from "@/app/(app)/matches/actions";

/**
 * What Jobs for You searches for, and a way to change it (founder round 49): people switching
 * careers name the roles they want next. Saving searches again on the reload.
 */
export function RolesForm({ roles, chosen, max, inline = false }: { roles: string[]; chosen: boolean; max: number; inline?: boolean }) {
  // inline: always open, as on the profile screen (founder round 53).
  const [open, setOpen] = useState(inline);
  const [values, setValues] = useState(() => Array.from({ length: max }, (_, i) => roles[i] ?? ""));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Jobs for You links to /settings/profile#job-search: the app scrolls inside its own panel, so bring the section into view.
  useEffect(() => {
    if (inline && window.location.hash === "#job-search") document.getElementById("job-search")?.scrollIntoView({ block: "start" });
  }, [inline]);

  const save = (list: string[]) =>
    start(async () => {
      const res = await saveMatchRoles(list);
      if (!res.ok) return setError(res.error);
      window.location.reload();
    });

  if (!open)
    return (
      <p className="mt-1.5 text-[0.8125rem] text-ink-500">
        {roles.length ? (
          <>
            Searching for {roles.join(", ")}
            {chosen ? "" : ", from your experience"}.{" "}
          </>
        ) : (
          "Add a job you've done, or name the roles you want. "
        )}
        <button type="button" onClick={() => setOpen(true)} className="font-semibold text-brand-700 hover:underline">
          Change roles
        </button>
      </p>
    );

  return (
    <form
      className={inline ? "space-y-3" : "mt-3 max-w-xl space-y-3 rounded-[var(--radius-card)] border border-ink-150 bg-white p-4 shadow-card"}
      onSubmit={(e) => {
        e.preventDefault();
        save(values);
      }}
    >
      <div>
        <p className="text-sm font-semibold text-ink-900">Roles to search for</p>
        <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-500">
          Up to {max}. Switching careers? Name the roles you want next. Your match may be lower at first, and each job shows it so you can decide.
        </p>
      </div>
      {values.map((v, i) => (
        <input
          key={i}
          value={v}
          maxLength={60}
          aria-label={`Role ${i + 1}`}
          placeholder={i === 0 ? "For example, Data Analyst" : "Another role (optional)"}
          onChange={(e) => setValues(values.map((x, j) => (j === i ? e.target.value : x)))}
          className={inputClass}
        />
      ))}
      {error ? (
        <p role="alert" className="text-sm font-medium text-flag-700">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" pending={pending}>
          Save and search
        </Button>
        {chosen ? (
          <Button type="button" variant="outline" disabled={pending} onClick={() => save([])}>
            Use my experience instead
          </Button>
        ) : null}
        {inline ? null : (
          <Button type="button" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}
