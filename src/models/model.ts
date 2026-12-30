// Nobody tells the app which ports of a real station are taken. Those are UNKNOWN.
export type Availability = "AVAILABLE" | "BUSY" | "OFFLINE" | "UNKNOWN";
export type ConnectorType = "CCS2" | "Type2" | "CHAdeMO";
export type ChargingSpeed = "NORMAL" | "FAST" | "ULTRA_FAST";

export type Connector = {
  type: ConnectorType;
  powerKW: number;
  ports: number; // total ports of this connector type
  /** Currently available ports. Not known of a real station. */
  availablePorts?: number;
};

/** A photo of the station itself, that an admin uploaded. */
export type StationPicture = {
  id: string;
  path: string;
  /** The same one for lists, 240 px. */
  thumb: string;
  /** What it shows, such as "Basement B1". */
  label?: string;
};

export type StationPricing = {
  currency: string;
  /** Left out at a real station whose price nobody wrote down. */
  perKwh?: number;
  fastPerKwh?: number;
  ultraFastPerKwh?: number;
  /** Asked once per session, on top of the price per kWh. */
  fastServiceFee?: number;
  ultraFastServiceFee?: number;
  perMinute?: number;
  parkingFee?: string;
};

export type Station = {
  id: string;
  /** Only a station that is really there has one. See isReal in utils/stations.ts. */
  source?: {
    /** Its number at Open Charge Map. */
    id: number;
    /** When somebody there last made sure of it. Only on the page of the station. */
    verifiedAt?: string;
    /** Out of order, according to Open Charge Map. */
    closed?: boolean;
    /** No longer at Open Charge Map. */
    gone?: boolean;
  };
  /** Who runs a real station, when that is known. */
  operator?: string;
  /** Closed by an admin of this app. Only used at real stations. */
  closedByAdmin?: boolean;
  name: string;
  lat: number;
  lng: number;
  address: string;
  connectors: Connector[];
  status: Availability;
  lastUpdatedISO: string;
  /**
   * Its photos. Lists only have the first one, and most stations none at all: see
   * utils/stationPictures.ts for what to show then.
   */
  pictures?: StationPicture[];
  pricing: StationPricing;
  amenities: string[];
  notes?: string;
  isChargingHere?: boolean;
  // Denormalized review aggregates the backend keeps in sync (present on reads;
  // default 0 for stations with no reviews yet).
  ratingAverage?: number;
  ratingCount?: number;
  /**
   * Crowdsourced "does this actually work" score, 0-100.
   *
   * NULLABLE on purpose, and null is not 0: "nobody has reported yet" and
   * "everyone says it's broken" are opposite facts. The server withholds the
   * score below its confidence threshold rather than inventing one.
   */
  trustScore?: number | null;
  trustSampleCount?: number;
  /** More drivers could not charge there in the last week than could. */
  reportedBroken?: boolean;
};

// Live connector availability for a station (from the uncached availability
// endpoint the detail page polls). `connectors` reuses the Connector shape.
export type StationAvailability = {
  stationId: string;
  status: Availability;
  lastUpdatedISO: string;
  connectors: Connector[];
};

// The public reviewer fields exposed by the reviews API (never email/etc.).
export type ReviewUser = {
  id: string | null;
  name: string | null;
  image: string | null;
};

export type StationReview = {
  id: string;
  station: string | null;
  user: ReviewUser;
  rating: number;
  comment: string | null;
  createdAt: string;
  updatedAt: string;
};

// Aggregate summary returned alongside a station's reviews list. `distribution`
// is keyed by star value "1".."5".
export type ReviewSummary = {
  average: number;
  count: number;
  distribution: Record<string, number>;
};
