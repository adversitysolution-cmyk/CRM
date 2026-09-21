import { redirect } from "next/navigation"
import { getSession } from "@/lib/session"
import { prisma } from "@/lib/db"

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getSession()
  if (session) {
    const membership = await prisma.membership.findFirst({
      where: { userId: session.user.id },
    })
    redirect(membership ? "/dashboard" : "/onboarding")
  }

  return <>{children}</>
}
