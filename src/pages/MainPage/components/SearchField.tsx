import { useState } from "react";
import { IconButton, InputAdornment, TextField } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";

type SearchFieldProps = {
  value: string;
  onChange: (value: string) => void;
  /** Read out for the field. Defaults to searching for stations on the map. */
  label?: string;
  placeholder?: string;
  sx?: SxProps<Theme>;
};

// Filters a list by the text that is typed.
export default function SearchField({
  value,
  onChange,
  label,
  placeholder,
  sx,
}: SearchFieldProps) {
  const { t } = useTranslation("mainPage");
  // The text while the field has focus. `value` lives in the address bar and comes
  // back a moment after each keystroke; showing that echo while typing moved the
  // caret to the end and swallowed letters.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? value;

  const handleChange = (next: string) => {
    if (draft !== null) setDraft(next);
    onChange(next);
  };

  return (
    <TextField
      fullWidth
      size="small"
      placeholder={placeholder ?? t("search.placeholder")}
      value={text}
      onFocus={() => setDraft(value)}
      onBlur={() => setDraft(null)}
      onChange={(event) => handleChange(event.target.value)}
      onKeyDown={(event) => {
        // Results update while typing, so Enter only has to put the keyboard away.
        if (event.key === "Enter") (event.target as HTMLElement).blur();
      }}
      slotProps={{
        htmlInput: {
          "aria-label": label ?? t("search.label"),
          enterKeyHint: "search",
        },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon />
            </InputAdornment>
          ),
          endAdornment: text ? (
            <InputAdornment position="end">
              <IconButton
                edge="end"
                size="small"
                aria-label={t("search.clear")}
                // Keep the focus, and the phone's keyboard, in the field.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => handleChange("")}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </InputAdornment>
          ) : null,
        },
      }}
      sx={[
        {
          "& .MuiOutlinedInput-root": {
            backgroundColor: "rgba(10,10,16,0.04)",
            borderRadius: 3,
          },
          "& .MuiOutlinedInput-input": { textOverflow: "ellipsis" },
          "& input::placeholder": { color: UI.text3, opacity: 1 },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  );
}
