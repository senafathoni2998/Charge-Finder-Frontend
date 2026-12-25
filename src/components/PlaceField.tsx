import { useRef, useState, type ReactNode, type Ref } from "react";
import {
  Box,
  CircularProgress,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  Stack,
  TextField,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import { useTranslation } from "react-i18next";
import { searchPlaces, type Place } from "../api/geocode";
import { UI, VISUALLY_HIDDEN_SX } from "../theme/theme";
import { parseCoords, pointLabel, type Point } from "../utils/places";

type PlaceFieldProps = {
  label: string;
  value: Point | null;
  onChange: (point: Point | null) => void;
  error?: string;
  inputRef?: Ref<HTMLInputElement>;
  /** Other ways to fill it in. */
  children?: ReactNode;
};

/** A place: found by its name, or by its coordinates. */
export default function PlaceField({
  label,
  value,
  onChange,
  error,
  inputRef,
  children,
}: PlaceFieldProps) {
  const { t } = useTranslation("common");
  const [text, setText] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  // What was last searched for. Anything typed since makes its answer too late.
  const searched = useRef("");
  const group = useRef<HTMLDivElement>(null);

  const handleType = (next: string) => {
    searched.current = "";
    setText(next);
    setPlaces([]);
    setProblem(null);
    setSearching(false);
    if (value) onChange(null);
  };

  const search = async () => {
    const query = text.trim();
    if (value || !query || query === searched.current) return;
    const point = parseCoords(query);
    if (point) {
      onChange(point);
      return;
    }
    searched.current = query;
    setProblem(null);
    setSearching(true);
    const result = await searchPlaces(query);
    if (searched.current !== query) return;
    setSearching(false);
    if (result.ok) {
      setPlaces(result.places);
      if (!result.places.length) setProblem(t("place.none"));
    } else {
      searched.current = "";
      setProblem(result.error);
    }
  };

  const choose = (place: Place) => {
    onChange(place);
    // The list goes away, and the keyboard would be lost with it. On the text field a
    // phone would open its own.
    group.current?.focus();
  };

  const found = value ? [] : places;
  const message = value ? undefined : (problem ?? error);

  return (
    <Box
      ref={group}
      role="group"
      aria-label={label}
      tabIndex={-1}
      sx={{ outline: "none" }}
    >
      <TextField
        label={label}
        value={value ? pointLabel(value) : text}
        onChange={(event) => handleType(event.target.value)}
        // Leaving the field searches, so Enter only has to do that. On a phone it
        // also puts the keyboard away, which would cover the places that come up.
        onBlur={() => void search()}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          (event.target as HTMLInputElement).blur();
        }}
        placeholder={t("place.placeholder")}
        fullWidth
        error={Boolean(message)}
        helperText={message}
        inputRef={inputRef}
        slotProps={{
          htmlInput: { autoComplete: "off", enterKeyHint: "search" },
          formHelperText: { role: problem ? "alert" : undefined },
          input: {
            endAdornment: value ? null : (
              <InputAdornment position="end">
                {searching ? (
                  <CircularProgress size={20} />
                ) : (
                  <IconButton
                    edge="end"
                    aria-label={t("place.search")}
                    onClick={() => void search()}
                  >
                    <SearchIcon />
                  </IconButton>
                )}
              </InputAdornment>
            ),
          },
        }}
      />

      <Box role="status" sx={VISUALLY_HIDDEN_SX}>
        {found.length ? t("place.found", { count: found.length }) : null}
      </Box>
      {found.length ? (
        <List
          disablePadding
          sx={{
            mt: 0.75,
            border: `1px solid ${UI.border}`,
            borderRadius: 3,
            overflow: "hidden",
          }}
        >
          {found.map((place, index) => {
            const [name, ...rest] = place.label.split(",");
            return (
              <ListItem
                key={index}
                disablePadding
                divider={index < found.length - 1}
              >
                <ListItemButton onClick={() => choose(place)} sx={{ py: 0.5 }}>
                  <ListItemText primary={name} secondary={rest.join(",").trim()} />
                </ListItemButton>
              </ListItem>
            );
          })}
        </List>
      ) : null}

      <Stack direction="row" sx={{ mt: 0.5, gap: 0.5, flexWrap: "wrap" }}>
        {children}
      </Stack>
    </Box>
  );
}
