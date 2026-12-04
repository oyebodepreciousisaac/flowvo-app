import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth";
import { isPlatformAdminEmail } from "@/lib/platform-admin";
import { AppShell } from "@/components/layout/AppShell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getCurrentSession();

  if (!session) {
    redirect("/login");
  }

  const isPlatformAdmin = isPlatformAdminEmail(session.user.email);

  const user = {
    email: session.user.email,
    name: session.user.name,
    business: session.user.business
      ? {
          name: session.user.business.name,
          slug: session.user.business.slug,
          logoUrl: session.user.business.logoUrl,
          workLabel: session.user.business.workLabel,
        }
      : null,
  };

  return (
    <AppShell user={user} isPlatformAdmin={isPlatformAdmin}>
      {children}
    </AppShell>
  );
}
