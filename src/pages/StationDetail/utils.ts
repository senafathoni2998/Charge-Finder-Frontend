import type { Station } from "./types";

/** What is passed on when someone shares a station: its page in this app. */
export const getSharePayload = (
  station: Pick<Station, "id" | "name" | "address">,
) => ({
  title: station.name,
  text: [station.name, station.address].filter(Boolean).join(", "),
  url: `${window.location.origin}/station/${station.id}`,
});
