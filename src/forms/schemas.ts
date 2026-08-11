import { z } from "zod";

/**
 * Single source of truth for form/route validation.
 *
 * The rule primitives (regex, lengths, messages) live here and are consumed by:
 *  - the zod field/object schemas below (RHF-ready via `zodResolver(loginSchema)`),
 *  - the `utils/validate.ts` helpers (which the hand-rolled forms + route actions
 *    still call), so there is exactly one definition of each rule.
 */

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const NAME_MIN = 2;
export const NAME_MAX = 50;
export const PASSWORD_MIN = 7;

export const EMAIL_HINT = "Example: name@email.com";
export const PASSWORD_TOO_SHORT = `Password must be at least ${PASSWORD_MIN} characters.`;
export const PASSWORD_NEEDS_DIGIT = "Add at least one number.";

// Mirror the legacy `String(value || "")` coercion so behaviour is byte-identical
// to the previous hand-rolled checks (incl. null/undefined inputs).
const toStr = (value: unknown) => String((value as string) || "");
const toTrimmed = (value: unknown) => toStr(value).trim();

export const emailSchema = z.preprocess(
  toTrimmed,
  z.string().regex(EMAIL_REGEX, EMAIL_HINT),
);

export const nameSchema = z.preprocess(
  toTrimmed,
  z.string().min(NAME_MIN).max(NAME_MAX),
);

// Signup-strength password: min length + at least one digit. (Login does NOT use
// this — it accepts legacy passwords; see loginSchema.)
export const passwordSchema = z.preprocess(
  toStr,
  z.string().min(PASSWORD_MIN, PASSWORD_TOO_SHORT).regex(/\d/, PASSWORD_NEEDS_DIGIT),
);

// Form schema (react-hook-form): fields are always strings, so it uses plain
// string checks (input type = output type = string) rather than the preprocess
// field schemas above — those exist for the null-tolerant validate.ts facades.
export const loginSchema = z.object({
  email: z.string().trim().regex(EMAIL_REGEX, "Please enter a valid email address."),
  // Presence only — never gate legacy passwords on the login path.
  password: z.string().min(1, "Please enter your password."),
});

// Signup form schema (react-hook-form). Plain string fields (input=output=string).
// name/region are non-blocking — the legacy signup action never gated on them, so
// keeping them un-validated preserves behaviour; email + password are validated and
// confirm must match the password.
export const signupFormSchema = z
  .object({
    name: z.string(),
    region: z.string(),
    email: z
      .string()
      .trim()
      .regex(EMAIL_REGEX, "Please enter a valid email address."),
    password: z
      .string()
      .min(PASSWORD_MIN, PASSWORD_TOO_SHORT)
      .regex(/\d/, PASSWORD_NEEDS_DIGIT),
    confirm: z.string(),
  })
  .refine((data) => data.password === data.confirm, {
    message: "Passwords do not match.",
    path: ["confirm"],
  });

// Profile dialog (react-hook-form). Name required; region optional. Both trimmed
// to match the legacy profile action. Image is handled outside the schema.
export const editProfileFormSchema = z.object({
  name: z.string().trim().min(1, "Name is required."),
  region: z.string().trim(),
});

// Change-password dialog. Current password must be present; new password follows
// the signup strength rules; confirm must match; new must differ from current.
// Values are NOT trimmed (passwords are sent verbatim).
export const changePasswordFormSchema = z
  .object({
    currentPassword: z
      .string()
      .refine((v) => v.trim().length > 0, "Enter your current password."),
    newPassword: z
      .string()
      .min(PASSWORD_MIN, PASSWORD_TOO_SHORT)
      .regex(/\d/, PASSWORD_NEEDS_DIGIT),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  })
  .refine((d) => d.currentPassword !== d.newPassword, {
    message: "New password must be different.",
    path: ["newPassword"],
  });

// Admin "add user" form (react-hook-form).
export const addUserFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be 2-50 characters.")
    .max(50, "Name must be 2-50 characters."),
  email: z
    .string()
    .trim()
    .regex(EMAIL_REGEX, "Please enter a valid email address."),
  role: z.enum(["admin", "user"]),
  password: z
    .string()
    .min(PASSWORD_MIN, PASSWORD_TOO_SHORT)
    .regex(/\d/, PASSWORD_NEEDS_DIGIT),
  region: z.string().trim().min(1, "Region is required."),
});

