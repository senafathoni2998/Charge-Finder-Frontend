import type { ReactNode } from "react";
import {
  useController,
  type Control,
  type UseFormReturn,
} from "react-hook-form";
import {
  Box,
  InputAdornment,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import type { StationFormValues } from "../../../forms/schemas";
import { tValidation } from "../../../i18n/validation";
import { UI } from "../../../theme/theme";
import { formatPrice, parsePrice } from "../../../utils/price";
import type { OptionalPrice } from "../stationFormUtils";

const GRID_SX = {
  display: "grid",
  gap: 2,
  gridTemplateColumns: {
    // Two next to each other, unless their labels would be cut off.
    xs: "repeat(auto-fit, minmax(150px, 1fr))",
    md: "repeat(4, minmax(0, 1fr))",
  },
};

function PriceField({
  control,
  name,
  currency,
}: {
  control: Control<StationFormValues>;
  name: "perKwh" | OptionalPrice;
  currency: string;
}) {
  const { t } = useTranslation("addStation");
  const {
    field: { ref, ...field },
    fieldState: { error },
  } = useController({ control, name: `pricing.${name}` });
  return (
    <TextField
      label={t(`pricing.${name}`)}
      inputRef={ref}
      {...field}
      // Shows how the price was understood: "2500" becomes "2.500".
      onBlur={() => {
        const price = parsePrice(field.value);
        if (price >= 0) field.onChange(formatPrice(price));
        field.onBlur();
      }}
      error={!!error}
      helperText={tValidation(t, error?.message)}
      fullWidth
      slotProps={{
        htmlInput: { inputMode: "decimal", autoComplete: "off" },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              {currency === "IDR" ? "Rp" : currency}
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

function PriceGroup({
  title,
  helper,
  children,
}: {
  title: string;
  helper: string;
  children: ReactNode;
}) {
  return (
    <>
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 700, color: UI.text2 }}>
          {title}
        </Typography>
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {helper}
        </Typography>
      </Box>
      <Box sx={GRID_SX}>{children}</Box>
    </>
  );
}

export default function PricingFields({
  form: { control, register, formState },
}: {
  form: UseFormReturn<StationFormValues>;
}) {
  const { t } = useTranslation("addStation");
  const currency = useController({ control, name: "pricing.currency" });
  const { ref: parkingRef, ...parking } = register("pricing.parkingFee");
  // Tickets are only sold in rupiah. A station that has another currency can keep it,
  // or change to rupiah.
  const otherCurrency = formState.defaultValues?.pricing?.currency ?? "IDR";
  const price = { control, currency: currency.field.value };

  return (
    <>
      {otherCurrency !== "IDR" ? (
        <TextField
          {...currency.field}
          label={t("pricing.currency")}
          select
          helperText={t("pricing.onlyIdr")}
          fullWidth
        >
          {[otherCurrency, "IDR"].map((option) => (
            <MenuItem key={option} value={option}>
              {option}
            </MenuItem>
          ))}
        </TextField>
      ) : null}
      <PriceField {...price} name="perKwh" />
      <PriceGroup
        title={t("pricing.optional")}
        helper={t("pricing.optionalHelper")}
      >
        <PriceField {...price} name="fastPerKwh" />
        <PriceField {...price} name="ultraFastPerKwh" />
        <PriceField {...price} name="perMinute" />
        <TextField
          label={t("pricing.parking")}
          inputRef={parkingRef}
          {...parking}
          placeholder={t("pricing.parkingPlaceholder")}
          fullWidth
        />
      </PriceGroup>
      <PriceGroup
        title={t("pricing.serviceFee")}
        helper={t("pricing.serviceFeeHelper")}
      >
        <PriceField {...price} name="fastServiceFee" />
        <PriceField {...price} name="ultraFastServiceFee" />
      </PriceGroup>
    </>
  );
}
