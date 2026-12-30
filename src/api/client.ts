// Single typed HTTP client for the api/* layer. Centralizes base-URL resolution,
// JSON headers + credentials, safe response parsing, error normalization, a request
// timeout, and abort handling — so individual api functions only build a request and
// shape the response.

import i18n from "../i18n";
import { serverMessage, thrownMessage } from "./messages";

export type ApiResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string; aborted?: boolean };

export type ApiRequestOptions = {
  method?: string;
  /**
   * Request body. A `FormData` value is sent as-is (the browser sets the
   * multipart Content-Type + boundary); anything else is JSON-serialized with a
   * `Content-Type: application/json` header.
   */
  body?: unknown;
  /** Caller's AbortSignal (e.g. from a component effect cleanup). */
  signal?: AbortSignal;
  /** Per-request timeout. Set to 0 to disable. Defaults to 15s, and 60s for a photo. */
  timeoutMs?: number;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
  /** "no-store" asks the server itself, not the browser's copy. */
  cache?: "no-store";
  /** Error message used when neither the response nor the thrown error has its own. */
  fallbackError?: string;
};

const DEFAULT_TIMEOUT_MS = 15_000;
// Half a megabyte takes a while on a slow connection.
const UPLOAD_TIMEOUT_MS = 60_000;

let onRefused: (() => void) | undefined;

/**
 * What to do when the server does not accept who is asking (401 or 403). The request
 * itself still ends in an error.
 */
export const whenRefused = (listener: typeof onRefused) => {
  onRefused = listener;
};

export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResult<T>> {
  // FormData bodies must be passed through untouched so the browser can attach the
  // multipart boundary; only non-FormData bodies are JSON-encoded.
  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  const {
    method = "GET",
    body,
    signal,
    timeoutMs = isFormData ? UPLOAD_TIMEOUT_MS : DEFAULT_TIMEOUT_MS,
    headers,
    credentials = "include",
    cache,
    fallbackError = i18n.t("client.requestFailed", { ns: "api" }),
  } = options;

  const baseUrl = import.meta.env.VITE_APP_BACKEND_URL;
  if (!baseUrl) {
    return {
      ok: false,
      status: 0,
      error: i18n.t("client.backendNotConfigured", { ns: "api" }),
    };
  }

  // Combine the caller's signal with an internal timeout into one abort signal so
  // every request has a bounded deadline and still honors caller-initiated cancels.
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", abortFromCaller, { once: true });
  }
  let timedOut = false;
  const timeoutId =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  const hasBody = body !== undefined && body !== null;

  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      ...(hasBody
        ? { body: isFormData ? (body as FormData) : JSON.stringify(body) }
        : {}),
      headers: {
        ...(hasBody && !isFormData
          ? { "Content-Type": "application/json" }
          : {}),
        ...headers,
      },
      credentials,
      ...(cache ? { cache } : {}),
      signal: controller.signal,
    });

    const data = await response.json().catch((err: unknown) => {
      // Nothing, or not JSON: only the status counts. Anything else means that the rest of
      // the answer never came, and half of one must not look like an empty one.
      if ((err as Error)?.name === "SyntaxError") return {};
      throw err;
    });

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        onRefused?.();
      }
      return {
        ok: false,
        status: response.status,
        error: serverMessage(data, fallbackError),
      };
    }

    return { ok: true, status: response.status, data: data as T };
  } catch (err) {
    if (timedOut) {
      return {
        ok: false,
        status: 0,
        aborted: true,
        error: i18n.t("client.timedOut", { ns: "api" }),
      };
    }
    if (controller.signal.aborted) {
      return {
        ok: false,
        status: 0,
        aborted: true,
        error: i18n.t("client.cancelled", { ns: "api" }),
      };
    }
    return {
      ok: false,
      status: 0,
      error: thrownMessage(err, fallbackError),
    };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    if (signal) signal.removeEventListener("abort", abortFromCaller);
  }
}
