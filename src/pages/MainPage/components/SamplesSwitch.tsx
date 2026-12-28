import { FormControlLabel, Switch, Typography } from "@mui/material";
import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";

/** Shows the samples instead of the stations that are really there. */
export default function SamplesSwitch({
  checked,
  inputRef,
  onChange,
}: {
  checked: boolean;
  inputRef?: Ref<HTMLElement>;
  onChange: (checked: boolean) => void;
}) {
  const { t } = useTranslation("mainPage");
  return (
    <FormControlLabel
      labelPlacement="start"
      control={
        <Switch
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          slotProps={{ input: { ref: inputRef as Ref<HTMLInputElement> } }}
        />
      }
      label={
        <>
          <Typography variant="body2" sx={{ color: UI.text, fontWeight: 700 }}>
            {t("samples.label")}
          </Typography>
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("samples.hint")}
          </Typography>
        </>
      }
      sx={{ mx: 0, justifyContent: "space-between" }}
    />
  );
}
