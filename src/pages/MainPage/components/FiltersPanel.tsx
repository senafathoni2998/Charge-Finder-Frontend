import { useState, type ReactNode, type Ref } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import { statusColor } from "../../../utils/map";
import { STATUS_OPTIONS } from "../constants";
import type {
  FilterControlsProps,
  FilterStatus,
  StationsState,
  StationWithDistance,
} from "../types";
import { filterSummary } from "../utils";
import FilterControls from "./FilterControls";
import SamplesSwitch from "./SamplesSwitch";
import SearchField from "./SearchField";
import StationsList from "./StationsList";
import StatusDot from "./StatusDot";

export type {
  FiltersPanelActions,
  FiltersPanelAuthState,
  FiltersPanelCarState,
  FiltersPanelValues,
} from "../types";

export interface FiltersPanelProps extends FilterControlsProps {
  stations: StationWithDistance[];
  selectedId: string | null;
  onFocusStation: (station: StationWithDistance) => void;
  stationsState?: StationsState;
  /** Goes above the stations. */
  notice?: ReactNode;
  /** The switch to the samples. */
  samplesRef?: Ref<HTMLElement>;
}

const ACCORDION_SX = {
  border: `1px solid ${UI.border2}`,
  borderRadius: 3,
  backgroundColor: "rgba(255,255,255,0.7)",
  boxShadow: "none",
  "&:before": { display: "none" },
};

const ACCORDION_SUMMARY_SX = {
  px: 1.5,
  minHeight: 48,
  "&.Mui-expanded": { minHeight: 48 },
  "& .MuiAccordionSummary-content": { margin: "8px 0", minWidth: 0 },
};

const ACCORDION_DETAILS_SX = { px: 1.5, pb: 1.5, pt: 0 };

/**
 * The sidebar on wide screens: search, availability as far as that is known, the other
 * filters folded into one line, and the stations.
 */
export default function FiltersPanel({
  stations,
  selectedId,
  onFocusStation,
  stationsState,
  notice,
  samplesRef,
  ...filters
}: FiltersPanelProps) {
  const { t } = useTranslation("mainPage");
  const { filterValues, filterActions, carState } = filters;
  // Folded to begin with, so the stations are on screen without scrolling.
  const [expanded, setExpanded] = useState(false);

  return (
    <Box sx={{ p: 2.25 }}>
      <Stack spacing={1.75}>
        <SearchField
          value={filterValues.query}
          onChange={filterActions.onQueryChange}
        />

        {filterValues.samples ? (
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            aria-label={t("filters.availability")}
            value={filterValues.status}
            onChange={(_, value) =>
              filterActions.onStatusChange((value ?? "") as FilterStatus)
            }
            sx={{
              "& .MuiToggleButton-root": {
                gap: 0.75,
                px: 0.5,
                whiteSpace: "nowrap",
              },
            }}
          >
            <ToggleButton value="">{t("filters.all")}</ToggleButton>
            {STATUS_OPTIONS.map(({ value, labelKey }) => (
              <ToggleButton key={value} value={value}>
                <StatusDot color={statusColor(value)} />
                {t(labelKey)}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        ) : null}

        <Accordion
          disableGutters
          expanded={expanded}
          onChange={(_, next) => setExpanded(next)}
          sx={ACCORDION_SX}
        >
          <AccordionSummary
            expandIcon={<ExpandMoreIcon />}
            sx={ACCORDION_SUMMARY_SX}
          >
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 900, color: UI.text }}>
                {t("filters.title")}
              </Typography>
              {expanded ? null : (
                <Typography variant="body2" noWrap sx={{ color: UI.text2 }}>
                  {filterSummary({
                    ...filterValues,
                    carName: carState.activeCar?.name,
                  })}
                </Typography>
              )}
            </Box>
          </AccordionSummary>
          <AccordionDetails sx={ACCORDION_DETAILS_SX}>
            <FilterControls {...filters} />
          </AccordionDetails>
        </Accordion>

        <SamplesSwitch
          inputRef={samplesRef}
          checked={filterValues.samples}
          onChange={filterActions.onSamplesChange}
        />

        {notice}

        <StationsList
          stations={stations}
          selectedId={selectedId}
          onFocusStation={onFocusStation}
          {...stationsState}
        />
      </Stack>
    </Box>
  );
}
