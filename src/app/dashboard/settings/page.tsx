import type { Metadata } from "next"
import { requireOrg, requireNonTelecaller } from "@/lib/auth"
import { CompanySettingsForm } from "@/components/settings/company-settings-form"
import { QuotationSettingsForm } from "@/components/settings/quotation-settings-form"
import { ReconnectSettingsForm } from "@/components/settings/reconnect-settings-form"
import { ProfileSettingsForm } from "@/components/settings/profile-settings-form"
import { PasswordSettingsForm } from "@/components/settings/password-settings-form"
import { Building2, FileText, User, ShieldCheck, Trophy } from "lucide-react"

export const metadata: Metadata = { title: "Settings — LeadHub CRM" }

export default async function SettingsPage() {
  const { organization, user, membership } = await requireOrg()
  requireNonTelecaller(membership)
  const canEditCompany = membership.role === "OWNER" || membership.role === "ADMIN"

  return (
    <div className="max-w-5xl space-y-10">
      {/* Header */}
      <div className="border-b border-[#E7E5E0] pb-5">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-neutral-900">Workspace Settings</h1>
        <p className="mt-1 text-xs sm:text-sm text-neutral-600">
          Manage your organization profile, timezone settings, and personal security credentials.
        </p>
      </div>

      {/* Section 1: Company Profile */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-4 space-y-2">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-[#EFECE6] text-neutral-800">
              <Building2 className="size-4" />
            </div>
            <h2 className="text-base font-bold text-neutral-900">Workspace Profile</h2>
          </div>
          <p className="text-xs sm:text-sm text-neutral-500 leading-relaxed">
            Company branding, business type, and default reporting timezone visible across all leads and exported reports.
          </p>
          <div className="pt-1">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E2DFD8] bg-[#F4F1EB] px-2.5 py-1 text-[11px] font-semibold text-neutral-700">
              Your role: {membership.role}
            </span>
          </div>
        </div>

        <div className="lg:col-span-8">
          <CompanySettingsForm
            name={organization.name}
            companyType={organization.companyType}
            timezone={organization.timezone}
            businessDescription={organization.businessDescription}
            disabled={!canEditCompany}
          />
        </div>
      </section>

      <div className="border-t border-[#E7E5E0]" />

      {/* Section 1.5: Quotation Settings */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-4 space-y-2">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-[#EFECE6] text-neutral-800">
              <FileText className="size-4" />
            </div>
            <h2 className="text-base font-bold text-neutral-900">Quotation Settings</h2>
          </div>
          <p className="text-xs sm:text-sm text-neutral-500 leading-relaxed">
            How your quotations validity and terms print — applies to every quotation created after you save,
            not existing ones.
          </p>
        </div>

        <div className="lg:col-span-8">
          <QuotationSettingsForm
            quotationTermsText={organization.quotationTermsText}
            quotationValidityDays={organization.quotationValidityDays}
            disabled={!canEditCompany}
          />
        </div>
      </section>

      <div className="border-t border-[#E7E5E0]" />

      {/* Section 1.75: Retention Settings */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-4 space-y-2">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-[#EFECE6] text-neutral-800">
              <Trophy className="size-4" />
            </div>
            <h2 className="text-base font-bold text-neutral-900">Retention Settings</h2>
          </div>
          <p className="text-xs sm:text-sm text-neutral-500 leading-relaxed">
            How long a won or lost lead sits before LeadHub automatically brings it back into the pipeline — a
            reconnect for repeat business, or a second attempt after a loss. See the{" "}
            <span className="font-medium text-neutral-700">Customers</span> page for who&apos;s due.
          </p>
        </div>

        <div className="lg:col-span-8">
          <ReconnectSettingsForm
            reconnectIntervalDays={organization.reconnectIntervalDays}
            recycleIntervalDays={organization.recycleIntervalDays}
            disabled={!canEditCompany}
          />
        </div>
      </section>

      <div className="border-t border-[#E7E5E0]" />

      {/* Section 2: Personal Profile */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-4 space-y-2">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-[#EFECE6] text-neutral-800">
              <User className="size-4" />
            </div>
            <h2 className="text-base font-bold text-neutral-900">Personal Account</h2>
          </div>
          <p className="text-xs sm:text-sm text-neutral-500 leading-relaxed">
            Update your public display name and review the primary email address linked to this workspace.
          </p>
        </div>

        <div className="lg:col-span-8">
          <ProfileSettingsForm name={user.name} email={user.email} />
        </div>
      </section>

      <div className="border-t border-[#E7E5E0]" />

      {/* Section 3: Security & Password */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-10">
        <div className="lg:col-span-4 space-y-2">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-[#EFECE6] text-neutral-800">
              <ShieldCheck className="size-4" />
            </div>
            <h2 className="text-base font-bold text-neutral-900">Security & Password</h2>
          </div>
          <p className="text-xs sm:text-sm text-neutral-500 leading-relaxed">
            Keep your account secure with high-entropy scrypt password encryption. Changes automatically sign out other active sessions.
          </p>
        </div>

        <div className="lg:col-span-8">
          <PasswordSettingsForm />
        </div>
      </section>
    </div>
  )
}
