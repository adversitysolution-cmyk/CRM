import { redirect } from "next/navigation"
import type { Metadata } from "next"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getSession } from "@/lib/session"
import { prisma } from "@/lib/db"
import { OnboardingForm } from "@/components/onboarding-form"

export const metadata: Metadata = { title: "Set up your company" }

export default async function OnboardingPage() {
  const session = await getSession()
  if (!session) redirect("/login")

  const membership = await prisma.membership.findFirst({
    where: { userId: session.user.id },
  })
  if (membership) redirect("/dashboard")

  return (
    <div className="flex min-h-svh items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-xl">Tell us about your company</CardTitle>
          <CardDescription>
            This creates your workspace. You can change these details later.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <OnboardingForm />
        </CardContent>
      </Card>
    </div>
  )
}
