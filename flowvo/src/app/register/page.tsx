"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { SettlevoLogo } from "@/components/brand/SettlevoLogo";
import { checkPasswordStrength } from "@/lib/password";
import {
  BUSINESS_CATEGORY_CONFIGS,
  STARTER_PACKS,
  type BusinessCategory,
  type StarterPackKey,
} from "@/lib/business-presets";

// ─── Password Strength Meter ──────────────────────────────────────────────────

function PasswordStrengthMeter({ password }: { password: string }) {
  const { score, label, rules } = checkPasswordStrength(password);

  if (password.length === 0) return null;

  const barColour = [
    "",
    "bg-red-500",       // 1 — weak
    "bg-orange-400",    // 2 — fair
    "bg-yellow-400",    // 3 — strong
    "bg-green-500",     // 4 — very strong
  ][score];

  const labelColour = [
    "",
    "text-red-600",
    "text-orange-500",
    "text-yellow-600",
    "text-green-600",
  ][score];

  return (
    <div className="flex flex-col gap-2 mt-1">
      {/* Segmented strength bar */}
      <div className="flex items-center gap-1.5">
        <div className="flex gap-1 flex-1">
          {[1, 2, 3, 4].map((seg) => (
            <div
              key={seg}
              className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${
                score >= seg ? barColour : "bg-[var(--color-border)]"
              }`}
            />
          ))}
        </div>
        <span className={`text-[11px] font-semibold capitalize w-20 text-right ${labelColour}`}>
          {label}
        </span>
      </div>

      {/* Rule checklist */}
      <ul className="flex flex-col gap-1">
        {rules.map((rule) => (
          <li key={rule.label} className="flex items-center gap-1.5">
            {rule.met ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-green-500 shrink-0" />
            ) : (
              <XCircle className="w-3.5 h-3.5 text-[var(--color-text-muted)] shrink-0" />
            )}
            <span
              className={`text-[11px] ${
                rule.met ? "text-[var(--color-text-secondary)]" : "text-[var(--color-text-muted)]"
              }`}
            >
              {rule.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ─── Register Page ────────────────────────────────────────────────────────────

export default function RegisterPage() {
  const router = useRouter();

  const [businessName, setBusinessName] = useState("");
  const [businessCategory, setBusinessCategory] = useState<BusinessCategory>("GENERAL");
  const [starterPack, setStarterPack] = useState<StarterPackKey | "">("");
  const [acquisitionSource, setAcquisitionSource] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setServerError(null);

    // Basic client-side pre-flight (full validation happens server-side)
    const fieldErrors: Record<string, string> = {};
    if (!businessName.trim()) fieldErrors.businessName = "Business name is required";
    if (!email.trim()) fieldErrors.email = "Email is required";
    const phoneDigits = phone.replace(/\D/g, "");
    if (!phone.trim() || phoneDigits.length < 7) {
      fieldErrors.phone = "Enter a valid WhatsApp or phone number";
    }

    const { score } = checkPasswordStrength(password);
    if (score < 4) {
      fieldErrors.password = "Password does not meet the requirements below";
    }
    if (password !== confirmPassword) {
      fieldErrors.confirmPassword = "Passwords do not match";
    }
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          businessCategory,
          starterPack: starterPack || null,
          acquisitionSource: acquisitionSource || null,
          email,
          phone: phone.trim(),
          password,
          confirmPassword,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (data.details) {
          const mapped: Record<string, string> = {};
          for (const [k, v] of Object.entries(data.details as Record<string, string[]>)) {
            mapped[k] = (v as string[])[0];
          }
          setErrors(mapped);
        } else {
          setServerError(data.error || "Registration failed. Please try again.");
        }
        setLoading(false);
        return;
      }

      router.push("/dashboard");
    } catch {
      setServerError("Unable to connect. Check your internet connection.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="flex flex-col items-center gap-3 mb-7">
          <SettlevoLogo variant="icon" size={48} className="drop-shadow-sm" />
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text)]">Create your account</h1>
          <p className="text-sm text-[var(--color-text-secondary)] text-center">
            Set up your order-to-payment workspace in under a minute
          </p>
        </div>

        <div className="bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] shadow-[var(--shadow-card)] p-5 sm:p-6 flex flex-col gap-5">
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <Input
              id="businessName"
              label="Business name"
              type="text"
              name="businessName"
              autoComplete="organization"
              required
              placeholder="e.g. Stitch & Co., Studio K, or Mike's Repairs"
              value={businessName}
              error={errors.businessName}
              onChange={(e) => setBusinessName(e.target.value)}
            />

            {/* Business Category Selector */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                What type of business do you run?
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {Object.values(BUSINESS_CATEGORY_CONFIGS).map((cat) => {
                  const active = businessCategory === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => {
                        setBusinessCategory(cat.key);
                        setStarterPack((prev) => {
                          const current = STARTER_PACKS.find((p) => p.key === prev);
                          return current && current.category === cat.key ? prev : "";
                        });
                      }}
                      className={`text-left p-3 rounded-[var(--radius-md)] border transition-all cursor-pointer ${
                        active
                          ? "border-[var(--color-primary)] bg-[var(--color-primary-subtle)] ring-1 ring-[var(--color-primary)]"
                          : "border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)]"
                      }`}
                    >
                      <div className="text-xs font-bold text-[var(--color-text)]">
                        {cat.shortName}
                      </div>
                      <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5 line-clamp-2">
                        {cat.examples}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Quick Starter Price List Focus */}
              <div className="pt-1 space-y-1.5">
                <span className="block text-[11px] font-medium text-[var(--color-text-secondary)]">
                  Optional: pre-load a ready-made price list
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {STARTER_PACKS.filter((p) =>
                    ["fashion_tailoring", "laundry_cleaning", "baking_cakes", "crochet_crafts"].includes(p.key) ||
                    p.category === businessCategory
                  ).map((pack) => {
                    const selected = starterPack === pack.key;
                    return (
                      <button
                        key={pack.key}
                        type="button"
                        onClick={() => {
                          if (selected) {
                            setStarterPack("");
                          } else {
                            setStarterPack(pack.key);
                            setBusinessCategory(pack.category);
                          }
                        }}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                          selected
                            ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                            : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-primary)]"
                        }`}
                      >
                        {pack.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Customizes your quote presets &amp; labels — you can change this anytime in Settings.
              </p>
            </div>
            <Input
              id="email"
              label="Email address"
              type="email"
              name="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              value={email}
              error={errors.email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <div className="space-y-1">
              <Input
                id="phone"
                label="WhatsApp / Phone number"
                type="tel"
                name="phone"
                autoComplete="tel"
                required
                placeholder="e.g. 0803 000 0000 or +234 803 000 0000"
                value={phone}
                error={errors.phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Customers use this to message you &amp; send bank transfer proof on WhatsApp.
              </p>
            </div>

            {/* Password field with strength meter below */}
            <div className="flex flex-col gap-0">
              <Input
                id="password"
                label="Password"
                type="password"
                name="password"
                autoComplete="new-password"
                required
                placeholder="Min. 8 characters"
                value={password}
                error={errors.password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <PasswordStrengthMeter password={password} />
            </div>

            <Input
              id="confirmPassword"
              label="Confirm password"
              type="password"
              name="confirmPassword"
              autoComplete="new-password"
              required
              placeholder="Repeat your password"
              value={confirmPassword}
              error={errors.confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />

            <div className="space-y-1">
              <label
                htmlFor="acquisitionSource"
                className="block text-xs font-semibold text-[var(--color-text-secondary)]"
              >
                How did you hear about Settlevo? (optional)
              </label>
              <select
                id="acquisitionSource"
                name="acquisitionSource"
                value={acquisitionSource}
                onChange={(e) => setAcquisitionSource(e.target.value)}
                className="w-full h-11 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] focus:outline-none focus:ring-2 focus:ring-[var(--color-border-focus)]/30"
              >
                <option value="">Select an option...</option>
                <option value="Instagram">Instagram</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="LinkedIn">LinkedIn</option>
                <option value="TikTok">TikTok</option>
                <option value="Facebook">Facebook</option>
                <option value="Google Search">Google Search</option>
                <option value="Referral">Friend / Referral</option>
                <option value="Direct Outreach">Direct Message / Outreach</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {serverError && (
              <div className="rounded-[var(--radius-md)] bg-[var(--color-error-bg)] border border-[var(--color-error)] border-opacity-30 px-3 py-2.5">
                <p className="text-sm text-[var(--color-error)] font-medium">{serverError}</p>
              </div>
            )}

            <Button type="submit" isLoading={loading} className="w-full mt-1 h-12">
              Create account
            </Button>
          </form>

          <div className="border-t border-[var(--color-border)] pt-4 text-center">
            <p className="text-sm text-[var(--color-text-secondary)]">
              Already have an account?{" "}
              <Link href="/login" className="text-[var(--color-primary)] font-semibold hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
