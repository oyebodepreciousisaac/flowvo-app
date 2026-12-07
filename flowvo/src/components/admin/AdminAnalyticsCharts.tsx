"use client";

import React, { useState } from "react";
import { BarChart3, Layers, ShieldCheck, TrendingUp } from "lucide-react";
import type { AdminTrendPoint } from "@/lib/admin-telemetry";
import { formatAmount, getCurrencySymbol } from "@/lib/currency";
import { BUSINESS_CATEGORY_CONFIGS, type BusinessCategory } from "@/lib/business-presets";

interface AdminAnalyticsChartsProps {
  trend: AdminTrendPoint[];
  rangeLabel: string;
  funnel: {
    leads: number;
    quotes: number;
    jobs: number;
    invoices: number;
    paidInvoices: number;
  };
  categories: Array<{ category: string; count: number }>;
  setupReadiness: {
    totalBusinesses: number;
    paymentReadyCount: number;
    onlineGatewayCount: number;
    activeOperatingCount: number;
  };
}

type ChartMetric = "revenue" | "activity";

function buildPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  return points
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");
}

function formatCompactMoney(minorUnit: number, symbol: string): string {
  const val = minorUnit / 100;
  if (val >= 1_000_000) return `${symbol}${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${symbol}${Math.round(val / 1_000)}k`;
  return `${symbol}${Math.round(val)}`;
}

