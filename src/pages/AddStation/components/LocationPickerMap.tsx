import { useEffect } from "react";
import { Box } from "@mui/material";
import {
  CircleMarker,
  MapContainer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import BaseTiles from "../../../components/Map/BaseTiles";
import { UI } from "../../../theme/theme";
import type { Point } from "../../../utils/places";
import "leaflet/dist/leaflet.css";

type LocationPickerMapProps = {
  /** What the map shows. It moves there with every new object. Jakarta if there is nothing. */
  center: Point | null;
  selected: Point | null;
  onPick: (lat: number, lng: number) => void;
};

const JAKARTA = { lat: -6.2, lng: 106.8167 };

// Close enough to tell one side of the street from the other.
const STREET_ZOOM = 16;

function MapMover({ center }: { center: Point }) {
  const map = useMap();
  // Also when it is the same place again: the map may have been dragged away since.
  useEffect(() => {
    map.setView(center, Math.max(map.getZoom(), STREET_ZOOM), {
      animate: false,
    });
  }, [map, center]);
  return null;
}

function TapHandler({ onPick }: Pick<LocationPickerMapProps, "onPick">) {
  useMapEvents({
    click: ({ latlng }) => onPick(latlng.lat, latlng.lng),
  });
  return null;
}

/** A map to point out where a station is. */
export default function LocationPickerMap({
  center,
  selected,
  onPick,
}: LocationPickerMapProps) {
  return (
    <Box
      sx={{
        height: { xs: 260, sm: 320 },
        borderRadius: 3,
        overflow: "hidden",
        border: `1px solid ${UI.border2}`,
        "& .leaflet-container": { height: "100%", width: "100%" },
      }}
    >
      <MapContainer center={center ?? JAKARTA} zoom={11}>
        <BaseTiles />
        {center ? <MapMover center={center} /> : null}
        <TapHandler onPick={onPick} />
        {selected ? (
          <CircleMarker
            center={selected}
            radius={8}
            pathOptions={{
              color: UI.brand,
              fillColor: UI.brand,
              fillOpacity: 0.9,
              weight: 2,
            }}
          />
        ) : null}
      </MapContainer>
    </Box>
  );
}
