"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { CopyButton } from "@/app/(app)/leads/CopyButton";
import {
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Building2,
  CreditCard,
  Globe2,
  Loader2,
  Landmark,
  ChevronDown,
  UploadCloud,
  Trash2,
  Tags,
  Plus,
  Bell,
} from "lucide-react";
import { SUPPORTED_COUNTRIES, SUPPORTED_CURRENCIES, formatAmount } from "@/lib/currency";
import { cleanNotesText } from "@/lib/bank-details";
import {
  BUSINESS_CATEGORY_CONFIGS,
  STARTER_PACKS,
  normalizeBillingMode,
  parseServicePresets,
  type BusinessCategory,
  type BillingMode,
  type ServicePreset,
  type StarterPackKey,
} from "@/lib/business-presets";

export type SectionKey = "identity" | "catalog" | "payments" | "booking" | "automation";

interface BusinessProfileFormProps {
  appOrigin?: string;
  activeSection?: SectionKey;
  initialBusiness: {
    name: string;
    slug: string;
    email: string;
    phone?: string | null;
    address?: string | null;
    logoUrl?: string | null;
    notificationPhone?: string | null;
    country?: string;
    currency?: string;
    paymentGateway?: string;
    paystackPublicKey?: string | null;
    hasPaystackSecret?: boolean;
    stripePublishableKey?: string | null;
    hasStripeSecret?: boolean;
    paymentsEnabled?: boolean;
    paymentDetails?: string | null;
    googleReviewUrl?: string | null;
    quoteFollowUpDelayDays?: number;
    reviewReminderDelayDays?: number;
    paystackSubaccountCode?: string | null;
    bankName?: string | null;
    bankCode?: string | null;
    bankAccountNumber?: string | null;
    bankAccountName?: string | null;
    businessCategory?: string;
    workLabel?: string;
    defaultBillingMode?: string;
    defaultDepositPercent?: number | null;
    servicePresets?: string | null;
  };
}

function parsePence(val: string): number {
  const clean = val.replace(/[^0-9.]/g, "");
  const num = parseFloat(clean);
  if (isNaN(num) || num < 0) return 0;
  return Math.round(num * 100);
}

