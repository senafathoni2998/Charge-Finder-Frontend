import type { TFunction } from "i18next";

/**
 * Bridge between the (English) zod/validate messages in `forms/schemas.ts` and
 * the translated `validation` namespace.
 *
 * The schemas stay the single source of truth and keep emitting their English
 * messages verbatim (so `firstIssue`, `utils/validate.ts`, and their tests are
 * untouched). At every *display* site we run the message through
 * `tValidation`, which maps the known English message to its translation slug.
 * Unknown messages (e.g. server-provided errors) fall through unchanged.
 */
const MESSAGE_TO_SLUG: Record<string, string> = {
  "Example: name@email.com": "emailExample",
  "Password must be at least 7 characters.": "passwordTooShort",
  "Add at least one number.": "passwordNeedsDigit",
  "Please enter a valid email address.": "emailInvalid",
  "Please enter your password.": "passwordRequired",
  "Passwords do not match.": "passwordsNoMatch",
  "Name is required.": "nameRequired",
  "Enter your current password.": "currentPasswordRequired",
  "New password must be different.": "newPasswordDifferent",
  "Name must be 2-50 characters.": "nameLength",
  "Select at least one connector type.": "connectorRequired",
  "Enter 0 to 1,000 kWh, or leave it empty.": "batteryCapacity",
  "Enter 0 to 100, or leave it empty.": "batteryPercent",
  "Station name is required.": "stationNameRequired",
  "Address is required.": "addressRequired",
  "Choose where the station is.": "placeRequired",
  "Enter a number above 0.": "aboveZero",
  "Enter 0 up to the number of ports.": "freePorts",
  "Enter a price above 0.": "priceRequired",
  "Enter a price, or leave it empty.": "priceOptional",
};

/**
 * Translate a validation message produced by the form schemas.
 *
 * @param t        a `t` function from `useTranslation()` (any namespace — this
 *                 addresses the `validation` namespace explicitly).
 * @param message  the raw message from RHF/zod/validate, may be undefined.
 * @returns        the localized message, or the original string when unknown,
 *                 or "" when there is no message.
 */
export function tValidation(
  t: TFunction,
  message?: string | null,
): string {
  if (!message) return "";
  const slug = MESSAGE_TO_SLUG[message];
  return slug ? t(slug, { ns: "validation" }) : message;
}
