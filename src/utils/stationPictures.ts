import type { ConnectorType, Station } from "../models/model";
import { resolveAssetUrl } from "./assets";

/** The kinds of places that there are drawings of. */
export type Place =
  | "restArea"
  | "petrol"
  | "utility"
  | "hotel"
  | "dealer"
  | "shopping"
  | "civic"
  | "building"
  | "street";

/** How fast the strongest plug of a station is. */
export type ChargerSpeed = "slow" | "fast" | "rapid";

/**
 * Something to look at for a station. Only a "photo" shows the station itself. The others
 * are drawings that go by what is known of it, and have to be called that.
 */
export type StationPictureView =
  | { kind: "photo"; src: string; label?: string }
  | { kind: "place"; src: string; place: Place }
  | { kind: "charger"; src: string; speed: ChargerSpeed }
  | { kind: "plug"; src: string; type: ConnectorType };

const DRAWINGS = import.meta.glob<string>("../assets/stations/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});
const drawing = (name: string) => DRAWINGS[`../assets/stations/${name}.webp`];

/** The file of each kind, and how many there are. */
const PLACES: Record<Place, [name: string, count: number]> = {
  restArea: ["rest-area", 2],
  petrol: ["petrol", 1],
  utility: ["utility", 3],
  hotel: ["hotel", 2],
  dealer: ["dealer", 1],
  shopping: ["shopping", 2],
  civic: ["civic", 2],
  building: ["building", 2],
  street: ["street", 3],
};
/** Drawn at dusk. The chargers are there in both lights. */
const DUSK = [
  "rest-area-2",
  "utility-3",
  "hotel-2",
  "shopping-2",
  "building-2",
  "street-3",
];

const anyOf = (words: string) =>
  new RegExp(`(?<![a-z0-9])(?:${words})(?![a-z0-9])`);

// The first one that fits. Checked with the names of all real stations in December 2026.
const NAMES: [Place, RegExp][] = [
  ["restArea", anyOf("rest ?area|travoy|km\\.? ?\\d{1,3}")],
  ["petrol", anyOf("spbu|pertamina|shell|bp")],
  [
    "utility",
    anyOf(
      "pln|ulp|up3|up2[dkb]|ui[dwpt]|upt|ultg|gardu|posko|plt[a-z]{0,3}|pembangkit|nusantara power|indonesia power|icon plus",
    ),
  ],
  [
    "hotel",
    anyOf(
      "hotel|resorts?|villas?|inn|suites|homestay|cottages?|guest ?house|aston|novotel|ibis|swiss-?bell?[a-z]*|santika|harris|mercure|hilton|marriott|kempinski|sheraton|hyatt|pullman|amaris|favehotel",
    ),
  ],
  [
    "dealer",
    anyOf(
      "dealers?|showroom|bengkel|auto2000|automall|hyundai|wuling|toyota|honda|byd|kia|mg|nissan|mitsubishi|bmw|mercedes|chery|suzuki|neta|aion|denza|daihatsu|vinfast|mazda|lexus|volvo|jaecoo|geely",
    ),
  ],
  [
    "shopping",
    anyOf(
      "mall?|plaza|square|pasar|transmart|hypermart|super ?indo|lotte|aeon|ikea|alfamart|alfamidi|alfax|indomaret|supermarket|market|swalayan|toserba|mart|trade cent(?:er|re)|town ?cent(?:er|re)|junction|city ?walk|ruko|rukan|food ?court|resto|restoran|rumah makan|rm|cafe|kopi|coffee|kuliner|mcdonald'?s|kfc",
    ),
  ],
  [
    "civic",
    anyOf(
      "rs(?:ud|up|ia|u|i|k|j)?|rumah sakit|hospital|klinik|universitas|univ|uin|iain|kampus|campus|fakultas|politeknik|poltek|sekolah|sm[akp]n?|akmil|unika|masjid|islamic cent(?:er|re)|asrama haji|gereja|kantor|balai|dinas|pem(?:kot|kab|prov|da)|pemerintahan|bupati|wal[iy] ?kota|gubernur|samsat|pol(?:da|res|sek|ri)|kemen[a-z]*|museum|candi|stadion|sport cent(?:er|re)|gbk|gor|alun-?alun|taman|terminal|transit|stasiun|bandara|airport|pelabuhan|bank|bri|bni|btn|bca|telkom|kejaksaan|kejari|pengadilan|dprd?|setda|sekda|dishub|desa|kelurahan|kecamatan|ui|itb|ugm|its|uns|unpad|pdam|bumdes",
    ),
  ],
  [
    "building",
    anyOf(
      "towers?|gedung|building|office|wisma|menara|apart(?:emen|ments?)|residences?|residential|condominium|perumahan|cluster|estate|scbd|cbd|graha|griya|cent(?:er|re)|regency|hunian|permata|business park|kawasan industri|industri(?:al)?|pabrik|factory|pt",
    ),
  ],
];
/** What else an address can begin with. After "Jl." it is only what the street is called. */
const IN_ADDRESSES: Place[] = ["restArea", "hotel", "shopping", "civic"];
const STREET = /^\s*(?:jl|jln|jalan)\b/;
// Nobody needs more of a name to know what it is, and it can be any length.
const MOST_LETTERS = 200;

const kindIn = (text: string, places?: Place[]) =>
  NAMES.find(
    ([place, words]) => (!places || places.includes(place)) && words.test(text),
  )?.[0];

/** What kind of place a station is probably at, going by its name. */
export const placeOf = ({
  name,
  address,
}: Pick<Station, "name" | "address">): Place => {
  const said = name.slice(0, MOST_LETTERS).toLowerCase();
  const [start] = address.slice(0, MOST_LETTERS).toLowerCase().split(",");
  return (
    kindIn(said) ??
    (STREET.test(start) ? undefined : kindIn(start, IN_ADDRESSES)) ??
    "street"
  );
};

/** Which of the drawings: always the same one for the same station. */
const placeDrawing = (station: Station) => {
  const place = placeOf(station);
  const [name, count] = PLACES[place];
  let sum = 0;
  for (const letter of station.id)
    sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  return { place, name: `${name}-${(sum % count) + 1}` };
};

// Of two with the same power, the one that more cars have.
const USUAL: ConnectorType[] = ["CCS2", "CHAdeMO", "Type2"];

const strongestPlug = ({ connectors }: Station) =>
  [...connectors].sort(
    (a, b) =>
      b.powerKW - a.powerKW || USUAL.indexOf(a.type) - USUAL.indexOf(b.type),
  )[0];

const speedOf = (powerKW = 0): ChargerSpeed =>
  powerKW >= 100 ? "rapid" : powerKW > 22 ? "fast" : "slow";

const photosOf = ({ pictures = [] }: Station) =>
  pictures.flatMap(({ path, thumb, label }) => {
    const src = resolveAssetUrl(path);
    return src ? [{ src, thumb: resolveAssetUrl(thumb) ?? src, label }] : [];
  });

/**
 * What there is to see of a station: its photos when it has any, and otherwise the kind of
 * place, the charger and the plug. Never both, so that nobody takes a drawing for a photo.
 */
export const picturesOf = (station: Station): StationPictureView[] => {
  const photos = photosOf(station);
  if (photos.length) {
    return photos.map(({ src, label }) => ({
      kind: "photo",
      src,
      ...(label && { label }),
    }));
  }

  const { place, name } = placeDrawing(station);
  const plug = strongestPlug(station);
  const speed = speedOf(plug?.powerKW);
  const light = DUSK.includes(name) ? 2 : 1;
  return [
    { kind: "place", src: drawing(name), place },
    { kind: "charger", src: drawing(`charger-${speed}-${light}`), speed },
    ...(plug
      ? [
          {
            kind: "plug" as const,
            src: drawing(`plug-${plug.type.toLowerCase()}`),
            type: plug.type,
          },
        ]
      : []),
  ];
};

/** The small one for lists: the first photo, or the kind of place. */
export const thumbOf = (station: Station): string =>
  photosOf(station)[0]?.thumb ?? drawing(`${placeDrawing(station).name}-small`);
