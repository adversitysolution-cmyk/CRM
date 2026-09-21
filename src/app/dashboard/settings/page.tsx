import type { Metadata } from "next"
import { requireOrg } from "@/lib/auth"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { CompanySettingsForm } from "@/components/settings/company-settings-form"
import { ProfileSettingsForm } from "@/components/settings/profile-settings-form"
import { PasswordSettingsForm } from "@/components/settings/password-settings-form"

export const metadata: Metadata = { title: "Settings" }

export default async function SettingsPage() {
  const { organization, user, membership } = await requireOrg()
  const canEditCompany = membership.role === "OWNER" || membership.role === "ADMIN"

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-muted-foreground text-sm">Manage your company and account.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Company</CardTitle>
          <CardDescription>
            {canEditCompany ? "Visible across the dashboard and in exports." : "Only owners and admins can edit this."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CompanySettingsForm
            name={organization.name}
            companyType={organization.companyType}
            timezone={organization.timezone}
            disabled={!canEditCompany}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Profile</CardTitle>
        </CardHeader>
        <CardContent>
          <ProfileSettingsForm name={user.name} email={user.email} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Change password</CardTitle>
        </CardHeader>
        <CardContent>
          <PasswordSettingsForm />
        </CardContent>
      </Card>
    </div>
  )
}
