import { useTranslation } from "react-i18next";
import { TileLayer } from "react-leaflet";

// MapTiler when VITE_MAPTILER_KEY is configured; otherwise the public OpenStreetMap
// tiles (dev only: OSM's tile policy disallows production scale). The credits are
// always shown, as both providers require.
const MAPTILER_KEY = import.meta.env.VITE_MAPTILER_KEY;
const OSM_CREDIT =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

/** The street map underneath every map in the app. */
export default function BaseTiles() {
  const { t } = useTranslation("common");
  // The credits are HTML, so this has to be an address and nothing else.
  const email = /^[\w.+-]+@[\w.-]+$/.exec(
    import.meta.env.VITE_CONTACT_EMAIL?.trim() ?? "",
  )?.[0];
  const credit = email
    ? `${OSM_CREDIT} | <a href="mailto:${email}">${t("contact")}</a>`
    : OSM_CREDIT;

  return MAPTILER_KEY ? (
    <TileLayer
      attribution={`<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noreferrer">&copy; MapTiler</a> ${credit}`}
      url={`https://api.maptiler.com/maps/streets-v2/{z}/{x}/{y}.png?key=${MAPTILER_KEY}`}
      // MapTiler's tiles are 512px; Leaflet has to be told.
      tileSize={512}
      zoomOffset={-1}
    />
  ) : (
    <TileLayer
      attribution={credit}
      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
    />
  );
}
