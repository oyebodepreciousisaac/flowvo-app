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
    description: "Fashion designers, tailors, laundries, bakers, crocheters & made-to-order brands.",
    examples: "Fashion, Tailoring, Laundry, Baking, Crochet",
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

export type StarterPackKey =
  | "fashion_tailoring"
  | "laundry_cleaning"
  | "crochet_crafts"
  | "baking_cakes"
  | "freelance_creative"
  | "trades_repairs"
  | "general_services";

export interface StarterPackConfig {
  key: StarterPackKey;
  label: string;
  shortLabel: string;
  examples: string;
  category: BusinessCategory;
  workLabel: string;
  defaultBillingMode: BillingMode;
  presets: ServicePreset[];
}

export const STARTER_PACKS: StarterPackConfig[] = [
  {
    key: "fashion_tailoring",
    label: "Fashion Design & Tailoring",
    shortLabel: "Fashion & Tailoring",
    examples: "Bespoke outfits, Aso-Ebi, fittings & alterations",
    category: "CUSTOM_ORDERS",
    workLabel: "Orders",
    defaultBillingMode: "ON_ACCEPT",
    presets: [
      { id: "preset-fd-1", label: "Custom Outfit Sewing", description: "Bespoke outfit sewing (tailored to client measurements)", unitPricePence: 3500000 },
      { id: "preset-fd-2", label: "Fabric & Lining", description: "Aso-oke, lace, ankara fabric, lining & trims", unitPricePence: 2000000 },
      { id: "preset-fd-3", label: "Alterations & Fitting", description: "Resizing, hemming & final silhouette adjustments", unitPricePence: 800000 },
      { id: "preset-fd-4", label: "Express Tailoring", description: "Priority turnaround & rush sewing fee", unitPricePence: 1000000 },
    ],
  },
  {
    key: "laundry_cleaning",
    label: "Laundry & Dry Cleaning",
    shortLabel: "Laundry & Dry Clean",
    examples: "Wash & fold, wash & iron, dry cleaning & duvets",
    category: "CUSTOM_ORDERS",
    workLabel: "Orders",
    defaultBillingMode: "ON_COMPLETE",
    presets: [
      { id: "preset-ld-1", label: "Wash & Fold (Standard Bag)", description: "Sorted machine wash, tumble dry & neat fold", unitPricePence: 500000 },
      { id: "preset-ld-2", label: "Wash & Iron Bundle", description: "Wash, starch & steam press (shirts, trousers & daily wear)", unitPricePence: 800000 },
      { id: "preset-ld-3", label: "Suit / Native Dry Cleaning", description: "Gentle dry clean & crisp steam press for agbada, kaftan or suit", unitPricePence: 450000 },
      { id: "preset-ld-4", label: "Duvet & Bedding Wash", description: "Deep wash, sanitize & dry clean for duvet / bedsheets", unitPricePence: 600000 },
      { id: "preset-ld-5", label: "Express 24h Service", description: "Same-day / next-day priority laundry turnaround", unitPricePence: 300000 },
    ],
  },
  {
    key: "baking_cakes",
    label: "Baking & Custom Cakes",
    shortLabel: "Baking & Cakes",
    examples: "Birthday cakes, pastries, treat boxes & setups",
    category: "CUSTOM_ORDERS",
    workLabel: "Orders",
    defaultBillingMode: "ON_ACCEPT",
    presets: [
      { id: "preset-bk-1", label: "Custom Celebration Cake", description: "Made-to-order frosted cake (custom flavor & theme)", unitPricePence: 4500000 },
      { id: "preset-bk-2", label: "Cupcakes / Treat Box", description: "Box of 12 assorted gourmet cupcakes & pastries", unitPricePence: 1500000 },
      { id: "preset-bk-3", label: "Topper & Special Decor", description: "Acrylic topper, edible prints & floral accents", unitPricePence: 500000 },
      { id: "preset-bk-4", label: "Dispatch & Handling", description: "Chilled careful cake delivery", unitPricePence: 400000 },
    ],
  },
  {
    key: "crochet_crafts",
    label: "Crocheting & Handmade",
    shortLabel: "Crochet & Crafts",
    examples: "Crochet pieces, wigs, resin, beads & gifts",
    category: "CUSTOM_ORDERS",
    workLabel: "Orders",
    defaultBillingMode: "ON_ACCEPT",
    presets: BUSINESS_CATEGORY_CONFIGS.CUSTOM_ORDERS.starterPresets,
  },
  {
    key: "freelance_creative",
    label: "Freelance & Creative Studio",
    shortLabel: "Freelance & Creative",
    examples: "Design, photography, media, web & consulting",
    category: "FREELANCE",
    workLabel: "Projects",
    defaultBillingMode: "ON_COMPLETE",
    presets: BUSINESS_CATEGORY_CONFIGS.FREELANCE.starterPresets,
  },
  {
    key: "trades_repairs",
    label: "Trades & Home Repairs",
    shortLabel: "Trades & Repairs",
    examples: "Solar, electrical, plumbing, AC & carpentry",
    category: "TRADES",
    workLabel: "Jobs",
    defaultBillingMode: "ON_COMPLETE",
    presets: BUSINESS_CATEGORY_CONFIGS.TRADES.starterPresets,
  },
  {
    key: "general_services",
    label: "General Service Business",
    shortLabel: "General Services",
    examples: "Events, beauty, tutoring, wellness & services",
    category: "GENERAL",
    workLabel: "Orders & Jobs",
    defaultBillingMode: "ON_COMPLETE",
    presets: BUSINESS_CATEGORY_CONFIGS.GENERAL.starterPresets,
  },
];

export function getStarterPackConfig(packKey?: string | null): StarterPackConfig | null {
  if (!packKey) return null;
  return STARTER_PACKS.find((p) => p.key === packKey) || null;
}

