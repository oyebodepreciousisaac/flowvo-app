import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { isPlatformAdminEmail } from "@/lib/platform-admin";
import { prisma } from "@/lib/prisma";
import { AppShell } from "@/components/layout/AppShell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentSession();

  if (!session) {
    redirect("/login");
  }

  const isPlatformAdmin = isPlatformAdminEmail(session.user.email);
  const businessId = session.user.businessId;

  // Determine first-time status from real server state so returning users never see the onboarding popup again
  const [hasLead, hasQuote, hasInvoice, hasDismissedTutorial] = await Promise.all([
    prisma.lead.findFirst({ where: { businessId }, select: { id: true } }),
    prisma.quote.findFirst({ where: { businessId }, select: { id: true } }),
    prisma.invoice.findFirst({ where: { businessId }, select: { id: true } }),
    prisma.activityLog.findFirst({
      where: { businessId, eventType: "onboarding.tutorial_dismissed" },
      select: { id: true },
    }),
  ]);

  const isFirstTimeUser = !hasLead && !hasQuote && !hasInvoice && !hasDismissedTutorial;

  const user = {
    email: session.user.email,
    name: session.user.name,
    business: session.user.business
      ? {
          id: session.user.business.id,
          name: session.user.business.name,
          slug: session.user.business.slug,
          logoUrl: session.user.business.logoUrl,
          workLabel: session.user.business.workLabel,
        }
      : null,
  };

  return (
    <AppShell user={user} isPlatformAdmin={isPlatformAdmin} isFirstTimeUser={isFirstTimeUser}>
      {children}
    </AppShell>
  );
}
