"use client";

import React, { useState } from "react";
import type { ReportSeriesPoint } from "@/lib/business-reports";
import { getCurrencySymbol } from "@/lib/currency";

interface RevenueLineChartProps {
  series: ReportSeriesPoint[];
  currency: string;
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  return points.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
}

function formatCompactAxis(smallestUnit: number, symbol: string): string {
  const val = smallestUnit / 100;
  if (val >= 1_000_000) return `${symbol}${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `${symbol}${Math.round(val / 1_000)}k`;
  return `${symbol}${Math.round(val)}`;
}

export function RevenueLineChart({ series, currency }: RevenueLineChartProps) {
  const [selectedIndex, setSelectedIndex] = useState<number>(Math.max(0, series.length - 1));
  const symbol = getCurrencySymbol(currency);

  const width = 640;
  const height = 220;
  const padLeft = 56;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;

  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const maxRaw = Math.max(
    10000, // minimum 100.00 scale so flat zero charts stay balanced
    ...series.map((s) => Math.max(s.paidAmount, s.quotedAmount))
  );
  const yMax = Math.ceil((maxRaw * 1.15) / 100) * 100;

  const count = series.length;
  const xAt = (idx: number) =>
    count <= 1 ? padLeft + plotWidth / 2 : padLeft + (idx / (count - 1)) * plotWidth;
  const yAt = (val: number) =>
    padTop + plotHeight - (Math.max(0, val) / yMax) * plotHeight;

  const paidPoints = series.map((pt, idx) => ({ x: xAt(idx), y: yAt(pt.paidAmount) }));
  const quotedPoints = series.map((pt, idx) => ({ x: xAt(idx), y: yAt(pt.quotedAmount) }));

  const paidPath = buildSmoothPath(paidPoints);
  const quotedPath = buildSmoothPath(quotedPoints);
  const areaPath =
    paidPoints.length > 1
      ? `${paidPath} L ${paidPoints[paidPoints.length - 1].x.toFixed(1)} ${(padTop + plotHeight).toFixed(1)} L ${paidPoints[0].x.toFixed(1)} ${(padTop + plotHeight).toFixed(1)} Z`
      : "";

  const activePoint = series[Math.min(selectedIndex, series.length - 1)];

  return (
    <div className="space-y-3">
      {/* Legend + Active Point Readout */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-text)]">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
            Money Paid
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--color-text-secondary)]">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            Quotes Sent
          </span>
        </div>
        {activePoint && (
          <div className="px-3 py-1.5 rounded-lg bg-[var(--color-surface-muted)] border border-[var(--color-border)] text-xs flex flex-wrap items-center gap-3">
            <span className="font-bold text-[var(--color-text)]">{activePoint.label}:</span>
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
              Paid {activePoint.paidFormatted}
            </span>
            <span className="text-[var(--color-text-secondary)]">
              Quoted {activePoint.quotedFormatted}
            </span>
          </div>
        )}
      </div>

      {/* Responsive SVG Line Chart */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[340px] h-auto select-none"
          role="img"
          aria-label="Revenue and quoted amounts line chart"
        >
          <defs>
            <linearGradient id="settlevoPaidArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0D5C4E" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0D5C4E" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines + Y Labels */}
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
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[var(--color-text-muted)] text-[10px] font-mono"
                >
                  {formatCompactAxis(val, symbol)}
                </text>
              </g>
            );
          })}

          {/* Paid Area & Line */}
          {areaPath && <path d={areaPath} fill="url(#settlevoPaidArea)" />}
          {quotedPath && (
            <path
              d={quotedPath}
              fill="none"
              stroke="#D97706"
              strokeWidth="2"
              strokeDasharray="4 4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {paidPath && (
            <path
              d={paidPath}
              fill="none"
              stroke="#0D5C4E"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Interactive Data Dots & X Axis Labels */}
          {series.map((pt, idx) => {
            const px = paidPoints[idx].x;
            const py = paidPoints[idx].y;
            const qy = quotedPoints[idx].y;
            const isSelected = idx === selectedIndex;

            return (
              <g
                key={pt.label}
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => setSelectedIndex(idx)}
                className="cursor-pointer"
              >
                {/* Wider invisible tap target */}
                <rect
                  x={px - 22}
                  y={padTop}
                  width={44}
                  height={plotHeight + 24}
                  fill="transparent"
                />
                {isSelected && (
                  <line
                    x1={px}
                    y1={padTop}
                    x2={px}
                    y2={padTop + plotHeight}
                    stroke="#0D5C4E"
                    strokeOpacity="0.25"
                    strokeWidth="1.5"
                  />
                )}
                <circle
                  cx={px}
                  cy={qy}
                  r={isSelected ? 4 : 2.5}
                  fill="#D97706"
                />
                <circle
                  cx={px}
                  cy={py}
                  r={isSelected ? 5.5 : 3.5}
                  fill="#0D5C4E"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <text
                  x={px}
                  y={height - 10}
                  textAnchor="middle"
                  className={`text-[10px] ${
                    isSelected
                      ? "fill-[var(--color-text)] font-bold"
                      : "fill-[var(--color-text-muted)]"
                  }`}
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
