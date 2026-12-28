import { Badge, Box, Chip, IconButton, Stack, Typography } from "@mui/material";
import BatteryAlertIcon from "@mui/icons-material/BatteryAlert";
import DirectionsCarIcon from "@mui/icons-material/DirectionsCar";
import TuneIcon from "@mui/icons-material/Tune";
import type { ReactElement, ReactNode, Ref } from "react";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import { LEGEND, statusColor } from "../../../utils/map";
import { CONNECTOR_OPTIONS, STATUS_OPTIONS } from "../constants";
import type { FilterControlsProps } from "../types";
import { countActiveFilters } from "../utils";
import SearchField from "./SearchField";
import StatusDot from "./StatusDot";

const FLOATING_SX = {
  backgroundColor: UI.surface,
  border: `1px solid ${UI.border}`,
  boxShadow: "0 6px 18px rgba(10,10,16,0.10)",
};

// A filter that is either on or off, or without `active` something else to do.
function QuickFilter({
  label,
  icon,
  active,
  onClick,
  ref,
}: {
  label: string;
  icon?: ReactElement;
  active?: boolean;
  onClick: () => void;
  ref?: Ref<HTMLElement>;
}) {
  return (
    <Chip
      ref={ref as Ref<HTMLDivElement>}
      clickable
      label={label}
      icon={icon}
      aria-pressed={active}
      onClick={onClick}
      sx={{
        ...FLOATING_SX,
        flexShrink: 0,
        height: 36,
        borderRadius: 999,
        color: UI.text,
        fontWeight: 700,
        "& .MuiChip-icon": { ml: 1.5, mr: -0.5, color: UI.text2 },
        "&:hover": { backgroundColor: UI.surface },
        ...(active && {
          borderColor: UI.brand,
          backgroundColor: UI.brandTint,
          "&:hover, &:focus": { backgroundColor: UI.brandTint },
        }),
      }}
    />
  );
}

// What the colours of real stations mean. There is no filter that says it.
function RealLegend() {
  const { t } = useTranslation();
  return (
    <Stack
      direction="row"
      spacing={1.25}
      sx={{
        ...FLOATING_SX,
        flexShrink: 0,
        alignItems: "center",
        px: 1.5,
        borderRadius: 999,
      }}
    >
      {LEGEND.real.map(({ label, color }) => (
        <Stack
          key={label}
          direction="row"
          spacing={0.75}
          sx={{ alignItems: "center" }}
        >
          <StatusDot color={color} />
          <Typography
            variant="caption"
            sx={{ color: UI.text2, fontWeight: 700, whiteSpace: "nowrap" }}
          >
            {t(label)}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}

type PhoneSearchBarProps = Pick<
  FilterControlsProps,
  "filterValues" | "filterActions" | "carState"
> & {
  onOpenFilters: () => void;
  /** What is left in the battery, when that is little. */
  batteryPercent?: number | null;
  onLowBattery?: () => void;
  /** Goes below it, over the map. */
  notice?: ReactNode;
  /** The switch to the samples. */
  samplesRef?: Ref<HTMLElement>;
};

/**
 * Search and the most used filters, floating over the top of the phone map. The
 * dots on the availability filters match the markers, so they are the legend of the
 * samples too.
 */
export default function PhoneSearchBar({
  filterValues,
  filterActions,
  carState,
  onOpenFilters,
  batteryPercent = null,
  onLowBattery,
  notice,
  samplesRef,
}: PhoneSearchBarProps) {
  const { t } = useTranslation("mainPage");
  const { query, status, connectorSet, useCarFilter, samples } = filterValues;
  const { activeCar } = carState;
  const activeCount = countActiveFilters(filterValues);

  return (
    <Stack spacing={1} useFlexGap>
      <Stack direction="row" spacing={1}>
        <SearchField
          value={query}
          onChange={filterActions.onQueryChange}
          sx={{
            "& .MuiOutlinedInput-root": {
              ...FLOATING_SX,
              height: 48,
              borderRadius: 4,
              "& fieldset": { border: "none" },
              "&.Mui-focused": { borderColor: UI.brand },
            },
          }}
        />
        <IconButton
          onClick={onOpenFilters}
          aria-label={
            activeCount
              ? t("filters.openActive", { count: activeCount })
              : t("filters.title")
          }
          sx={{
            ...FLOATING_SX,
            width: 48,
            height: 48,
            flexShrink: 0,
            borderRadius: 4,
            color: UI.text,
            "&:hover": { backgroundColor: UI.surface },
          }}
        >
          <Badge
            badgeContent={activeCount}
            sx={{
              "& .MuiBadge-badge": {
                backgroundColor: UI.brand,
                color: "white",
              },
            }}
          >
            <TuneIcon />
          </Badge>
        </IconButton>
      </Stack>

      {/* Runs to the edges of the screen so it reads as something to swipe. */}
      <Box
        sx={{
          display: "flex",
          gap: 1,
          mx: -1.5,
          px: 1.5,
          pb: 1,
          overflowX: "auto",
          scrollbarWidth: "none",
          "&::-webkit-scrollbar": { display: "none" },
        }}
      >
        {batteryPercent !== null && onLowBattery ? (
          <QuickFilter
            label={t("lowBattery.chip", { percent: batteryPercent })}
            icon={<BatteryAlertIcon fontSize="small" />}
            onClick={onLowBattery}
          />
        ) : null}
        {samples
          ? STATUS_OPTIONS.map(({ value, labelKey }) => (
              <QuickFilter
                key={value}
                label={t(labelKey)}
                icon={<StatusDot color={statusColor(value)} />}
                active={status === value}
                onClick={() =>
                  filterActions.onStatusChange(status === value ? "" : value)
                }
              />
            ))
          : null}
        {activeCar?.connectorTypes.length ? (
          <QuickFilter
            label={t("car.fits", { car: activeCar.name })}
            icon={<DirectionsCarIcon fontSize="small" />}
            active={useCarFilter}
            onClick={() => filterActions.onToggleUseCarFilter(!useCarFilter)}
          />
        ) : null}
        {/* With the car filter on, the car has already decided the connector. */}
        {useCarFilter
          ? null
          : CONNECTOR_OPTIONS.map((connector) => (
              <QuickFilter
                key={connector}
                label={connector}
                active={connectorSet.has(connector)}
                onClick={() => filterActions.onToggleConnector(connector)}
              />
            ))}
        <QuickFilter
          ref={samplesRef}
          label={t("samples.label")}
          active={samples}
          onClick={() => filterActions.onSamplesChange(!samples)}
        />
        {samples ? null : <RealLegend />}
      </Box>

      <Stack spacing={1} sx={{ pb: 1, "&:empty": { display: "none" } }}>
        {notice}
      </Stack>
    </Stack>
  );
}
