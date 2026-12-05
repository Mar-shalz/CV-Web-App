import type { Metadata } from "next";
import { requireReadyViewer } from "@/lib/auth/viewer";
import { getContact } from "@/lib/cv/data";
import phoneCodes from "@/config/lists/phone_codes.json";
import { SettingsShell } from "@/components/settings/settings-shell";
import { ProfileForm } from "@/components/settings/settings-forms";
import { RolesForm } from "@/components/matches/roles-form";
import { searchRoles } from "@/lib/jobfeed/match";
import { LIMITS, MARKETS } from "@/lib/config";
import { marketsLabel } from "@/lib/markets";
import Link from "next/link";

export const metadata: Metadata = { title: "Personal Details" };

const PHONE_CODES = phoneCodes;

export default async function ProfilePage() {
  const viewer = await requireReadyViewer();
  const [c, roles] = await Promise.all([getContact(viewer), searchRoles(viewer)]);
  const home = MARKETS.countries.find((x) => x.code === viewer.homeCountry)?.label ?? viewer.homeCountry;
  return (
    <SettingsShell title="Personal details" intro="These go at the top of every CV you make. Changes apply to new CVs, never to ones you've already sent. If you uploaded a CV, we filled in what we found.">
      <section className="rounded-[var(--radius-card)] border border-ink-150 bg-white p-5 shadow-card lg:p-6">
        <ProfileForm
          codes={PHONE_CODES.codes}
          initial={{ full_name: c.fullName ?? "", phone: c.phone ?? "", contact_email: c.email ?? "", city: c.city ?? "", state: c.state ?? "", linkedin_url: c.linkedin ?? "", portfolio_url: c.portfolio ?? "", website_url: c.website ?? "" }}
        />
      </section>
      {/* Your job search (founder round 53): the roles Jobs for You looks for, and where. */}
      <section id="job-search" className="scroll-mt-24 space-y-5 rounded-[var(--radius-card)] border border-ink-150 bg-white p-5 shadow-card lg:p-6">
        <div>
          <h2 className="text-base font-semibold text-ink-900">Your job search</h2>
          <p className="mt-0.5 text-[0.8125rem] leading-5 text-ink-500">What Jobs for You looks for, and where.</p>
        </div>
        <RolesForm roles={roles.roles} chosen={roles.chosen} max={LIMITS.matches.roles} inline />
        <div className="flex items-center justify-between gap-3 border-t border-ink-150 pt-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink-900">Where you live and apply</p>
            <p className="text-[0.8125rem] leading-5 text-ink-500">Live in {home}. Applying in {marketsLabel(viewer.targetMarkets, viewer.homeCountry) || home}.</p>
          </div>
          <Link href="/onboarding/setup" className="shrink-0 text-sm font-semibold text-brand-700 hover:underline">
            Change
          </Link>
        </div>
      </section>
    </SettingsShell>
  );
}
