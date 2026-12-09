"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { SettlevoLogo } from "@/components/brand/SettlevoLogo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export default function AdminLoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showRecoveryHelp, setShowRecoveryHelp] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Sign-in failed. Please verify your credentials.");
        setLoading(false);
        return;
      }

      window.location.assign("/admin");
    } catch {
      setError("Unable to reach server. Please check your internet connection.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--color-bg)] flex flex-col justify-center px-4 py-10 relative">
      <div className="absolute top-4 right-4">
        <ThemeToggle showLabel />
      </div>
      <div className="w-full max-w-md mx-auto space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <SettlevoLogo variant="full" size={34} />
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--color-primary-subtle)] text-[var(--color-primary)] text-xs font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Platform Owner Console</span>
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text)]">
              Settlevo Admin Sign-In
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[var(--color-text-secondary)]">
              Protected owner telemetry access across registered Settlevo businesses and payments.
            </p>
          </div>
        </div>

        <div className="bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] shadow-[var(--shadow-card)] p-6">
          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Input
              id="admin-username"
              label="Admin username"
              type="text"
              name="username"
              autoComplete="username"
              required
              placeholder="Enter admin username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />

            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="block text-sm font-medium text-[var(--color-text)]"
              >
                Admin password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete="current-password"
                  required
                  placeholder="Enter admin password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full h-11 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-bg)] pl-3.5 pr-10 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/30 focus:border-[var(--color-primary)] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)] cursor-pointer"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-[var(--radius-md)] bg-[var(--color-error-bg)] border border-[var(--color-error)]/30 px-3 py-2.5">
                <p className="text-xs sm:text-sm text-[var(--color-error)] font-medium">{error}</p>
              </div>
            )}

            <Button type="submit" isLoading={loading} className="w-full h-11 gap-2">
              <Lock className="w-4 h-4" />
              <span>Unlock Admin Console</span>
            </Button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => setShowRecoveryHelp((prev) => !prev)}
                className="text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:underline cursor-pointer"
              >
                {showRecoveryHelp
                  ? "Hide admin recovery options"
                  : "Forgot admin username or password?"}
              </button>
            </div>
          </form>

          {showRecoveryHelp && (
            <div className="mt-4 pt-4 border-t border-[var(--color-border)] space-y-2.5 text-xs text-[var(--color-text-secondary)]">
              <p className="font-semibold text-[var(--color-text)]">
                Admin access is environment-protected for security:
              </p>
              <p>
                <strong>Option 1 (Email Allowlist):</strong> Sign in via your regular Settlevo owner
                account listed in <code className="font-mono">PLATFORM_ADMIN_EMAILS</code>, then
                visit <code className="font-mono">/admin</code>.{" "}
                <Link href="/forgot-password" className="text-[var(--color-primary)] font-semibold hover:underline">
                  Reset workspace password →
                </Link>
              </p>
              <p>
                <strong>Option 2 (Rotate Env Credentials):</strong> Update{" "}
                <code className="font-mono">PLATFORM_ADMIN_USERNAME</code> and{" "}
                <code className="font-mono">PLATFORM_ADMIN_PASSWORD_HASH</code> in{" "}
                <code className="font-mono">.env.local</code> / Vercel Env Vars using:
              </p>
              <pre className="p-2.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border)] text-[10.5px] font-mono overflow-x-auto text-[var(--color-text)]">
                {`node -e "require('bcryptjs').hash('NEW_PASSWORD',12).then(h=>console.log(Buffer.from(h).toString('base64')))"`}
              </pre>
            </div>
          )}
        </div>

        <div className="flex items-center justify-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text)] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Business Workspace Sign-In</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
