import { describe, expect, it } from "vitest";
import type { Connector, Station } from "../../models/model";
import { picturesOf, placeOf, thumbOf, type Place } from "../stationPictures";

const make = (over: Partial<Station> = {}): Station => ({
  id: "6b331efbfcf2dedb79348c94",
  name: "Blok M Square",
  lat: -6.24,
  lng: 106.8,
  address: "Jl Melawai 5, Jakarta Selatan, DKI Jakarta",
  connectors: [{ type: "Type2", powerKW: 22, ports: 2 }],
  status: "UNKNOWN",
  lastUpdatedISO: "",
  pricing: { currency: "IDR" },
  amenities: [],
  ...over,
});

const plug = (type: Connector["type"], powerKW: number): Connector => ({ type, powerKW, ports: 1 });
const file = (src: string) => /([a-z0-9-]+)\.webp/.exec(src)?.[1];

describe("what kind of place a station is at", () => {
  // All of these are names of real stations.
  it.each<[Place, string[]]>([
    ["restArea", ["Rest Area KM 282 B Tol Pejagan - Pemalang", "Travoy KM 88 B"]],
    ["petrol", ["SPBU 44.577.13 Dagen", "(MY PERTAMINA) SPBU 31.124.02 Fatmawati", "Shell Antasari"]],
    ["utility", ["PLN ULP Kamal", "PLN UP3 Cirebon", "Kantor Pusat PLN", "PLN Posko Cisarua", "PLTD Kelapa Lima"]],
    ["hotel", ["Hotel The 101 Jakarta Airport CBC", "Mambruk Hotel & Convention", "Swissbell Hotel", "Mutiara Carita Cottage"]],
    ["dealer", ["(Arista Power) Wuling Arista Karawang", "Dealer AION Surabaya", "Honda Mugen Puri"]],
    ["shopping", ["Transmart Malang", "Epicentrum Mall", "Ratu Plaza", "Pasar Jembrana", "Tomoro Coffee Cipulir", "Market City Kota Wisata"]],
    ["civic", ["RS Muhammadiyah Lamongan", "Bank Mandiri Rengat", "Masjid Endan", "Fakultas Teknik UNS", "Sumut Sport Center Astaka", "UIN Syeikh Wasil Kediri"]],
    ["building", ["Apartemen East Park", "JB Tower", "Cluster Katamaran Indah", "PBLI Office", "Graha Mandiri", "PT Joh Sukses Mandiri"]],
    ["street", ["SPKLU Komodor 40", "Draja Hub", "33 Billiard Lampriet", ""]],
  ])("%s", (place, names) => {
    expect(names.map((name) => placeOf(make({ name })))).toEqual(names.map(() => place));
  });

  it("goes by the first part of the address when the name says nothing", () => {
    const at = (address: string) => placeOf(make({ name: "SPKLU Komodor 40", address }));
    expect(at("Rest Area KM 6 B, Bekasi")).toBe("restArea");
    expect(at("Hotel Asuka, Jl. Merdeka 1")).toBe("hotel");
    // A street called after something is not that something.
    expect(at("Jl. Pasar Baru 5, Jakarta")).toBe("street");
    expect(at("Jalan Stasiun 2")).toBe("street");
  });

  it("does not mind capitals, or words inside other words", () => {
    expect(placeOf(make({ name: "TRANSMART MALANG" }))).toBe("shopping");
    expect(placeOf(make({ name: "Marsinah", address: "" }))).toBe("street");
    expect(placeOf(make({ name: "x".repeat(5000), address: "" }))).toBe("street");
  });
});

describe("the pictures of a station without photos", () => {
  it("show the kind of place, the charger and the plug", () => {
    const pictures = picturesOf(make());
    expect(pictures.map(({ kind }) => kind)).toEqual(["place", "charger", "plug"]);
    expect(pictures).toMatchObject([{ place: "shopping" }, { speed: "slow" }, { type: "Type2" }]);
    expect(file(pictures[0].src)).toMatch(/^shopping-[12]$/);
    expect(file(pictures[2].src)).toBe("plug-type2");
  });

  it.each<["slow" | "fast" | "rapid", Connector[]]>([
    ["slow", [plug("Type2", 7), plug("Type2", 22)]],
    ["fast", [plug("Type2", 22), plug("CCS2", 25)]],
    ["fast", [plug("CCS2", 99)]],
    ["rapid", [plug("Type2", 22), plug("CCS2", 100)]],
    // Nothing is known of the plugs.
    ["slow", []],
  ])("%s, going by the strongest plug", (speed, connectors) => {
    const charger = picturesOf(make({ connectors })).find(({ kind }) => kind === "charger");
    expect(charger).toMatchObject({ speed });
    expect(file(charger!.src)).toMatch(new RegExp(`^charger-${speed}-[12]$`));
  });

  it("show the strongest plug, and of two that are the same the more usual one", () => {
    const plugOf = (connectors: Connector[]) =>
      picturesOf(make({ connectors })).find(({ kind }) => kind === "plug");
    expect(plugOf([plug("Type2", 22), plug("CHAdeMO", 50)])).toMatchObject({ type: "CHAdeMO" });
    expect(plugOf([plug("CHAdeMO", 50), plug("CCS2", 50)])).toMatchObject({ type: "CCS2" });
    expect(plugOf([])).toBeUndefined();
  });

  it("are always the same for the same station, and not for all of them", () => {
    const srcs = (id: string) => picturesOf(make({ id, name: "PLN ULP Kamal" })).map(({ src }) => src);
    expect(srcs("6b331efbfcf2dedb79348c94")).toEqual(srcs("6b331efbfcf2dedb79348c94"));
    const first = Array.from({ length: 60 }, (_, i) => file(srcs(`6b331efbfcf2dedb79348c${i}`)[0]));
    expect(new Set(first)).toEqual(new Set(["utility-1", "utility-2", "utility-3"]));
  });

  it("have the same light, so that they look like one place", () => {
    const lights = Array.from({ length: 60 }, (_, i) => {
      const [place, charger] = picturesOf(make({ id: `station-${i}`, name: "Mall" }));
      return `${file(place.src)} ${file(charger.src)}`;
    });
    expect(new Set(lights)).toEqual(
      new Set(["shopping-1 charger-slow-1", "shopping-2 charger-slow-2"]),
    );
  });
});

describe("the pictures of a station with photos", () => {
  const photo = (label?: string) => ({
    id: `photo-${label}`,
    path: `uploads/images/2026/12/${label}.jpeg`,
    thumb: `uploads/images/2026/12/${label}-small.jpeg`,
    label,
  });

  it("are the photos and nothing else", () => {
    const pictures = picturesOf(make({ pictures: [photo("Gate"), photo()] }));
    expect(pictures).toEqual([
      { kind: "photo", src: expect.stringMatching(/\/Gate\.jpeg$/), label: "Gate" },
      { kind: "photo", src: expect.stringMatching(/\/undefined\.jpeg$/) },
    ]);
  });

  it("are not mixed with drawings, however few there are", () => {
    expect(picturesOf(make({ pictures: [photo("Gate")] })).map(({ kind }) => kind)).toEqual(["photo"]);
  });

  it("show the small copy of the first one in lists", () => {
    expect(thumbOf(make({ pictures: [photo("Gate"), photo("Cafe")] }))).toMatch(/\/Gate-small\.jpeg$/);
  });
});

it("shows the place in lists when there are no photos", () => {
  const station = make({ pictures: [] });
  const [place] = picturesOf(station);
  expect(file(thumbOf(station))).toBe(`${file(place.src)}-small`);
});
