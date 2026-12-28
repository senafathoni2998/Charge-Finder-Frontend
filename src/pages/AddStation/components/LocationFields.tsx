import { useEffect, useRef, useState } from "react";
import { useController, type UseFormReturn } from "react-hook-form";
import { Box, Button, TextField, Typography } from "@mui/material";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import { useTranslation } from "react-i18next";
import { reverseGeocode } from "../../../api/geocode";
import { PlaceField } from "../../../components";
import type { StationFormValues } from "../../../forms/schemas";
import { useGeoLocation } from "../../../hooks/geolocation-hook";
import { tValidation } from "../../../i18n/validation";
import { UI } from "../../../theme/theme";
import type { Point } from "../../../utils/places";
import LocationPickerMap from "./LocationPickerMap";

// Six decimals are about 10 cm.
const round = (degrees: number) => Number(degrees.toFixed(6));

/** Where the station is. The address follows the pin until somebody writes their own. */
export default function LocationFields({
  form: { control, getValues },
}: {
  form: UseFormReturn<StationFormValues>;
}) {
  const { t } = useTranslation("addStation");
  const place = useController({ control, name: "place" });
  const address = useController({ control, name: "address" });
  const { ref: addressRef, ...addressField } = address.field;
  const geo = useGeoLocation();
  const [lookup, setLookup] = useState<"idle" | "busy" | "failed">("idle");
  const request = useRef<AbortController | null>(null);
  const filledIn = useRef("");
  // What the map moves to. A tap on it does not count: that spot is in view already.
  const [center, setCenter] = useState<Point | null>(place.field.value ?? null);

  useEffect(() => () => request.current?.abort(), []);

  const fillIn = (text: string) => {
    filledIn.current = text;
    address.field.onChange(text);
  };

  const choose = async (point: Point | null) => {
    geo.cancel();
    request.current?.abort();
    setLookup("idle");
    place.field.onChange(
      point && { lat: round(point.lat), lng: round(point.lng) },
    );
    if (!point || getValues("address") !== filledIn.current) return;
    fillIn(point.label ?? "");
    if (point.label) return;

    const { signal } = (request.current = new AbortController());
    setLookup("busy");
    const result = await reverseGeocode(point.lat, point.lng, signal);
    if (signal.aborted) return;
    setLookup(result.ok ? "idle" : "failed");
    if (result.address) fillIn(result.address);
  };

  const jumpTo = (point: Point | null) => {
    if (point) setCenter(point);
    void choose(point);
  };

  const handleMyLocation = async () => {
    const found = await geo.request();
    if (found) jumpTo(found);
  };

  return (
    <>
      <PlaceField
        label={t("location.place")}
        value={place.field.value ?? null}
        onChange={jumpTo}
        error={tValidation(t, place.fieldState.error?.message)}
        inputRef={place.field.ref}
      >
        <Button
          size="small"
          startIcon={<MyLocationIcon />}
          disabled={geo.loading}
          onClick={() => void handleMyLocation()}
          sx={{ minHeight: 36 }}
        >
          {geo.loading ? t("location.locating") : t("location.useMyLocation")}
        </Button>
      </PlaceField>
      {geo.error ? (
        <Typography role="alert" variant="body2" color="error">
          {geo.error}
        </Typography>
      ) : null}
      <Box>
        <LocationPickerMap
          center={center}
          selected={place.field.value ?? null}
          onPick={(lat, lng) => void choose({ lat, lng })}
        />
        <Typography variant="body2" sx={{ color: UI.text2, mt: 0.75 }}>
          {t("location.mapHint")}
        </Typography>
      </Box>
      <TextField
        label={t("location.address")}
        inputRef={addressRef}
        {...addressField}
        onChange={(event) => {
          // From now on it is theirs.
          request.current?.abort();
          setLookup("idle");
          addressField.onChange(event);
        }}
        multiline
        error={!!address.fieldState.error}
        helperText={
          lookup === "busy"
            ? t("location.lookingUp")
            : lookup === "failed"
              ? t("location.noAddress")
              : tValidation(t, address.fieldState.error?.message)
        }
        fullWidth
      />
    </>
  );
}
