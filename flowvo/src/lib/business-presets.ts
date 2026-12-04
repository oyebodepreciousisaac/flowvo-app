export type BusinessCategory = "GENERAL" | "CUSTOM_ORDERS" | "FREELANCE" | "TRADES";
export type BillingMode = "ON_ACCEPT" | "ON_COMPLETE" | "SPLIT";

export function normalizeBillingMode(value?: string | null): BillingMode {
  if (value === "ON_ACCEPT" || value === "SPLIT") return value;
  return "ON_COMPLETE";
}

export interface ServicePreset {
  id: string;
  label: string;
  description: string;
  unitPricePence: number; // stored in smallest currency unit (e.g. kobo/pence/cents)
}

export interface CategoryProfileConfig {
  key: BusinessCategory;
  name: string;
  shortName: string;
  description: string;
  examples: string;
  defaultWorkLabel: string;
  defaultBillingMode: BillingMode;
  serviceFieldLabel: string;
  servicePlaceholder: string;
  detailsPlaceholder: string;
  sourceOptions: string[];
  starterPresets: ServicePreset[];
}

export const BUSINESS_CATEGORY_CONFIGS: Record<BusinessCategory, CategoryProfileConfig> = {
  CUSTOM_ORDERS: {
    key: "CUSTOM_ORDERS",
    name: "Handmade & Custom Orders",
    shortName: "Custom Orders",
    description: "Tailors, crocheters, bakers, wig makers, crafts & made-to-order brands.",
    examples: "Crocheting, Fashion, Cakes, Wigs, Crafts",
    defaultWorkLabel: "Orders",
    defaultBillingMode: "ON_ACCEPT",
    serviceFieldLabel: "What would you like made or ordered?",
    servicePlaceholder: "e.g. Custom Crochet Cardigan, 2-Tier Birthday Cake, Ankara Dress...",
    detailsPlaceholder: "Share size/measurements, preferred colors, design inspiration, and needed date...",
    sourceOptions: [
      "Instagram / TikTok",
      "WhatsApp Status",
      "Referral / Friend",
      "Google Search",
      "Returning Customer",
      "Other",
    ],
    starterPresets: [
      { id: "preset-co-1", label: "Custom Piece", description: "Bespoke handmade item (custom size & color)", unitPricePence: 2500000 },
      { id: "preset-co-2", label: "Materials / Yarn", description: "Premium yarn, fabric, or specialty materials", unitPricePence: 800000 },
      { id: "preset-co-3", label: "Express Crafting", description: "Priority turnaround & rush production fee", unitPricePence: 500000 },
      { id: "preset-co-4", label: "Gift Packaging", description: "Branded gift box, ribbon & handwritten note", unitPricePence: 250000 },
    ],
  },
  FREELANCE: {
    key: "FREELANCE",
    name: "Freelance & Creative Services",
    shortName: "Freelance",
    description: "Designers, developers, photographers, writers, marketers & consultants.",
    examples: "Design, Web Dev, Photography, Consulting",
    defaultWorkLabel: "Projects",
    defaultBillingMode: "ON_COMPLETE",
    serviceFieldLabel: "Project or service needed",
    servicePlaceholder: "e.g. Brand Identity, Website Redesign, Event Photography...",
    detailsPlaceholder: "Tell us your goals, deliverables, timeline, and any reference links...",
    sourceOptions: [
      "LinkedIn / X (Twitter)",
      "Instagram / Portfolio",
      "Client Referral",
      "Google Search",
      "Returning Client",
      "Other",
    ],
    starterPresets: [
      { id: "preset-fl-1", label: "Discovery & Strategy", description: "Initial consultation, audit & project roadmap", unitPricePence: 3500000 },
      { id: "preset-fl-2", label: "Design / Production", description: "Core creative or technical deliverable package", unitPricePence: 7500000 },
      { id: "preset-fl-3", label: "Revision Round", description: "Additional design/edit revision cycle", unitPricePence: 1500000 },
      { id: "preset-fl-4", label: "Monthly Support", description: "Ongoing maintenance & updates", unitPricePence: 4000000 },
    ],
  },
  TRADES: {
    key: "TRADES",
    name: "Trades & Field Services",
    shortName: "Trades & Repairs",
    description: "Solar techs, electricians, plumbers, AC technicians, carpenters & cleaners.",
    examples: "Solar, Plumbing, Electrical, AC, Cleaning",
    defaultWorkLabel: "Jobs",
    defaultBillingMode: "ON_COMPLETE",
    serviceFieldLabel: "Service or work required",
    servicePlaceholder: "e.g. Inverter Installation, AC Servicing, Electrical Check...",
    detailsPlaceholder: "Describe the issue or work needed, location, and preferred visit date...",
    sourceOptions: [
      "Recommendation / Referral",
      "Google / Maps Search",
      "WhatsApp / Social Media",
      "Signage / Flyer",
      "Returning Customer",
      "Other",
    ],
    starterPresets: [
      { id: "preset-tr-1", label: "Inspection & Call-out", description: "Site assessment, diagnostics & fault check", unitPricePence: 1500000 },
      { id: "preset-tr-2", label: "Standard Labour", description: "Installation or repair labour", unitPricePence: 3000000 },
      { id: "preset-tr-3", label: "Parts & Materials", description: "Replacement components & supplies", unitPricePence: 2500000 },
      { id: "preset-tr-4", label: "Routine Servicing", description: "Full system cleaning & preventative maintenance", unitPricePence: 2000000 },
    ],
  },
  GENERAL: {
    key: "GENERAL",
    name: "General Service Business",
    shortName: "General Services",
    description: "Flexible setup for tutors, coaches, agencies, event vendors & all services.",
    examples: "Tutoring, Events, Beauty, Coaching, Services",
    defaultWorkLabel: "Orders & Jobs",
    defaultBillingMode: "ON_COMPLETE",
    serviceFieldLabel: "Service or request",
    servicePlaceholder: "e.g. Consultation, Custom Package, Event Booking...",
    detailsPlaceholder: "Describe what you need, preferred dates, and any helpful details...",
    sourceOptions: [
      "Word of Mouth / Referral",
      "Instagram / TikTok",
      "WhatsApp",
      "Google Search",
      "Returning Customer",
      "Other",
    ],
    starterPresets: [
      { id: "preset-gen-1", label: "Standard Service", description: "Core service package or booking", unitPricePence: 2500000 },
      { id: "preset-gen-2", label: "Consultation", description: "1-on-1 session or initial assessment", unitPricePence: 1000000 },
      { id: "preset-gen-3", label: "Materials / Add-on", description: "Custom materials or extra deliverable", unitPricePence: 1500000 },
    ],
  },
};

export function getCategoryConfig(category?: string | null): CategoryProfileConfig {
  const key = (category || "GENERAL").toUpperCase() as BusinessCategory;
  return BUSINESS_CATEGORY_CONFIGS[key] || BUSINESS_CATEGORY_CONFIGS.GENERAL;
}

export function parseServicePresets(
  rawJson?: string | null,
  fallbackCategory?: string | null
): ServicePreset[] {
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((p) => p && typeof p.label === "string" && typeof p.description === "string")
          .map((p, idx) => ({
            id: String(p.id || `preset-${idx}`),
            label: p.label.trim().slice(0, 60),
            description: p.description.trim().slice(0, 200),
            unitPricePence: Math.max(0, Math.round(Number(p.unitPricePence) || 0)),
          }));
      }
    } catch {
      // Fall back to category defaults
    }
  }
  return getCategoryConfig(fallbackCategory).starterPresets;
}

export function getWorkLabelSingular(workLabel?: string | null): string {
  const label = (workLabel || "Orders & Jobs").trim();
  if (label.toLowerCase() === "orders & jobs") return "Order / Job";
  if (label.toLowerCase().endsWith("s")) return label.slice(0, -1);
  return label;
}

