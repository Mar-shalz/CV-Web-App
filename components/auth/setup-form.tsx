"use client";

import { useActionState, useState } from "react";
import { saveSetup, type FormState } from "@/app/(auth)/actions";
import { Award, Book1, Briefcase, Chart2, Mobile } from "@/components/icons";
import { FieldError, inputClass } from "@/components/ui/field";
import { SubmitButton } from "./submit-button";
import { FormError } from "./form-error";

type Option = { id: string; label: string };
type Initial = { stage: string | null; region: string | null; home: string; lowData: boolean };

const STAGE_ICON: Record<string, typeof Book1> = {
  final_year: Book1,
  nysc: Award,
  graduate_0_3: Briefcase,
  experienced_3_plus: Chart2,
};

const tile =
  "flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-[0.9375rem] font-medium transition-colors duration-200 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-brand-500";

const REGION_HINT: Record<string, string> = {
  nigeria: "Jobs in the country you live in. We format your CVs the way employers there expect.",
  abroad: "No need to pick countries. We read the country from each job post and format that CV for it.",
  both: "No need to pick countries. We read the country from each job post and format that CV for it.",
};

// Jobs for You adds office jobs abroad for Abroad and Both (founder round 41, D-212), when the post offers visa sponsorship (round 42).
const abroadHint = (abroad: string) => ` Jobs for You also shows office jobs abroad that offer visa sponsorship (${abroad}).`;

export function SetupForm({ stages, regions, countries, abroad, initial, submitLabel = "Finish setup" }: { stages: Option[]; regions: Option[]; countries: { code: string; label: string }[]; abroad: string; initial?: Initial; submitLabel?: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveSetup, undefined);
  const [region, setRegion] = useState<string>(initial?.region ?? "nigeria");
  const [stage, setStage] = useState<string>(initial?.stage ?? "");
  const [lowData, setLowData] = useState(initial?.lowData ?? false);
  const [tried, setTried] = useState(false);
  const ready = Boolean(stage);
  const fe = {
    career_stage: (tried && !stage ? "Choose the option that fits you best." : undefined) ?? state?.fieldErrors?.career_stage,
  };

  return (
    <form action={action} className="space-y-8" noValidate>
      <FormError message={state?.error} />

      <fieldset aria-describedby={fe.career_stage ? "stage-error" : undefined}>
        <legend className="text-sm font-semibold text-ink-900">Which best describes you?</legend>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {stages.map((s) => {
            const Icon = STAGE_ICON[s.id] ?? Briefcase;
            const on = stage === s.id;
            return (
              <label key={s.id} className={`${tile} min-h-16 ${on ? "border-2 border-dashed border-brand-500 bg-brand-50/40 text-brand-700" : "border-2 border-transparent bg-ink-75 text-ink-900 hover:bg-ink-100"}`}>
                <input type="radio" name="career_stage" value={s.id} checked={on} onChange={() => setStage(s.id)} className="sr-only" />
                <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${on ? "bg-brand-600 text-white" : "bg-white text-ink-600"}`}>
                  <Icon size={20} variant={on ? "bulk" : "linear"} />
                </span>
                <span className="leading-5">{s.label}</span>
              </label>
            );
          })}
        </div>
        {fe.career_stage ? (
          <div className="mt-2">
            <FieldError id="stage-error">{fe.career_stage}</FieldError>
          </div>
        ) : null}
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold text-ink-900">Where are you applying?</legend>
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-ink-75 p-1">
          {regions.map((r) => (
            <label
              key={r.id}
              className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl text-[0.9375rem] font-medium text-ink-600 transition-all duration-200 has-[:checked]:bg-white has-[:checked]:font-semibold has-[:checked]:text-ink-900 has-[:checked]:shadow-card has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-brand-500"
            >
              <input
                type="radio"
                name="region"
                value={r.id}
                checked={region === r.id}
                onChange={() => setRegion(r.id)}
                className="sr-only"
              />
              {r.label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-[0.8125rem] leading-5 text-ink-600" aria-live="polite">
          {REGION_HINT[region]}
          {region === "nigeria" ? null : abroadHint(abroad)}
        </p>
      </fieldset>

      {/* Where they live (founder round 40, D-211): Jobs for You shows jobs there and remote jobs open to people there. */}
      <div>
        <label htmlFor="home_country" className="text-sm font-semibold text-ink-900">
          Which country do you live in?
        </label>
        <select id="home_country" name="home_country" defaultValue={initial?.home ?? countries[0]?.code} className={`${inputClass} mt-3`}>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
        <p className="mt-2 text-[0.8125rem] leading-5 text-ink-600">Jobs for You shows jobs there, and remote jobs open to people there.</p>
      </div>

      <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-ink-75 p-4 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-brand-500">
        <span className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-ink-600">
            <Mobile size={20} />
          </span>
          <span>
            <span className="block text-[0.9375rem] font-semibold text-ink-900">Data saver</span>
            <span className="mt-0.5 block text-[0.8125rem] leading-5 text-ink-600">Lighter pages and smaller files. Good for small data bundles.</span>
          </span>
        </span>
        <span className="relative inline-flex shrink-0">
          <input type="checkbox" name="low_data_mode" role="switch" checked={lowData} onChange={(e) => setLowData(e.target.checked)} className="peer sr-only" />
          <span className="h-8 w-14 rounded-full bg-ink-300 transition-colors duration-200 peer-checked:bg-brand-600" aria-hidden="true" />
          <span className="absolute left-1 top-1 size-6 rounded-full bg-white shadow transition-transform duration-200 peer-checked:translate-x-6" aria-hidden="true" />
        </span>
      </label>

      <SubmitButton size="lg" className="w-full" pendingLabel="Saving" inactive={!ready} onInactiveClick={() => setTried(true)}>
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
