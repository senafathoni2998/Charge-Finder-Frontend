import i18n from "../../i18n";
import type { Station } from "./types";

/** What is passed on when someone shares a station: its page in this app. */
export const getSharePayload = (
  station: Pick<Station, "id" | "name" | "address">,
) => ({
  title: station.name,
  text: [station.name, station.address].filter(Boolean).join(", "),
  url: `${window.location.origin}/station/${station.id}`,
});

/** A number of kWh the way it is written in the active language: "12,5". */
export const formatAmount = (kwh: number): string =>
  kwh.toLocaleString(i18n.language || "id", {
    maximumFractionDigits: 1,
    useGrouping: false,
  });

export const formatKwh = (kwh: number): string => `${formatAmount(kwh)} kWh`;

/** Reads a typed number, with a decimal comma or point. NaN when it is not one. */
export const parseAmount = (text: string): number =>
  text.trim() ? Number(text.trim().replace(",", ".")) : NaN;