// Car form (AddCar + EditCar, react-hook-form). connectorTypes must have >=1;
// batteryCapacity stays a raw string here (coerced to number|null in the request).
export const carFormSchema = z.object({
  name: z.string(),
  connectorTypes: z
    .array(z.enum(["CCS2", "Type2", "CHAdeMO"]))
    .min(1, "Select at least one connector type."),
  minKW: z.number(),
  batteryCapacity: z.string(),
});

// Admin station form (AddStation + EditStation, react-hook-form). All inputs are
// strings/drafts (numbers coerced in buildStationPayload); connectors/photos are
// field arrays. Messages mirror the legacy validateStationForm/parseStationFormData.
const isFiniteStr = (v: string) => v.trim() !== "" && Number.isFinite(Number(v));

// Blank means "not set" for the optional pricing tiers; anything present must be a
// real, non-negative number. A negative rate would be silently discarded by the
// server's pricer, so reject it here where the admin can see why.
const isBlankOrNonNegative = (v: string) =>
  v.trim() === "" || (Number.isFinite(Number(v)) && Number(v) >= 0);

const stationConnectorDraftSchema = z.object({
  id: z.string(),
  type: z.enum(["CCS2", "Type2", "CHAdeMO"]),
  powerKW: z.string(),
  ports: z.string(),
  availablePorts: z.string(),
});

const stationPhotoDraftSchema = z.object({
  id: z.string(),
  label: z.string(),
  gradient: z.string(),
});

export const stationFormSchema = z.object({
  name: z.string().refine((v) => v.trim().length > 0, "Station name is required."),
  address: z
    .string()
    .refine((v) => v.trim().length > 0, "Address is required."),
  status: z.enum(["AVAILABLE", "BUSY", "OFFLINE"]),
  lat: z
    .string()
    .refine(isFiniteStr, "Latitude and longitude must be valid numbers."),
  lng: z
    .string()
    .refine(isFiniteStr, "Latitude and longitude must be valid numbers."),
  connectors: z.array(stationConnectorDraftSchema).refine(
    (arr) =>
      arr.length > 0 &&
      arr.every((c) => {
        const power = Number(c.powerKW);
        const ports = Number(c.ports);
        const available = Number(c.availablePorts);
        return (
          Number.isFinite(power) &&
          power > 0 &&
          Number.isFinite(ports) &&
          ports > 0 &&
          Number.isFinite(available) &&
          available >= 0
        );
      }),
    "Add at least one valid connector entry.",
  ),
  pricing: z
    .object({
      currency: z.string(),
      perKwh: z.string(),
      perMinute: z.string(),
      parkingFee: z.string(),
      // Optional premium tiers. The server's quote falls back FAST -> fast ?? base
      // and ULTRA_FAST -> ultra ?? fast ?? base, so leaving these blank is a valid
      // choice meaning "charge the base rate" — but they must be expressible, or an
      // admin edit cannot preserve rates the station already has.
      fastPerKwh: z.string(),
      ultraFastPerKwh: z.string(),
    })
    .refine(
      (p) =>
        p.currency.trim() !== "" &&
        p.perKwh.trim() !== "" &&
        Number.isFinite(Number(p.perKwh)) &&
        Number(p.perKwh) > 0,
      { message: "Pricing currency and per kWh are required.", path: ["perKwh"] },
    )
    .refine((p) => isBlankOrNonNegative(p.fastPerKwh), {
      message: "Fast charging rate must be a non-negative number.",
      path: ["fastPerKwh"],
    })
    .refine((p) => isBlankOrNonNegative(p.ultraFastPerKwh), {
      message: "Ultra-fast charging rate must be a non-negative number.",
      path: ["ultraFastPerKwh"],
    }),
  amenities: z.string(),
  photos: z.array(stationPhotoDraftSchema),
  notes: z.string(),
});

export type LoginValues = z.infer<typeof loginSchema>;
export type SignupFormValues = z.infer<typeof signupFormSchema>;
export type EditProfileValues = z.infer<typeof editProfileFormSchema>;
export type ChangePasswordValues = z.infer<typeof changePasswordFormSchema>;
export type AddUserFormValues = z.infer<typeof addUserFormSchema>;
export type CarFormValues = z.infer<typeof carFormSchema>;
export type StationConnectorDraft = z.infer<typeof stationConnectorDraftSchema>;
export type StationPhotoDraft = z.infer<typeof stationPhotoDraftSchema>;
export type StationFormValues = z.infer<typeof stationFormSchema>;

/** First validation message for a field schema, or null when valid. */
export function firstIssue(schema: z.ZodTypeAny, value: unknown): string | null {
  const result = schema.safeParse(value);
  return result.success ? null : result.error.issues[0].message;
}
