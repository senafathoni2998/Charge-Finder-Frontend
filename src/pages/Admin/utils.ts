import type { TFunction } from "i18next";
import type { AdminUser } from "./types";

// Narrows unknown values into records for safe key access.
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object";

// Converts unknown values into trimmed strings for display.
const toCleanString = (value: unknown): string => {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return "";
};

// Normalizes role values into a lowercase string.
const normalizeRoleValue = (value: unknown): string => {
  if (Array.isArray(value)) {
    const first = value.find((item) => typeof item === "string");
    return first ? first.trim().toLowerCase() : "";
  }
  if (typeof value === "string") return value.trim().toLowerCase();
  return "";
};

// Builds a fallback display name from an email address.
const formatNameFromEmail = (t: TFunction, email: string) => {
  const [prefix] = email.split("@");
  const cleaned = prefix.replace(/[^a-zA-Z0-9]+/g, " ").trim();
  return cleaned || t("users.defaultName", { ns: "admin" });
};

// Converts raw status fields into a normalized admin status value.
const normalizeUserStatus = (
  raw: Record<string, unknown>
): AdminUser["status"] => {
  const statusValue = raw.status ?? raw.state;
  if (typeof statusValue === "string") {
    const normalized = statusValue.trim().toLowerCase();
    if (normalized === "active" || normalized === "enabled") return "active";
    if (
      normalized === "suspended" ||
      normalized === "blocked" ||
      normalized === "disabled"
    )
      return "suspended";
  }
  if (typeof statusValue === "boolean") {
    return statusValue ? "active" : "suspended";
  }
  const isActive = raw.is_active ?? raw.active ?? raw.isActive;
  if (typeof isActive === "boolean") {
    return isActive ? "active" : "suspended";
  }
  const isSuspended =
    raw.suspended ?? raw.isSuspended ?? raw.disabled ?? raw.isDisabled;
  if (typeof isSuspended === "boolean") {
    return isSuspended ? "suspended" : "active";
  }
  return "active";
};

// Normalizes raw API payloads into the AdminUser shape.
export const normalizeAdminUser = (
  t: TFunction,
  data: unknown
): AdminUser | null => {
  if (!isRecord(data)) return null;
  const id = toCleanString(data.id ?? data.userId ?? data._id);
  if (!id) return null;
  const email = toCleanString(data.email ?? data.mail ?? data.userEmail);
  const name = toCleanString(
    data.name ?? data.fullName ?? data.displayName ?? data.username
  );
  const role =
    normalizeRoleValue(data.role ?? data.roles ?? data.userRole) || "user";
  const status = normalizeUserStatus(data);
  const finalEmail = email || "unknown@chargefinder.app";
  const finalName = name || formatNameFromEmail(t, finalEmail);

  return {
    id,
    name: finalName,
    email: finalEmail,
    role,
    status,
  };
};