export function AdminAnalyticsCharts({
  trend,
  rangeLabel,
  funnel,
  categories,
  setupReadiness,
}: AdminAnalyticsChartsProps) {
  const [metric, setMetric] = useState<ChartMetric>("revenue");
  const [activeIndex, setActiveIndex] = useState<number>(Math.max(0, trend.length - 1));

  const safeIndex = Math.min(activeIndex, Math.max(0, trend.length - 1));
  const activePoint = trend[safeIndex];
  const symbol = getCurrencySymbol("NGN");

  // SVG chart dimensions
  const width = 640;
  const height = 220;
  const padLeft = 58;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const yMax =
    metric === "revenue"
      ? Math.max(
          10000,
          Math.ceil(Math.max(0, ...trend.map((t) => t.paidAmount)) * 1.15)
        )
      : Math.max(
          4,
          Math.ceil(
            Math.max(0, ...trend.map((t) => Math.max(t.signupsCount, t.invoicesCreatedCount))) * 1.2
          )
        );

  const count = trend.length;
  const xAt = (idx: number) =>
    count <= 1 ? padLeft + plotWidth / 2 : padLeft + (idx / (count - 1)) * plotWidth;
  const yAt = (val: number) =>
    padTop + plotHeight - (Math.max(0, val) / yMax) * plotHeight;

  const primaryPoints = trend.map((pt, idx) => ({
    x: xAt(idx),
    y: yAt(metric === "revenue" ? pt.paidAmount : pt.signupsCount),
  }));
  const secondaryPoints = trend.map((pt, idx) => ({
    x: xAt(idx),
    y: yAt(metric === "revenue" ? 0 : pt.invoicesCreatedCount),
  }));

  const primaryPath = buildPath(primaryPoints);
  const secondaryPath = metric === "activity" ? buildPath(secondaryPoints) : "";
  const areaPath =
    primaryPoints.length > 1
      ? `${primaryPath} L ${primaryPoints[primaryPoints.length - 1].x.toFixed(1)} ${(
          padTop + plotHeight
        ).toFixed(1)} L ${primaryPoints[0].x.toFixed(1)} ${(padTop + plotHeight).toFixed(1)} Z`
      : "";

  const labelStep = count > 12 ? Math.ceil(count / 7) : 1;

  const funnelSteps = [
    { label: "Customer Requests", value: funnel.leads, tone: "bg-sky-500" },
    { label: "Quotes Sent / Created", value: funnel.quotes, tone: "bg-indigo-500" },
    { label: "Orders & Jobs", value: funnel.jobs, tone: "bg-amber-500" },
    { label: "Invoices Issued", value: funnel.invoices, tone: "bg-teal-500" },
    { label: "Invoices Paid", value: funnel.paidInvoices, tone: "bg-emerald-600" },
  ];
  const maxFunnel = Math.max(1, ...funnelSteps.map((s) => s.value));

  const readyPct =
    setupReadiness.totalBusinesses > 0
      ? Math.round((setupReadiness.paymentReadyCount / setupReadiness.totalBusinesses) * 100)
      : 0;
  const activePct =
    setupReadiness.totalBusinesses > 0
      ? Math.round((setupReadiness.activeOperatingCount / setupReadiness.totalBusinesses) * 100)
      : 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* Left 7 cols: Interactive Time-Series Chart */}
      <section className="xl:col-span-7 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--color-success)]" />
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Platform Growth &amp; Payment Volume
              </h2>
            </div>
            <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
              Window: <span className="font-semibold text-[var(--color-text-secondary)]">{rangeLabel}</span>
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-0.5 self-start">
            <button
              type="button"
              onClick={() => setMetric("revenue")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                metric === "revenue"
                  ? "bg-[var(--color-primary)] text-white shadow-2xs"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              Paid Volume
            </button>
            <button
              type="button"
              onClick={() => setMetric("activity")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                metric === "activity"
                  ? "bg-[var(--color-primary)] text-white shadow-2xs"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text)]"
              }`}
            >
              Signups &amp; Invoices
            </button>
          </div>
        </div>

        {/* Active bucket readout */}
        {activePoint && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)] text-xs">
            <span className="font-bold text-[var(--color-text)]">{activePoint.label}</span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                Paid: {formatAmount(activePoint.paidAmount, "NGN")} ({activePoint.paidInvoicesCount})
              </span>
              <span className="text-[var(--color-text-secondary)]">
                Signups: <strong className="text-[var(--color-text)]">{activePoint.signupsCount}</strong>
              </span>
              <span className="text-[var(--color-text-secondary)]">
                Invoices: <strong className="text-[var(--color-text)]">{activePoint.invoicesCreatedCount}</strong>
              </span>
            </div>
          </div>
        )}

        {/* Responsive SVG Chart */}
        {trend.length === 0 ? (
          <div className="h-44 flex items-center justify-center text-xs text-[var(--color-text-muted)] border border-dashed border-[var(--color-border)] rounded-xl">
            No timeline points in this date range.
          </div>
        ) : (
          <div className="w-full">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto select-none"
              role="img"
              aria-label="Settlevo platform volume and growth trend chart"
            >
              <defs>
                <linearGradient id="adminChartArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 0.5, 1].map((ratio) => {
                const val = yMax * ratio;
                const y = yAt(val);
                return (
                  <g key={ratio}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="currentColor"
                      className="text-[var(--color-border)]"
                      strokeDasharray={ratio === 0 ? undefined : "3 4"}
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fontSize="10"
                      fill="currentColor"
                      className="text-[var(--color-text-muted)] font-mono"
                    >
                      {metric === "revenue" ? formatCompactMoney(val, symbol) : Math.round(val)}
                    </text>
                  </g>
                );
              })}

              {areaPath && <path d={areaPath} fill="url(#adminChartArea)" />}

              {secondaryPath && (
                <path
                  d={secondaryPath}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                  strokeLinecap="round"
                />
              )}

              {primaryPath && (
                <path
                  d={primaryPath}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {trend.map((pt, idx) => {
                const px = xAt(idx);
                const py = yAt(metric === "revenue" ? pt.paidAmount : pt.signupsCount);
                const isSelected = idx === safeIndex;
                const showLabel = idx % labelStep === 0 || idx === trend.length - 1;

                return (
                  <g
                    key={pt.key}
                    onClick={() => setActiveIndex(idx)}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={px - Math.max(12, plotWidth / Math.max(1, count) / 2)}
                      y={padTop}
                      width={Math.max(24, plotWidth / Math.max(1, count))}
                      height={plotHeight + 18}
                      fill="transparent"
                    />
                    {isSelected && (
                      <line
                        x1={px}
                        y1={padTop}
                        x2={px}
                        y2={padTop + plotHeight}
                        stroke="currentColor"
                        className="text-[var(--color-border-strong)]"
                        strokeDasharray="2 3"
                        strokeWidth="1"
                      />
                    )}
                    <circle
                      cx={px}
                      cy={py}
                      r={isSelected ? 5 : 3}
                      fill="#10b981"
                      stroke="var(--color-surface)"
                      strokeWidth="2"
                    />
                    {showLabel && (
                      <text
                        x={px}
                        y={height - 10}
                        textAnchor="middle"
                        fontSize="10"
                        fill="currentColor"
                        className={
                          isSelected
                            ? "text-[var(--color-text)] font-semibold"
                            : "text-[var(--color-text-muted)]"
                        }
                      >
                        {pt.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--color-text-secondary)] pt-1">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-text)]">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                {metric === "revenue" ? "Paid Revenue (NGN equiv.)" : "New Businesses Joined"}
              </span>
              {metric === "activity" && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                  Invoices Created
                </span>
              )}
              <span className="text-[var(--color-text-muted)] ml-auto">
                Tap or hover points to inspect period
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Right 5 cols: Operations Funnel & Platform Health */}
      <section className="xl:col-span-5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col justify-between space-y-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--color-success)]" />
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                End-to-End Funnel
              </h2>
            </div>
            <span className="text-[11px] text-[var(--color-text-muted)]">{rangeLabel}</span>
          </div>

          <div className="space-y-2.5">
            {funnelSteps.map((step) => {
              const pct = step.value === 0 ? 0 : Math.max(6, Math.round((step.value / maxFunnel) * 100));
              return (
                <div key={step.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--color-text-secondary)] font-medium">
                      {step.label}
                    </span>
                    <span className="font-mono font-bold text-[var(--color-text)]">
                      {step.value.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--color-surface-muted)] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${step.tone} transition-all`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--color-border)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--color-success)]" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                Onboarding Readiness
              </h3>
            </div>
            <span className="text-xs font-mono font-bold text-[var(--color-text)]">
              {readyPct}% bank ready
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)]">
              <p className="text-[11px] text-[var(--color-text-muted)]">Payment Configured</p>
              <p className="text-sm font-bold text-[var(--color-text)] mt-0.5">
                {setupReadiness.paymentReadyCount} / {setupReadiness.totalBusinesses}
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)]">
              <p className="text-[11px] text-[var(--color-text-muted)]">Active Operators</p>
              <p className="text-sm font-bold text-[var(--color-text)] mt-0.5">
                {setupReadiness.activeOperatingCount} ({activePct}%)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {categories.map((item) => {
              const label =
                BUSINESS_CATEGORY_CONFIGS[item.category as BusinessCategory]?.shortName ??
                item.category;
              return (
                <span
                  key={item.category}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--color-surface-muted)] border border-[var(--color-border)] text-[11px] font-medium text-[var(--color-text-secondary)]"
                >
                  <Layers className="w-3 h-3 text-[var(--color-text-muted)]" />
                  <span>{label}</span>
                  <strong className="text-[var(--color-text)] font-mono">{item.count}</strong>
                </span>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
