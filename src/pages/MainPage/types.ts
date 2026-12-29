import type {
  Availability,
  ConnectorType,
  Station as StationModel,
} from "../../models/model";
import type { UserCar } from "../../features/auth/authSlice";

// Station shape needed for list + map views.
export type Station = StationModel;

/** `distanceKm` is measured from the person. Null means we don't know where they are. */
export type StationWithDistance = StationModel & { distanceKm: number | null };

export type FilterStatus = "" | Availability;

export type StationFilters = {
  q: string;
  status: FilterStatus;
  connectorSet: Set<ConnectorType>;
  minKW: number;
  radiusKm: number;
};

export type StationBounds = {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  latSpan: number;
  lngSpan: number;
};

/** The part of the map being looked at, kept so coming back restores it. */
export type MapView = { lat: number; lng: number; zoom: number };

/** Current filter values selected by the user */
export interface FiltersPanelValues {
  query: string;
  status: FilterStatus;
  connectorSet: Set<ConnectorType>;
  minKW: number;
  radiusKm: number;
  useCarFilter: boolean;
  /** Samples instead of real stations. Only those can be chosen by availability. */
  samples: boolean;
}

/** Callback functions for handling filter changes */
export interface FiltersPanelActions {
  onQueryChange: (value: string) => void;
  onStatusChange: (value: FilterStatus) => void;
  onToggleConnector: (connector: ConnectorType) => void;
  onMinKWChange: (value: number) => void;
  onRadiusKmChange: (value: number) => void;
  onToggleUseCarFilter: (value: boolean) => void;
  onSamplesChange: (value: boolean) => void;
}

/** Authentication state and auth-related actions */
export interface FiltersPanelAuthState {
  isAuthenticated: boolean;
  onLogin: () => void;
  onAddCar: () => void;
}

/** User's car state and car selection actions */
export interface FiltersPanelCarState {
  activeCarId: string | null;
  activeCar: UserCar | null;
  cars: UserCar[];
  onSelectCar: (carId: string) => void;
}

/** What the filter controls need, wherever they are shown. */
export interface FilterControlsProps {
  filterValues: FiltersPanelValues;
  filterActions: FiltersPanelActions;
  authState: FiltersPanelAuthState;
  carState: FiltersPanelCarState;
}

/** How loading the stations is going, and what can be done about it. */
export interface StationsState {
  /** Stations loaded before filtering. Distinguishes "nothing nearby" from
   *  "your filters hid everything" — two problems with different fixes. */
  totalCount: number;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onClearFilters: () => void;
}
