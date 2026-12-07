import { z } from "zod";

/** Shared validation schema for business WhatsApp and phone numbers. */
export const businessPhoneSchema = z
  .string()
  .trim()
  .min(6, "WhatsApp / phone number is required")
  .max(30, "Phone number must be 30 characters or fewer")
  .refine((val) => {
    const digits = val.replace(/\D/g, "");
    return digits.length >= 7 && /^[+\d\s()-]+$/.test(val);
  }, "Please enter a valid WhatsApp or phone number");

/** Returns true when the business has at least one usable phone or WhatsApp alert number. */
export function hasBusinessPhone(
  business?: { phone?: string | null; notificationPhone?: string | null } | null
): boolean {
  const main = business?.phone?.trim() ?? "";
  const alerts = business?.notificationPhone?.trim() ?? "";
  return main.length >= 6 || alerts.length >= 6;
}
