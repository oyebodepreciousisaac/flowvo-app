import React, { useId } from "react";

export interface SettlevoLogoProps {
  /**
   * "icon" - Just the Breakout Seal mark (default)
   * "full" - The mark + "Settlevo" wordmark
   * "wordmark" - Only the "Settlevo" wordmark
   */
  variant?: "icon" | "full" | "wordmark";
  /** Pixel height / width for the icon */
  size?: number;
  /** Custom className for the wrapper */
  className?: string;
  /** Whether to show the subtitle under the wordmark */
  showSubtitle?: boolean;
  /** Color theme override ("light" = dark text, "dark" = white text, "auto" = follows CSS theme) */
  theme?: "light" | "dark" | "auto";
  /**
   * Mark surface finish override (see docs/BRANDING.md):
   * - "auto": uses light/dark CSS tokens (or follows `theme` prop)
   * - "light": rich emerald tip (#059669) for white/yellow/light backgrounds
   * - "dark": luminous mint tip (#A7F3D0) for black/dark/teal backgrounds
   * - "mono-dark": 1-color solid #111827 knockout stamp
   * - "mono-light": 1-color solid #FFFFFF knockout stamp
   */
  finish?: "auto" | "light" | "dark" | "mono-dark" | "mono-light";
}

/**
 * Settlevo Brand Identity Vector Logo ("Breakout Seal", locked in docs/BRANDING.md)
 * Represents verified financial settlement and forward operational velocity.
 */
export function SettlevoLogo({
  variant = "icon",
  size = 32,
  className = "",
  showSubtitle = false,
  theme = "auto",
  finish = "auto",
}: SettlevoLogoProps) {
  const id = useId().replace(/:/g, "");
  const gradBg = `settlevo-seal-bg-${id}`;
  const gradChk = `settlevo-seal-chk-${id}`;
  const maskId = `settlevo-seal-mask-${id}`;
  const monoMaskId = `settlevo-seal-mono-${id}`;

  const resolvedFinish =
    finish !== "auto"
      ? finish
      : theme === "light"
      ? "light"
      : theme === "dark"
      ? "dark"
      : "auto";

  const textColorClass =
    theme === "light"
      ? "text-[#1A1D1A]"
      : theme === "dark"
      ? "text-white"
      : "text-[var(--color-text)]";

  const subtitleColorClass =
    theme === "light"
      ? "text-[#5C6662]"
      : theme === "dark"
      ? "text-neutral-400"
      : "text-[var(--color-text-muted)]";

  const renderIcon = (iconSize: number) => {
    if (resolvedFinish === "mono-dark" || resolvedFinish === "mono-light") {
      const ink = resolvedFinish === "mono-dark" ? "#111827" : "#FFFFFF";
      return (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 48 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="shrink-0 select-none"
          aria-label="Settlevo Icon"
        >
          <defs>
            <mask id={monoMaskId}>
              <rect x="0" y="0" width="48" height="48" fill="white" />
              <path
                d="M29.5 13.5H20C16.8 13.5 14.5 15.5 14.5 18.1C14.5 20.7 16.8 22.5 20 22.5H23.5"
                stroke="black"
                strokeWidth="4.2"
                strokeLinecap="round"
              />
              <path
                d="M14.5 28L21.5 34.7L43.5 10.3"
                stroke="black"
                strokeWidth="8.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </mask>
          </defs>
          <rect
            x="4"
            y="5"
            width="38"
            height="38"
            rx="11"
            fill={ink}
            mask={`url(#${monoMaskId})`}
          />
          <path
            d="M14.5 28L21.5 34.7L43.5 10.3"
            stroke={ink}
            strokeWidth="4.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    }

    const chkEndStyle =
      resolvedFinish === "light"
        ? { stopColor: "#059669" }
        : resolvedFinish === "dark"
        ? { stopColor: "#A7F3D0" }
        : { stopColor: "var(--settlevo-chk-end, #059669)" };

    const rimOpacityStyle =
      resolvedFinish === "light"
        ? { strokeOpacity: 0 }
        : resolvedFinish === "dark"
        ? { strokeOpacity: 0.45 }
        : {
            strokeOpacity: "var(--settlevo-rim-opacity, 0)" as unknown as number,
          };

    return (
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 select-none"
        aria-label="Settlevo Icon"
      >
        <defs>
          <linearGradient
            id={gradBg}
            x1="4"
            y1="5"
            x2="42"
            y2="43"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#1E7A6A" />
            <stop offset="100%" stopColor="#083830" />
          </linearGradient>

          <linearGradient
            id={gradChk}
            x1="14.5"
            y1="34.7"
            x2="43.5"
            y2="10.3"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#34D399" />
            <stop offset="100%" style={chkEndStyle} />
          </linearGradient>

          <mask id={maskId}>
            <rect x="0" y="0" width="48" height="48" fill="white" />
            <path
              d="M37.2 17.3L46 7.5"
              stroke="black"
              strokeWidth="8.2"
              strokeLinecap="round"
            />
          </mask>
        </defs>

        {/* Breakout Seal Base */}
        <g mask={`url(#${maskId})`}>
          <rect
            x="4"
            y="5"
            width="38"
            height="38"
            rx="11"
            fill={`url(#${gradBg})`}
          />
          <rect
            x="4.7"
            y="5.7"
            width="36.6"
            height="36.6"
            rx="10.3"
            stroke="#34D399"
            strokeWidth="1.2"
            style={rimOpacityStyle}
          />
        </g>

        {/* Upper "S" Hook */}
        <path
          d="M29.5 13.5H20C16.8 13.5 14.5 15.5 14.5 18.1C14.5 20.7 16.8 22.5 20 22.5H23.5"
          stroke="#FFFFFF"
          strokeWidth="4.1"
          strokeLinecap="round"
        />

        {/* Escaping Settlement Checkmark */}
        <path
          d="M14.5 28L21.5 34.7L43.5 10.3"
          stroke={`url(#${gradChk})`}
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  };

  if (variant === "icon") {
    return (
      <div className={`inline-flex items-center justify-center ${className}`}>
        {renderIcon(size)}
      </div>
    );
  }

  if (variant === "wordmark") {
    return (
      <div className={`inline-flex flex-col ${className}`}>
        <span
          className={`font-bold tracking-tight text-xl leading-none ${textColorClass}`}
          style={{ letterSpacing: "-0.035em" }}
        >
          Settlevo
        </span>
        {showSubtitle && (
          <span
            className={`text-[11px] font-medium tracking-normal mt-1 ${subtitleColorClass}`}
          >
            Keep Every Job and Payment on Track.
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      {renderIcon(size)}
      <div className="flex flex-col min-w-0">
        <span
          className={`font-bold tracking-tight text-xl leading-none ${textColorClass}`}
          style={{ letterSpacing: "-0.035em" }}
        >
          Settlevo
        </span>
        {showSubtitle && (
          <span
            className={`text-[11px] font-medium tracking-normal mt-0.5 ${subtitleColorClass}`}
          >
            Keep Every Job and Payment on Track.
          </span>
        )}
      </div>
    </div>
  );
}

export default SettlevoLogo;