export function BusinessProfileForm({
  initialBusiness,
  appOrigin = "",
  activeSection,
}: BusinessProfileFormProps) {
  const router = useRouter();

  // Compartment accordion state when rendered as multi-section view;
  // when activeSection is set on dedicated sub-pages, only that section renders directly expanded.
  const [openSection, setOpenSection] = useState<SectionKey | null>(activeSection ?? "identity");

  const isSectionVisible = (key: SectionKey) => !activeSection || activeSection === key;
  const isSectionOpen = (key: SectionKey) =>
    activeSection ? activeSection === key : openSection === key;

  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash.replace("#", "") as SectionKey | "logo";
      if (hash === "logo") {
        setOpenSection("identity");
      } else if (["identity", "catalog", "payments", "booking", "automation"].includes(hash)) {
        setOpenSection(hash as SectionKey);
      }
    };
    const timerId = window.setTimeout(syncFromHash, 0);
    window.addEventListener("hashchange", syncFromHash);
    return () => {
      window.clearTimeout(timerId);
      window.removeEventListener("hashchange", syncFromHash);
    };
  }, []);

  function toggleSection(key: SectionKey) {
    setOpenSection((prev) => (prev === key ? null : key));
  }

  // Basic Details & Workspace Profile
  const [name, setName] = useState(initialBusiness.name);
  const [email, setEmail] = useState(initialBusiness.email);
  const [phone, setPhone] = useState(initialBusiness.phone || "");
  const [address, setAddress] = useState(initialBusiness.address || "");
  const [logoUrl, setLogoUrl] = useState(initialBusiness.logoUrl || "");
  const [notificationPhone, setNotificationPhone] = useState(
    initialBusiness.notificationPhone || ""
  );

  const initialCat = (initialBusiness.businessCategory || "GENERAL") as BusinessCategory;
  const [businessCategory, setBusinessCategory] = useState<BusinessCategory>(
    BUSINESS_CATEGORY_CONFIGS[initialCat] ? initialCat : "GENERAL"
  );
  const [workLabel, setWorkLabel] = useState(initialBusiness.workLabel || "Orders & Jobs");
  const [defaultBillingMode, setDefaultBillingMode] = useState<BillingMode>(
    normalizeBillingMode(initialBusiness.defaultBillingMode)
  );
  const [defaultDepositPercentStr, setDefaultDepositPercentStr] = useState<string>(
    initialBusiness.defaultDepositPercent &&
      initialBusiness.defaultDepositPercent >= 1 &&
      initialBusiness.defaultDepositPercent <= 99
      ? String(initialBusiness.defaultDepositPercent)
      : ""
  );

  // Catalog Presets State
  const [presets, setPresets] = useState<
    Array<{ id: string; label: string; description: string; priceStr: string; unitPricePence: number }>
  >(() =>
    parseServicePresets(initialBusiness.servicePresets, initialBusiness.businessCategory).map(
      (p) => ({
        id: p.id,
        label: p.label,
        description: p.description,
        unitPricePence: p.unitPricePence,
        priceStr: p.unitPricePence ? (p.unitPricePence / 100).toString() : "0",
      })
    )
  );

  // Direct Logo File Upload + Auto-Save
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoUploadError, setLogoUploadError] = useState<string | null>(null);
  const [logoUploadSuccess, setLogoUploadSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const persistLogo = async (nextLogoUrl: string) => {
    const safeName = name.trim() || initialBusiness.name;
    const safeEmail = email.trim() || initialBusiness.email;
    if (safeName.length < 2 || !safeEmail.includes("@")) {
      setLogoUploadSuccess("Logo ready — complete Business Name & Email and tap Save Changes.");
      return;
    }

    try {
      const res = await fetch("/api/business/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: safeName,
          email: safeEmail,
          logoUrl: nextLogoUrl.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLogoUploadError(data.fields?.logoUrl?.[0] || data.error || "Could not save logo.");
        return;
      }
      setLogoUploadSuccess(
        nextLogoUrl
          ? "Logo saved — live across your workspace, quotes, and invoices."
          : "Logo removed."
      );
      router.refresh();
    } catch {
      setLogoUploadSuccess("Logo ready — tap Save Changes below to apply.");
    }
  };

  const processLogoFile = (file: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setLogoUploadError("Please select an image file (PNG, JPG, or WebP).");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setLogoUploadError("Please select an image smaller than 8MB.");
      return;
    }

    setLogoUploading(true);
    setLogoUploadError(null);
    setLogoUploadSuccess(null);

    if (file.type === "image/svg+xml") {
      setLogoUploadError("Please upload a PNG, JPG, or WebP logo image (SVG is blocked for security).");
      setLogoUploading(false);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = async () => {
        const maxDim = 500;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        let dataUrl: string;
        if (!ctx) {
          dataUrl = e.target?.result as string;
        } else {
          ctx.drawImage(img, 0, 0, width, height);
          dataUrl = canvas.toDataURL("image/webp", 0.92);
          if (!dataUrl.startsWith("data:image/webp")) {
            dataUrl = canvas.toDataURL("image/png");
          }
        }
        setLogoUrl(dataUrl);
        await persistLogo(dataUrl);
        setLogoUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      };
      img.onerror = () => {
        setLogoUploadError("Could not process image.");
        setLogoUploading(false);
        if (fileInputRef.current) fileInputRef.current.value = "";
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveLogo = async () => {
    setLogoUploading(true);
    setLogoUploadError(null);
    setLogoUploadSuccess(null);
    setLogoUrl("");
    await persistLogo("");
    setLogoUploading(false);
  };

  // Payments & Bank Details
  const [country, setCountry] = useState(initialBusiness.country || "NG");
  const [currency, setCurrency] = useState(initialBusiness.currency || "NGN");
  const [paymentGateway, setPaymentGateway] = useState(initialBusiness.paymentGateway || "MANUAL");
  const [enableOnlineCards, setEnableOnlineCards] = useState(
    (initialBusiness.paymentGateway === "PAYSTACK" || initialBusiness.paymentGateway === "STRIPE") &&
      (initialBusiness.paymentsEnabled ?? false)
  );
  const [paystackSubaccountCode, setPaystackSubaccountCode] = useState(
    initialBusiness.paystackSubaccountCode || ""
  );

  let initialBankNotes = "";
  let initialParsedBank: Record<string, string> = {};
  try {
    if (initialBusiness.paymentDetails && initialBusiness.paymentDetails.startsWith("{")) {
      initialParsedBank = JSON.parse(initialBusiness.paymentDetails);
      initialBankNotes = cleanNotesText(initialParsedBank.notes || "") || "";
    } else if (initialBusiness.paymentDetails) {
      initialBankNotes = cleanNotesText(initialBusiness.paymentDetails) || "";
    }
  } catch {
    initialBankNotes = cleanNotesText(initialBusiness.paymentDetails) || "";
  }

  const [bankCode, setBankCode] = useState(
    initialBusiness.bankCode || initialParsedBank.bankCode || ""
  );
  const [bankName, setBankName] = useState(
    initialBusiness.bankName || initialParsedBank.bankName || ""
  );
  const [bankAccountNumber, setBankAccountNumber] = useState(
    initialBusiness.bankAccountNumber || initialParsedBank.accountNumber || ""
  );
  const [bankAccountName, setBankAccountName] = useState(
    initialBusiness.bankAccountName || initialParsedBank.accountName || ""
  );
  const [paymentNotes, setPaymentNotes] = useState(initialBankNotes);
  const [isCustomBank, setIsCustomBank] = useState(
    Boolean(
      (initialBusiness.bankName || initialParsedBank.bankName) &&
        !["058", "057", "044", "011", "033", "50211", "50515", "999992", "999991", "070", "221", "232", "035"].includes(
          initialBusiness.bankCode || ""
        )
    )
  );

  const [banksList, setBanksList] = useState<Array<{ name: string; code: string }>>([
    { name: "Guaranty Trust Bank", code: "058" },
    { name: "Zenith Bank", code: "057" },
    { name: "Access Bank", code: "044" },
    { name: "First Bank of Nigeria", code: "011" },
    { name: "United Bank For Africa", code: "033" },
    { name: "Kuda Bank", code: "50211" },
    { name: "Moniepoint MFB", code: "50515" },
    { name: "OPay Digital Services (Paycom)", code: "999992" },
    { name: "PalmPay", code: "999991" },
    { name: "Fidelity Bank", code: "070" },
    { name: "Stanbic IBTC Bank", code: "221" },
    { name: "Sterling Bank", code: "232" },
    { name: "Wema Bank", code: "035" },
  ]);
  const [isResolvingAccount, setIsResolvingAccount] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [isActivatingSubaccount, setIsActivatingSubaccount] = useState(false);
  const [subaccountSuccessMsg, setSubaccountSuccessMsg] = useState<string | null>(null);
  const [showAdvancedKeys, setShowAdvancedKeys] = useState(false);

  const [paystackPublicKey, setPaystackPublicKey] = useState(initialBusiness.paystackPublicKey || "");
  const [paystackSecretKey, setPaystackSecretKey] = useState("");
  const [hasPaystackSecret, setHasPaystackSecret] = useState(
    initialBusiness.hasPaystackSecret ?? false
  );
  const [stripePublishableKey, setStripePublishableKey] = useState(
    initialBusiness.stripePublishableKey || ""
  );
  const [stripeSecretKey, setStripeSecretKey] = useState("");
  const [hasStripeSecret, setHasStripeSecret] = useState(initialBusiness.hasStripeSecret ?? false);
  const [isTestingKey, setIsTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{ gateway: string; valid: boolean; error?: string } | null>(
    null
  );

  // Automation & Reviews
  const [googleReviewUrl, setGoogleReviewUrl] = useState(initialBusiness.googleReviewUrl || "");
  const [quoteFollowUpDelayDays, setQuoteFollowUpDelayDays] = useState(
    initialBusiness.quoteFollowUpDelayDays ?? 3
  );
  const [reviewReminderDelayDays, setReviewReminderDelayDays] = useState(
    initialBusiness.reviewReminderDelayDays ?? 4
  );

  // Slug rename
  const [slugRenameOpen, setSlugRenameOpen] = useState(false);
  const [newSlug, setNewSlug] = useState(initialBusiness.slug);
  const [slugError, setSlugError] = useState<string | null>(null);
  const [isRenamingSlug, setIsRenamingSlug] = useState(false);

  // Form Submission
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const enquiryPath = `/enquiry/${initialBusiness.slug}`;
  const fullEnquiryUrl = appOrigin ? `${appOrigin}${enquiryPath}` : enquiryPath;
  const currencySymbol = SUPPORTED_CURRENCIES[currency]?.symbol || currency;
  const activeCatConfig = BUSINESS_CATEGORY_CONFIGS[businessCategory];

  useEffect(() => {
    if (country === "NG" || paymentGateway === "PAYSTACK") {
      fetch("/api/banks/nigeria")
        .then((res) => res.json())
        .then((data) => {
          if (data.banks && Array.isArray(data.banks) && data.banks.length > 0) {
            const seen = new Set<string>();
            const unique: { name: string; code: string }[] = [];
            for (const b of data.banks) {
              const c = String(b.code || "").trim();
              if (c && !seen.has(c)) {
                seen.add(c);
                unique.push({ name: String(b.name || "").trim(), code: c });
              }
            }
            setBanksList(unique);
          }
        })
        .catch(() => {});
    }
  }, [country, paymentGateway]);

  function handleCountryChange(newCountryCode: string) {
    setCountry(newCountryCode);
    const countryConfig = SUPPORTED_COUNTRIES.find((c) => c.code === newCountryCode);
    if (countryConfig) {
      setCurrency(countryConfig.defaultCurrency);
      setPaymentGateway(countryConfig.defaultGateway);
      if (countryConfig.defaultGateway !== "MANUAL") {
        setEnableOnlineCards(true);
      }
    }
  }

  function handleSelectCategory(catKey: BusinessCategory) {
    setBusinessCategory(catKey);
    const cfg = BUSINESS_CATEGORY_CONFIGS[catKey];
    setWorkLabel(cfg.defaultWorkLabel);
    setDefaultBillingMode(cfg.defaultBillingMode);
  }

  function handleLoadStarterPresets(packKey?: StarterPackKey) {
    const pack = packKey ? STARTER_PACKS.find((p) => p.key === packKey) : null;
    const sourcePresets = pack
      ? pack.presets
      : BUSINESS_CATEGORY_CONFIGS[businessCategory].starterPresets;
    setPresets(
      sourcePresets.map((p) => ({
        id: `${p.id}-${Date.now()}`,
        label: p.label,
        description: p.description,
        unitPricePence: p.unitPricePence,
        priceStr: (p.unitPricePence / 100).toString(),
      }))
    );
  }

  async function handleResolveAccount(accountNum: string, bCode: string) {
    const cleanNum = accountNum.trim();
    if (cleanNum.length !== 10 || !bCode) return;

    setIsResolvingAccount(true);
    setResolveError(null);
    try {
      const res = await fetch("/api/banks/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountNumber: cleanNum, bankCode: bCode }),
      });
      const data = await res.json();
      if (res.ok && data.accountName) {
        setBankAccountName(data.accountName);
        setResolveError(null);
      } else {
        setResolveError(data.error || "Could not verify bank account.");
      }
    } catch {
      setResolveError("Network error while verifying account.");
    } finally {
      setIsResolvingAccount(false);
    }
  }

  async function handleActivateDirectPayouts() {
    if (!bankAccountNumber || bankAccountNumber.trim().length !== 10 || !bankCode) {
      setResolveError("Enter a valid 10-digit account number and select your bank.");
      return;
    }
    setIsActivatingSubaccount(true);
    setResolveError(null);
    setSubaccountSuccessMsg(null);
    try {
      const res = await fetch("/api/business/subaccount", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bankCode,
          bankName,
          accountNumber: bankAccountNumber.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResolveError(data.error || "Failed to link bank account.");
        return;
      }
      setPaystackSubaccountCode(data.subaccountCode);
      if (data.accountName) setBankAccountName(data.accountName);
      setPaymentGateway("PAYSTACK");
      setEnableOnlineCards(true);
      setSubaccountSuccessMsg(`Bank linked! Direct payouts active (${data.subaccountCode}).`);
      router.refresh();
    } catch {
      setResolveError("Network error linking bank account.");
    } finally {
      setIsActivatingSubaccount(false);
    }
  }

  async function handleTestConnection(gateway: "PAYSTACK" | "STRIPE") {
    const keyToTest = gateway === "PAYSTACK" ? paystackSecretKey : stripeSecretKey;
    setIsTestingKey(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/business/payment-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gateway, secretKey: keyToTest || "PRESERVED" }),
      });
      const data = await res.json();
      setTestResult({ gateway, valid: data.valid, error: data.error });
    } catch {
      setTestResult({ gateway, valid: false, error: "Network error" });
    } finally {
      setIsTestingKey(false);
    }
  }

  async function handleSlugRename() {
    setSlugError(null);
    const trimmed = newSlug.trim().toLowerCase().replace(/\s+/g, "-");
    if (!trimmed || !/^[a-z0-9-]+$/.test(trimmed)) {
      setSlugError("Use only lowercase letters, numbers, and hyphens.");
      return;
    }
    setIsRenamingSlug(true);
    try {
      const res = await fetch("/api/business/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, slug: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSlugError(data.fields?.slug?.[0] || data.error || "Failed to update URL.");
        return;
      }
      setSlugRenameOpen(false);
      setSuccessMsg("Booking URL updated!");
      router.refresh();
    } catch {
      setSlugError("Network error.");
    } finally {
      setIsRenamingSlug(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    const serializedPresets: ServicePreset[] = presets
      .filter((p) => p.label.trim().length > 0)
      .map((p, idx) => ({
        id: p.id || `preset-${idx + 1}`,
        label: p.label.trim().slice(0, 60),
        description: (p.description.trim() || p.label.trim()).slice(0, 200),
        unitPricePence: Math.max(0, Math.round(p.unitPricePence)),
      }));

    const hasAnyBankInfo = Boolean(
      bankAccountNumber.trim() ||
        bankAccountName.trim() ||
        paymentNotes.trim() ||
        (bankName.trim() && bankCode.trim())
    );

    const paymentDetailsJson = hasAnyBankInfo
      ? JSON.stringify({
          bankName: bankName.trim(),
          accountName: bankAccountName.trim(),
          accountNumber: bankAccountNumber.trim(),
          bankCode: bankCode.trim(),
          notes: paymentNotes.trim(),
        })
      : null;

    try {
      const safeName = name.trim() || initialBusiness.name;
      const safeEmail = email.trim() || initialBusiness.email;

      const identityPayload: Record<string, unknown> = {
        phone: phone.trim() || null,
        address: address.trim() || null,
        logoUrl: logoUrl.trim() || null,
        notificationPhone: notificationPhone.trim() || null,
        businessCategory,
        workLabel: workLabel.trim() || "Orders & Jobs",
        defaultBillingMode,
        defaultDepositPercent:
          defaultBillingMode === "SPLIT" && defaultDepositPercentStr.trim()
            ? parseInt(defaultDepositPercentStr.trim(), 10)
            : null,
      };

      const catalogPayload: Record<string, unknown> = {
        servicePresets: serializedPresets,
      };

      const paymentsPayload: Record<string, unknown> = {
        country,
        currency,
        paymentGateway: enableOnlineCards ? paymentGateway : "MANUAL",
        paymentsEnabled: enableOnlineCards,
        bankName: bankName.trim() || null,
        bankCode: bankCode.trim() || null,
        bankAccountNumber: bankAccountNumber.trim() || null,
        bankAccountName: bankAccountName.trim() || null,
        paystackPublicKey: paystackPublicKey.trim() || null,
        stripePublishableKey: stripePublishableKey.trim() || null,
        paymentDetails: paymentDetailsJson,
      };
      if (paystackSecretKey) paymentsPayload.paystackSecretKey = paystackSecretKey.trim();
      if (stripeSecretKey) paymentsPayload.stripeSecretKey = stripeSecretKey.trim();

      // If saving Nigerian Payment Settings with a 10-digit NUBAN and online cards ON,
      // automatically link/refresh the Paystack subaccount when not yet linked.
      let subaccountAutoWarning: string | null = null;
      if (
        (!activeSection || activeSection === "payments") &&
        enableOnlineCards &&
        paymentGateway === "PAYSTACK" &&
        country === "NG" &&
        !paystackSubaccountCode &&
        !paystackSecretKey &&
        !hasPaystackSecret &&
        bankCode.trim() &&
        /^\d{10}$/.test(bankAccountNumber.trim())
      ) {
        try {
          const subRes = await fetch("/api/business/subaccount", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              bankCode: bankCode.trim(),
              bankName: bankName.trim() || "Settlement Bank",
              accountNumber: bankAccountNumber.trim(),
            }),
          });
          const subData = await subRes.json().catch(() => ({}));
          if (subRes.ok && subData.subaccountCode) {
            setPaystackSubaccountCode(subData.subaccountCode);
            if (subData.accountName) {
              setBankAccountName(subData.accountName);
              paymentsPayload.bankAccountName = subData.accountName;
            }
            setSubaccountSuccessMsg(`Bank linked! Direct payouts active (${subData.subaccountCode}).`);
          } else if (subData.error) {
            subaccountAutoWarning = subData.error;
          }
        } catch {
          subaccountAutoWarning = "Bank details saved, but Paystack direct payout linking could not complete right now.";
        }
      }

      const automationPayload: Record<string, unknown> = {
        googleReviewUrl: googleReviewUrl.trim() || null,
        quoteFollowUpDelayDays: Number(quoteFollowUpDelayDays),
        reviewReminderDelayDays: Number(reviewReminderDelayDays),
      };

      let payload: Record<string, unknown> = { name: safeName, email: safeEmail };
      if (!activeSection || activeSection === "identity") {
        payload = { ...payload, ...identityPayload };
      }
      if (!activeSection || activeSection === "catalog") {
        payload = { ...payload, ...catalogPayload };
      }
      if (!activeSection || activeSection === "payments") {
        payload = { ...payload, ...paymentsPayload };
      }
      if (!activeSection || activeSection === "automation") {
        payload = { ...payload, ...automationPayload };
      }

      const res = await fetch("/api/business/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        const fieldError = data.fields?.googleReviewUrl?.[0] || data.fields?.email?.[0];
        setErrorMsg(fieldError || data.error || "Failed to save settings.");
        return;
      }

      setSuccessMsg(
        subaccountAutoWarning
          ? `Settings saved, but Paystack payout linking needs attention: ${subaccountAutoWarning}`
          : "Settings saved successfully."
      );
      if (paystackSecretKey) setHasPaystackSecret(true);
      if (stripeSecretKey) setHasStripeSecret(true);
      setPaystackSecretKey("");
      setStripeSecretKey("");
      router.refresh();
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch {
      setErrorMsg("A network error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {successMsg && (
        <div className="flex items-center gap-2 p-3 text-xs bg-[var(--color-success-bg)] text-[var(--color-primary)] rounded-[var(--radius-md)] border border-[#c1e6de]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 p-3 text-xs bg-[var(--color-error-bg)] text-[var(--color-error)] rounded-[var(--radius-md)] border border-[#f8b4b4]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ── 1. Business Identity & Workspace Type ── */}
      {isSectionVisible("identity") && (
      <div
        id="identity"
        className="bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] shadow-[var(--shadow-card)] overflow-hidden"
      >
        {!activeSection && (
        <button
          type="button"
          onClick={() => toggleSection("identity")}
          className="w-full flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-left hover:bg-[var(--color-surface-muted)]/50 transition-colors cursor-pointer"
          aria-expanded={openSection === "identity"}
        >
          <div className="flex items-center gap-3 min-w-0">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={name}
                className="w-9 h-9 rounded-lg object-contain border border-[var(--color-border)] bg-white p-0.5 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-[var(--color-primary-subtle)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Business Logo, Identity &amp; Type
              </h2>
              <p className="text-xs text-[var(--color-text-muted)] truncate">
                {name} · {logoUrl ? "Logo uploaded" : "Add your logo"} · {activeCatConfig.shortName}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--color-text-muted)] shrink-0 transition-transform ${
              openSection === "identity" ? "rotate-180" : ""
            }`}
          />
        </button>
        )}

        {isSectionOpen("identity") && (
          <div className={`px-4 sm:px-6 pb-6 ${activeSection ? "pt-5" : "pt-4 border-t border-[var(--color-border)]"} space-y-5`}>
            {/* Business Logo Upload (Primary Position) */}
            <div
              id="logo"
              className="p-3.5 sm:p-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)]/40 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                  Your Business Logo
                </label>
                <span className="text-[11px] text-[var(--color-text-muted)]">PNG, JPG, or WebP</span>
              </div>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Appears in your app header and on your public enquiry link, quotes, invoices, and printable receipts.
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) processLogoFile(file);
                }}
              />
              <div className="flex items-center gap-3.5 pt-0.5">
                {logoUrl ? (
                  <img
                    src={logoUrl}
                    alt="Business logo"
                    className="w-14 h-14 rounded-xl object-contain border border-[var(--color-border)] bg-white p-1 shrink-0 shadow-2xs"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-xl bg-[var(--color-primary-subtle)] text-[var(--color-primary)] border border-[var(--color-border)] flex items-center justify-center font-bold text-base shrink-0">
                    {name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={logoUploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[var(--radius-md)] text-xs font-semibold bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>{logoUploading ? "Saving logo..." : logoUrl ? "Change Logo" : "Upload Logo"}</span>
                    </button>
                    {logoUrl && (
                      <button
                        type="button"
                        disabled={logoUploading}
                        onClick={handleRemoveLogo}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-[var(--radius-md)] text-xs font-semibold text-[var(--color-error)] hover:bg-red-50 cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                  {logoUploadSuccess && (
                    <span className="text-[11px] text-emerald-600 font-medium">{logoUploadSuccess}</span>
                  )}
                  {logoUploadError && (
                    <span className="text-[11px] text-[var(--color-error)] font-medium">{logoUploadError}</span>
                  )}
                </div>
              </div>
            </div>

            {/* Business Category Picker */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">
                Business Category
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {Object.values(BUSINESS_CATEGORY_CONFIGS).map((cat) => {
                  const active = businessCategory === cat.key;
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => handleSelectCategory(cat.key)}
                      className={`text-left p-3 rounded-[var(--radius-md)] border transition-all cursor-pointer ${
                        active
                          ? "border-[var(--color-primary)] bg-[var(--color-primary-subtle)] ring-1 ring-[var(--color-primary)]"
                          : "border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)]"
                      }`}
                    >
                      <div className="text-xs font-bold text-[var(--color-text)]">{cat.name}</div>
                      <div className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                        {cat.examples}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Work Navigation Label
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={workLabel}
                  onChange={(e) => setWorkLabel(e.target.value)}
                  placeholder="Orders, Projects, or Jobs"
                  className="w-full h-10 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                />
                <p className="text-[11px] text-[var(--color-text-muted)] mt-1">
                  Label shown in navigation &amp; dashboard (e.g. &ldquo;Orders&rdquo; or &ldquo;Projects&rdquo;).
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Default Payment Timing
                </label>
                <select
                  value={defaultBillingMode}
                  onChange={(e) => setDefaultBillingMode(e.target.value as BillingMode)}
                  className="w-full h-10 px-3 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                >
                  <option value="ON_ACCEPT">Full payment upfront (when accepted)</option>
                  <option value="SPLIT">Deposit + Final Balance (you pick the %)</option>
                  <option value="ON_COMPLETE">Pay after work is finished</option>
                </select>
                {defaultBillingMode === "SPLIT" && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-[11px] text-[var(--color-text-secondary)]">
                      Default deposit %:
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      placeholder="e.g. 70"
                      value={defaultDepositPercentStr}
                      onChange={(e) => setDefaultDepositPercentStr(e.target.value)}
                      className="w-20 h-8 px-2 text-xs font-mono font-bold rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                    />
                    <span className="text-[11px] text-[var(--color-text-muted)]">% upfront</span>
                  </div>
                )}
                <p className="text-[11px] text-[var(--color-text-muted)] mt-1">
                  You can always adjust this on each individual quote.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Business Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-10 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Business Email *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-10 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Business WhatsApp / Phone (Shown to Customers)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +234 803 000 0000"
                  className="w-full h-10 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                />
                <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                  Shown on your quotes &amp; invoices so customers can tap to message you on WhatsApp.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Owner Alert Number (Optional)
                </label>
                <input
                  type="tel"
                  value={notificationPhone}
                  onChange={(e) => setNotificationPhone(e.target.value)}
                  placeholder="Optional backup number for alerts"
                  className="w-full h-10 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                />
                <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
                  Defaults to your main Business WhatsApp above if left blank.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                Business Address
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Studio, workshop, or city address shown on invoices"
                className="w-full h-10 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        )}
      </div>
      )}

      {/* ── 2. Service & Item Catalog ── */}
      {isSectionVisible("catalog") && (
      <div
        id="catalog"
        className="bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] shadow-[var(--shadow-card)] overflow-hidden"
      >
        {!activeSection && (
        <button
          type="button"
          onClick={() => toggleSection("catalog")}
          className="w-full flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-left hover:bg-[var(--color-surface-muted)]/50 transition-colors cursor-pointer"
          aria-expanded={openSection === "catalog"}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--color-primary-subtle)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <Tags className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Service &amp; Item Catalog
              </h2>
              <p className="text-xs text-[var(--color-text-muted)] truncate">
                {presets.length} quick-add {presets.length === 1 ? "item" : "items"} for quotes &amp; invoices
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--color-text-muted)] shrink-0 transition-transform ${
              openSection === "catalog" ? "rotate-180" : ""
            }`}
          />
        </button>
        )}

        {isSectionOpen("catalog") && (
          <div className={`px-4 sm:px-6 pb-6 ${activeSection ? "pt-5" : "pt-4 border-t border-[var(--color-border)]"} space-y-4`}>
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Your saved items appear as 1-tap presets when building quotes, requests, or direct invoices.
                </p>
                <button
                  type="button"
                  onClick={() => handleLoadStarterPresets()}
                  className="text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
                >
                  Reset to {activeCatConfig.shortName} starters
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[var(--color-text-muted)] mr-1">
                  Load industry pack:
                </span>
                {STARTER_PACKS.map((pack) => (
                  <button
                    key={pack.key}
                    type="button"
                    onClick={() => handleLoadStarterPresets(pack.key)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] text-[var(--color-text-secondary)] transition-colors cursor-pointer"
                  >
                    {pack.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              {presets.map((preset, idx) => (
                <div
                  key={preset.id}
                  className="p-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)]/40 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Short name (e.g. Crochet Top)"
                      value={preset.label}
                      onChange={(e) =>
                        setPresets((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                        )
                      }
                      className="h-9 px-3 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                    />
                    <div className="flex items-center rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden">
                      <span className="px-2.5 h-9 inline-flex items-center bg-[var(--color-surface-muted)] border-r border-[var(--color-border)] text-xs font-mono text-[var(--color-text-secondary)]">
                        {currencySymbol}
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={preset.priceStr}
                        onChange={(e) => {
                          const pence = parsePence(e.target.value);
                          setPresets((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, priceStr: e.target.value, unitPricePence: pence } : item
                            )
                          );
                        }}
                        className="w-full h-9 px-2.5 text-xs font-mono text-right bg-transparent text-[var(--color-text)] focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <span className="text-[11px] font-mono text-[var(--color-text-muted)]">
                        {formatAmount(preset.unitPricePence, currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPresets((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-[var(--color-text-muted)] hover:text-[var(--color-error)] cursor-pointer"
                        title="Delete preset"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Line-item description shown to customer"
                    value={preset.description}
                    onChange={(e) =>
                      setPresets((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, description: e.target.value } : item
                        )
                      )
                    }
                    className="w-full h-9 px-3 text-xs rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() =>
                  setPresets((prev) => [
                    ...prev,
                    {
                      id: `preset-${Date.now()}`,
                      label: "",
                      description: "",
                      priceStr: "",
                      unitPricePence: 0,
                    },
                  ])
                }
                className="inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] hover:bg-[var(--color-surface-muted)] text-[var(--color-text)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add item preset</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? "Saving..." : "Save Catalog"}
              </button>
            </div>
          </div>
        )}
      </div>
      )}

      {/* ── 3. Bank Account & Payments ── */}
      {isSectionVisible("payments") && (
      <div
        id="payments"
        className="bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] shadow-[var(--shadow-card)] overflow-hidden"
      >
        {!activeSection && (
        <button
          type="button"
          onClick={() => toggleSection("payments")}
          className="w-full flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-left hover:bg-[var(--color-surface-muted)]/50 transition-colors cursor-pointer"
          aria-expanded={openSection === "payments"}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--color-primary-subtle)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Bank Account &amp; Payments
              </h2>
              <p className="text-xs text-[var(--color-text-muted)] truncate">
                {currency} · {bankAccountNumber ? `${bankName} (••••${bankAccountNumber.slice(-4)})` : "Add bank details"}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--color-text-muted)] shrink-0 transition-transform ${
              openSection === "payments" ? "rotate-180" : ""
            }`}
          />
        </button>
        )}

        {isSectionOpen("payments") && (
          <div className={`px-4 sm:px-6 pb-6 ${activeSection ? "pt-5" : "pt-4 border-t border-[var(--color-border)]"} space-y-5`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Country
                </label>
                <select
                  value={country}
                  onChange={(e) => handleCountryChange(e.target.value)}
                  className="w-full h-10 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                >
                  {SUPPORTED_COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Default Currency
                </label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full h-10 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                >
                  {Object.values(SUPPORTED_CURRENCIES).map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {c.code} ({c.symbol}) — {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Bank Details */}
            <div className="p-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-muted)]/30 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--color-text)] flex items-center gap-1.5">
                  <Landmark className="w-4 h-4 text-[var(--color-primary)]" />
                  <span>Direct Bank Transfer Details</span>
                </span>
                {country === "NG" && (
                  <button
                    type="button"
                    onClick={() => setIsCustomBank((v) => !v)}
                    className="text-[11px] font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
                  >
                    {isCustomBank ? "Choose Nigerian bank" : "Enter bank manually"}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
                    Bank Name
                  </label>
                  {country === "NG" && !isCustomBank ? (
                    <select
                      value={bankCode}
                      onChange={(e) => {
                        const code = e.target.value;
                        setBankCode(code);
                        const match = banksList.find((b) => b.code === code);
                        setBankName(match ? match.name : "");
                        if (code && bankAccountNumber.trim().length === 10) {
                          handleResolveAccount(bankAccountNumber, code);
                        }
                      }}
                      className="w-full h-10 px-3 text-xs rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                    >
                      <option value="">Select your bank...</option>
                      {banksList.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="Bank Name"
                      className="w-full h-10 px-3 text-xs rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
                    Account Number
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={bankAccountNumber}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBankAccountNumber(val);
                        if (country === "NG" && val.trim().length === 10 && bankCode) {
                          handleResolveAccount(val, bankCode);
                        }
                      }}
                      placeholder="e.g. 0123456789"
                      className="w-full h-10 px-3 text-xs font-mono rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                    />
                    {isResolvingAccount && <Loader2 className="w-4 h-4 animate-spin text-[var(--color-primary)] shrink-0" />}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
                    Account Name
                  </label>
                  <input
                    type="text"
                    value={bankAccountName}
                    onChange={(e) => setBankAccountName(e.target.value)}
                    placeholder="Account holder name"
                    className="w-full h-10 px-3 text-xs rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
                    Customer Transfer Note
                  </label>
                  <input
                    type="text"
                    value={paymentNotes}
                    onChange={(e) => setPaymentNotes(e.target.value)}
                    placeholder="e.g. Use invoice number as narration"
                    className="w-full h-10 px-3 text-xs rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                  />
                </div>
              </div>

              {resolveError && (
                <p className="text-xs text-[var(--color-error)]">{resolveError}</p>
              )}
              {subaccountSuccessMsg && (
                <p className="text-xs text-emerald-700 font-medium">{subaccountSuccessMsg}</p>
              )}

              {country === "NG" && (
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)]">
                  <div className="text-xs text-[var(--color-text-secondary)]">
                    {paystackSubaccountCode ? (
                      <span className="text-emerald-700 font-semibold">
                        ✓ Direct Paystack Payouts Active ({paystackSubaccountCode})
                      </span>
                    ) : (
                      <span>Want instant card/USSD checkout linked to this bank?</span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isActivatingSubaccount}
                    onClick={handleActivateDirectPayouts}
                    className="px-3.5 h-9 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-primary)] text-[var(--color-primary)] hover:bg-[var(--color-primary-subtle)] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isActivatingSubaccount ? "Linking..." : paystackSubaccountCode ? "Update Linked Bank" : "Activate Direct Payouts"}
                  </button>
                </div>
              )}
            </div>

            {/* Online Checkout Toggle */}
            <div className="p-4 rounded-[var(--radius-md)] border border-[var(--color-border)] space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-xs font-bold text-[var(--color-text)] block">
                    Online Card &amp; Instant Transfer Links
                  </span>
                  <span className="text-[11px] text-[var(--color-text-muted)]">
                    Automatically attach Paystack or Stripe checkout links to sent invoices.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={enableOnlineCards}
                  onChange={(e) => {
                    setEnableOnlineCards(e.target.checked);
                    if (e.target.checked && paymentGateway === "MANUAL") {
                      setPaymentGateway(country === "NG" || country === "GH" || country === "ZA" || country === "KE" ? "PAYSTACK" : "STRIPE");
                    }
                  }}
                  className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)] cursor-pointer"
                />
              </label>

              {enableOnlineCards && (
                <div className="space-y-3 pt-2 border-t border-[var(--color-border)]">
                  {country === "NG" &&
                    paymentGateway !== "STRIPE" &&
                    !paystackSubaccountCode &&
                    !paystackSecretKey &&
                    !hasPaystackSecret && (
                      <div className="p-3 rounded-[var(--radius-md)] bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                        <strong>Link your bank first:</strong> Enter your 10-digit NUBAN above and tap{" "}
                        <strong>Activate Direct Payouts</strong> so online Paystack payments settle straight into your bank account.
                      </div>
                    )}
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase mb-1">
                      Online Payment Method
                    </label>
                    <select
                      value={paymentGateway === "MANUAL" ? "PAYSTACK" : paymentGateway}
                      onChange={(e) => setPaymentGateway(e.target.value)}
                      className="w-full h-10 px-3 text-xs font-semibold rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                    >
                      <option value="PAYSTACK">Paystack (Cards, Bank App &amp; USSD)</option>
                      <option value="STRIPE">Stripe (International USD / GBP / EUR Cards)</option>
                    </select>
                  </div>

                  {/* Optional custom keys tucked cleanly inside Advanced toggle */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowAdvancedKeys((v) => !v)}
                      className="text-[11px] font-semibold text-[var(--color-text-muted)] hover:text-[var(--color-text)] underline cursor-pointer"
                    >
                      {showAdvancedKeys ? "Hide custom payment keys" : "Advanced: Connect your own Paystack or Stripe account"}
                    </button>

                    {showAdvancedKeys && (
                      <div className="mt-3 p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-muted)] border border-[var(--color-border)] space-y-3 text-xs">
                        {paymentGateway !== "STRIPE" ? (
                          <>
                            <input
                              type="text"
                              value={paystackPublicKey}
                              onChange={(e) => setPaystackPublicKey(e.target.value)}
                              placeholder="Paystack Public Key (pk_live_...)"
                              className="w-full h-9 px-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] font-mono"
                            />
                            <input
                              type="password"
                              value={paystackSecretKey}
                              onChange={(e) => setPaystackSecretKey(e.target.value)}
                              placeholder={hasPaystackSecret ? "Secret saved (enter new to replace)" : "Paystack Secret Key (sk_live_...)"}
                              className="w-full h-9 px-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] font-mono"
                            />
                            <button
                              type="button"
                              disabled={isTestingKey}
                              onClick={() => handleTestConnection("PAYSTACK")}
                              className="px-3 py-1.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] font-semibold cursor-pointer"
                            >
                              {isTestingKey ? "Testing..." : "Test Paystack Connection"}
                            </button>
                          </>
                        ) : (
                          <>
                            <input
                              type="text"
                              value={stripePublishableKey}
                              onChange={(e) => setStripePublishableKey(e.target.value)}
                              placeholder="Stripe Publishable Key (pk_live_...)"
                              className="w-full h-9 px-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] font-mono"
                            />
                            <input
                              type="password"
                              value={stripeSecretKey}
                              onChange={(e) => setStripeSecretKey(e.target.value)}
                              placeholder={hasStripeSecret ? "Secret saved (enter new to replace)" : "Stripe Secret Key (sk_live_...)"}
                              className="w-full h-9 px-3 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] font-mono"
                            />
                            <button
                              type="button"
                              disabled={isTestingKey}
                              onClick={() => handleTestConnection("STRIPE")}
                              className="px-3 py-1.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] font-semibold cursor-pointer"
                            >
                              {isTestingKey ? "Testing..." : "Test Stripe Connection"}
                            </button>
                          </>
                        )}
                        {testResult && (
                          <p className={testResult.valid ? "text-emerald-600" : "text-[var(--color-error)]"}>
                            {testResult.valid ? `${testResult.gateway} keys valid ✓` : testResult.error || "Invalid key"}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? "Saving..." : "Save Payment Settings"}
              </button>
            </div>
          </div>
        )}
      </div>
      )}

      {/* ── 4. Public Request Link & URL ── */}
      {isSectionVisible("booking") && (
      <div
        id="booking"
        className="bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] shadow-[var(--shadow-card)] overflow-hidden"
      >
        {!activeSection && (
        <button
          type="button"
          onClick={() => toggleSection("booking")}
          className="w-full flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-left hover:bg-[var(--color-surface-muted)]/50 transition-colors cursor-pointer"
          aria-expanded={openSection === "booking"}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--color-primary-subtle)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <Globe2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Public Request Link &amp; URL
              </h2>
              <p className="text-xs text-[var(--color-text-muted)] truncate font-mono">
                {enquiryPath}
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--color-text-muted)] shrink-0 transition-transform ${
              openSection === "booking" ? "rotate-180" : ""
            }`}
          />
        </button>
        )}

        {isSectionOpen("booking") && (
          <div className={`px-4 sm:px-6 pb-6 ${activeSection ? "pt-5" : "pt-4 border-t border-[var(--color-border)]"} space-y-4`}>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Put this link in your Instagram bio, WhatsApp status, or website so customers can request orders or services directly.
            </p>
            <div className="p-3 rounded-[var(--radius-md)] bg-[var(--color-surface-muted)] border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-mono text-xs text-[var(--color-text)] break-all">
                {fullEnquiryUrl}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <CopyButton text={enquiryPath} label="Copy Link" />
                <a
                  href={enquiryPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 h-9 text-xs font-medium rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)] hover:bg-[var(--color-surface-muted)]"
                >
                  <span>Preview</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>

            {!slugRenameOpen ? (
              <button
                type="button"
                onClick={() => setSlugRenameOpen(true)}
                className="text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
              >
                Customize URL slug
              </button>
            ) : (
              <div className="p-3 rounded-[var(--radius-md)] border border-[var(--color-border)] space-y-3">
                <label className="block text-xs font-semibold text-[var(--color-text)]">
                  New URL Slug (lowercase, numbers, hyphens)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newSlug}
                    onChange={(e) => setNewSlug(e.target.value)}
                    className="flex-1 h-9 px-3 text-xs font-mono rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)]"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isRenamingSlug}
                      onClick={handleSlugRename}
                      className="px-4 h-9 bg-[var(--color-primary)] text-white text-xs font-semibold rounded-[var(--radius-md)] cursor-pointer"
                    >
                      {isRenamingSlug ? "Saving..." : "Update Slug"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSlugRenameOpen(false);
                        setSlugError(null);
                      }}
                      className="px-3 h-9 text-xs text-[var(--color-text-muted)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
                {slugError && <p className="text-xs text-[var(--color-error)]">{slugError}</p>}
              </div>
            )}
          </div>
        )}
      </div>
      )}

      {/* ── 5. Follow-Ups & Google Reviews ── */}
      {isSectionVisible("automation") && (
      <div
        id="automation"
        className="bg-[var(--color-surface)] rounded-[var(--radius-lg)] border border-[var(--color-border)] shadow-[var(--shadow-card)] overflow-hidden"
      >
        {!activeSection && (
        <button
          type="button"
          onClick={() => toggleSection("automation")}
          className="w-full flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-left hover:bg-[var(--color-surface-muted)]/50 transition-colors cursor-pointer"
          aria-expanded={openSection === "automation"}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--color-primary-subtle)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-[var(--color-text)]">
                Follow-Ups &amp; Reviews
              </h2>
              <p className="text-xs text-[var(--color-text-muted)] truncate">
                {quoteFollowUpDelayDays}d quote reminder · {reviewReminderDelayDays}d review prompt
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-[var(--color-text-muted)] shrink-0 transition-transform ${
              openSection === "automation" ? "rotate-180" : ""
            }`}
          />
        </button>
        )}

        {isSectionOpen("automation") && (
          <div className={`px-4 sm:px-6 pb-6 ${activeSection ? "pt-5" : "pt-4 border-t border-[var(--color-border)]"} space-y-4`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Quote Reminder Delay (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={quoteFollowUpDelayDays}
                  onChange={(e) => setQuoteFollowUpDelayDays(Number(e.target.value) || 3)}
                  className="w-full h-10 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                  Review Request Delay (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={7}
                  value={reviewReminderDelayDays}
                  onChange={(e) => setReviewReminderDelayDays(Number(e.target.value) || 4)}
                  className="w-full h-10 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">
                Google Review Link <span className="font-normal lowercase text-[var(--color-text-muted)]">(optional)</span>
              </label>
              <input
                type="url"
                value={googleReviewUrl}
                onChange={(e) => setGoogleReviewUrl(e.target.value)}
                placeholder="https://g.page/r/..."
                className="w-full h-10 px-3 text-sm rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text)]"
              />
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 h-10 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white text-xs font-semibold rounded-[var(--radius-md)] shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? "Saving..." : "Save Automation"}
              </button>
            </div>
          </div>
        )}
      </div>
      )}
    </form>
  );
}
