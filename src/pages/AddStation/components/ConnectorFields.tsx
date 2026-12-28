import { useState } from "react";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";
import {
  Box,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import { useTranslation } from "react-i18next";
import type { StationFormValues } from "../../../forms/schemas";
import { tValidation } from "../../../i18n/validation";
import { UI } from "../../../theme/theme";
import { CONNECTOR_OPTIONS } from "../../MainPage/constants";

type ConnectorFieldsProps = {
  form: UseFormReturn<StationFormValues>;
  index: number;
  /** Left out for the only connector: a station needs one. */
  onRemove?: () => void;
};

export default function ConnectorFields({
  form,
  index,
  onRemove,
}: ConnectorFieldsProps) {
  const { t } = useTranslation("addStation");
  const {
    control,
    register,
    setValue,
    formState: { errors },
  } = form;
  const name = `connectors.${index}` as const;
  const [ports, free] = useWatch({
    control,
    name: [`${name}.ports`, `${name}.availablePorts`],
  });
  // How many ports are not free. The number of free ports follows from it, until somebody
  // types that number themselves: then it is null.
  const [taken, setTaken] = useState<number | null>(Number(ports) - Number(free));
  const title = t("connectors.item", { number: index + 1 });

  const number = (
    key: "powerKW" | "ports" | "availablePorts",
    label: string,
    { ref, ...field } = register(`${name}.${key}`),
  ) => {
    const error = errors.connectors?.[index]?.[key];
    return (
      <TextField
        label={label}
        type="number"
        inputRef={ref}
        {...field}
        error={!!error}
        helperText={tValidation(t, error?.message)}
        slotProps={{ htmlInput: { min: 0, step: "any" } }}
        fullWidth
      />
    );
  };

  return (
    <Box
      role="group"
      aria-label={title}
      sx={{
        p: 1.5,
        borderRadius: 3,
        border: `1px solid ${UI.border2}`,
        backgroundColor: "rgba(10,10,16,0.02)",
      }}
    >
      <Stack
        direction="row"
        sx={{
          alignItems: "center",
          justifyContent: "space-between",
          minHeight: 40,
          mb: 1,
        }}
      >
        <Typography sx={{ fontWeight: 700, color: UI.text2, fontSize: 14 }}>
          {title}
        </Typography>
        {onRemove ? (
          <IconButton
            aria-label={t("connectors.remove", { number: index + 1 })}
            onClick={onRemove}
          >
            <DeleteOutlineIcon fontSize="small" />
          </IconButton>
        ) : null}
      </Stack>
      <Box
        sx={{
          display: "grid",
          gap: 1.5,
          gridTemplateColumns: {
            xs: "repeat(2, minmax(0, 1fr))",
            sm: "repeat(4, minmax(0, 1fr))",
          },
        }}
      >
        <Controller
          name={`${name}.type`}
          control={control}
          render={({ field }) => (
            <TextField {...field} label={t("fields.type")} select fullWidth>
              {CONNECTOR_OPTIONS.map((type) => (
                <MenuItem key={type} value={type}>
                  {type}
                </MenuItem>
              ))}
            </TextField>
          )}
        />
        {number("powerKW", t("fields.powerKw"))}
        {number(
          "ports",
          t("fields.ports"),
          register(`${name}.ports`, {
            deps: `${name}.availablePorts`,
            onChange: (event) => {
              if (taken === null) return;
              const left = Math.max(0, Number(event.target.value) - taken);
              setValue(`${name}.availablePorts`, String(left));
            },
          }),
        )}
        {number(
          "availablePorts",
          t("fields.availablePorts"),
          register(`${name}.availablePorts`, {
            onChange: (event) => setTaken(event.target.value === ports ? 0 : null),
          }),
        )}
      </Box>
    </Box>
  );
}
