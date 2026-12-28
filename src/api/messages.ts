import i18n from "../i18n";

/**
 * What the server says went wrong, in the person's language.
 *
 * The server only speaks English. Its messages are the keys of server.json, so one
 * that is missing there is shown as it came.
 */
export const serverMessage = (data: unknown, fallback: string): string => {
  const message = (data as { message?: unknown } | null | undefined)?.message;
  if (typeof message !== "string" || !message) return fallback;
  // Some name the connector they are about.
  const connector = message.match(/CCS2|Type2|CHAdeMO/)?.[0] ?? "";
  const key = connector ? message.replace(connector, "{{connector}}") : message;
  return i18n.exists(key, { ns: "server", keySeparator: false, nsSeparator: false })
    ? i18n.t(key, {
        ns: "server",
        keySeparator: false,
        nsSeparator: false,
        connector,
      })
    : message;
};

/** Why a request got no answer at all, in the person's language. */
export const thrownMessage = (error: unknown, fallback: string): string => {
  // What fetch throws without a connection. The wording differs per browser.
  if (error instanceof TypeError) return i18n.t("client.offline", { ns: "api" });
  return error instanceof Error && error.message ? error.message : fallback;
};
