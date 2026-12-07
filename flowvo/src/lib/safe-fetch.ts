"use client";

export interface SafeFetchJsonResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T | null;
  errorMessage: string | null;
  isTimeout: boolean;
  isNetworkError: boolean;
}

const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Browser fetch wrapper that enforces an upper-bound timeout on slow/hung mobile
 * networks and safely handles non-JSON gateway errors (e.g., 413, 502, 504 HTML/text).
 */
export async function safeFetchJson<T = Record<string, unknown>>(
  input: RequestInfo | URL,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<SafeFetchJsonResult<T>> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: externalSignal, ...fetchInit } = init;
  const controller = new AbortController();
  let timedOut = false;

  const timer =
    typeof window !== "undefined"
      ? window.setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : undefined;

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  try {
    const res = await fetch(input, { ...fetchInit, signal: controller.signal });
    const rawText = await res.text();
    let parsed: T | null = null;

    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as T;
      } catch {
        parsed = null;
      }
    }

    if (!res.ok) {
      const apiError =
        parsed &&
        typeof parsed === "object" &&
        "error" in parsed &&
        typeof (parsed as { error?: unknown }).error === "string"
          ? (parsed as { error: string }).error
          : null;

      const fallbackMessage =
        res.status === 413
          ? "Uploaded file is too large. Please choose a smaller image (under 2 MB)."
          : res.status === 429
            ? "Too many requests. Please wait a moment and try again."
            : res.status >= 500
              ? "Server is temporarily busy. Please try again in a moment."
              : `Request failed (${res.status}).`;

      return {
        ok: false,
        status: res.status,
        data: parsed,
        errorMessage: apiError || fallbackMessage,
        isTimeout: false,
        isNetworkError: false,
      };
    }

    return {
      ok: true,
      status: res.status,
      data: parsed,
      errorMessage: null,
      isTimeout: false,
      isNetworkError: false,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      errorMessage: timedOut
        ? "Your network connection seems slow or stalled. Please try again."
        : "Unable to connect. Check your internet connection and try again.",
      isTimeout: timedOut,
      isNetworkError: true,
    };
  } finally {
    if (timer !== undefined && typeof window !== "undefined") {
      window.clearTimeout(timer);
    }
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

const ALLOWED_RECEIPT_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
]);

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read selected file."));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Invalid image file."));
    img.src = src;
  });
}

/**
 * Validates receipt image type & size on the client before upload, automatically
 * downscaling large smartphone photos (> maxBytes) when canvas compression is available.
 */
export async function prepareReceiptImageDataUrl(
  file: File,
  maxBytes = 1_800_000
): Promise<{ dataUrl: string; error?: undefined } | { dataUrl?: undefined; error: string }> {
  const mime = (file.type || "").toLowerCase();
  if (!ALLOWED_RECEIPT_MIME_TYPES.has(mime)) {
    return { error: "Please upload a PNG, JPG, or WebP screenshot of your receipt." };
  }

  // Hard cap on absurdly huge source files before reading into memory
  if (file.size > 15 * 1024 * 1024) {
    return { error: "Receipt image is too large (over 15 MB). Please pick a smaller screenshot." };
  }

  try {
    const rawDataUrl = await readFileAsDataUrl(file);
    const approxBytes = Math.ceil((rawDataUrl.length * 3) / 4);
    if (file.size <= maxBytes && approxBytes <= maxBytes) {
      return { dataUrl: rawDataUrl };
    }

    // Attempt client-side resize + JPEG compression for oversized phone camera photos
    if (typeof document !== "undefined") {
      const img = await loadImageElement(rawDataUrl);
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round((img.width || 1) * scale));
      canvas.height = Math.max(1, Math.round((img.height || 1) * scale));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        for (const quality of [0.82, 0.65, 0.5]) {
          const compressed = canvas.toDataURL("image/jpeg", quality);
          const compressedBytes = Math.ceil((compressed.length * 3) / 4);
          if (compressedBytes <= maxBytes) {
            return { dataUrl: compressed };
          }
        }
      }
    }

    return { error: "Receipt image exceeds 2 MB even after compression. Please upload a cropped screenshot." };
  } catch {
    return { error: "Unable to read the selected image. Please try another PNG or JPG file." };
  }
}
