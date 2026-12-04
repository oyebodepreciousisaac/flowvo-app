"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const HASH_TO_ROUTE: Record<string, string> = {
  logo: "/settings/profile",
  identity: "/settings/profile",
  profile: "/settings/profile",
  catalog: "/settings/catalog",
  payments: "/settings/payments",
  booking: "/settings/booking",
  automation: "/settings/automation",
  security: "/settings/security",
};

export function SettingsHashRedirector() {
  const router = useRouter();

  useEffect(() => {
    const hash = window.location.hash.replace("#", "").toLowerCase();
    const target = HASH_TO_ROUTE[hash];
    if (target) {
      router.replace(target);
    }
  }, [router]);

  return null;
}
