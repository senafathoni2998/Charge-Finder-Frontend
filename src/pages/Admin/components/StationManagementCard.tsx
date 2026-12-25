import { useState } from "react";
import { Button, Skeleton, Stack, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import TuneIcon from "@mui/icons-material/Tune";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { deleteStation } from "../../../api/adminStations";
import { ConfirmDialog, LoadError, SectionCard } from "../../../components";
import type { ConnectorType, Station } from "../../../models/model";
import { UI } from "../../../theme/theme";
import { hasConnector } from "../../../utils/distance";
import SearchField from "../../MainPage/components/SearchField";
import { CONNECTOR_OPTIONS } from "../../MainPage/constants";
import type { StationFilterStatus } from "../types";
import LongList from "./LongList";
import StationFiltersPanel from "./StationFiltersPanel";
import StationListItem from "./StationListItem";

type StationManagementCardProps = {
  /** Null until they are loaded. */
  stations: Station[] | null;
  error?: string;
  onReload: () => Promise<void>;
};

/** All stations: find one, change it, delete it, or add another. */
export default function StationManagementCard({
  stations,
  error,
  onReload,
}: StationManagementCardProps) {
  const { t } = useTranslation("admin");
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [status, setStatus] = useState<StationFilterStatus>("");
  const [connectors, setConnectors] = useState(new Set<ConnectorType>());
  const [minKW, setMinKW] = useState(0);
  // The station that the question is about. Stays while the question closes.
  const [chosen, setChosen] = useState<Station | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filterCount = [status, connectors.size, minKW].filter(Boolean).length;
  const needle = query.trim().toLowerCase();
  const found = (stations ?? [])
    .filter(
      (station) =>
        [station.name, station.address, station.id].some((text) =>
          text.toLowerCase().includes(needle),
        ) &&
        (!status || station.status === status) &&
        hasConnector(station.connectors, connectors, minKW),
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  const toggleConnector = (type: ConnectorType) => {
    const next = new Set(connectors);
    if (!next.delete(type)) next.add(type);
    setConnectors(next);
  };

  const resetFilters = () => {
    setStatus("");
    setConnectors(new Set());
    setMinKW(0);
  };

  const handleDelete = async () => {
    if (!chosen) return null;
    const answer = await deleteStation(chosen.id);
    if (!answer.ok) {
      // It can have worked all the same, or somebody else was first.
      void onReload();
      return answer.error ?? t("errors.deleteStation");
    }
    await onReload();
    return null;
  };

  return (
    <SectionCard
      title={t("stationCard.title")}
      right={
        <Button
          component={Link}
          to="/admin/stations/new"
          variant="contained"
          startIcon={<AddIcon />}
        >
          {t("stationCard.add")}
        </Button>
      }
    >
      <Stack direction="row" spacing={1}>
        <SearchField
          label={t("stationCard.search")}
          placeholder={t("stationCard.searchPlaceholder")}
          value={query}
          onChange={setQuery}
        />
        <Button
          variant="outlined"
          startIcon={<TuneIcon />}
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen(!filtersOpen)}
          sx={{ flexShrink: 0 }}
        >
          {filterCount
            ? t("stationCard.filtersActive", { count: filterCount })
            : t("stationCard.filters")}
        </Button>
      </Stack>

      <StationFiltersPanel
        open={filtersOpen}
        statusFilter={status}
        onStatusFilterChange={setStatus}
        connectorOptions={CONNECTOR_OPTIONS}
        connectorSet={connectors}
        onToggleConnector={toggleConnector}
        minKW={minKW}
        onMinKWChange={setMinKW}
        filtersActiveCount={filterCount}
        onResetFilters={resetFilters}
      />

      {error ? (
        <LoadError message={error} onRetry={() => void onReload()} />
      ) : !stations ? (
        <Skeleton variant="rounded" height={240} sx={{ borderRadius: 3 }} />
      ) : found.length ? (
        <LongList items={found}>
          {(station) => (
            <StationListItem
              station={station}
              onDelete={() => {
                setChosen(station);
                setDeleting(true);
              }}
            />
          )}
        </LongList>
      ) : (
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {stations.length ? t("stationCard.noMatch") : t("stationCard.empty")}
        </Typography>
      )}

      <ConfirmDialog
        open={deleting}
        title={t("deleteStation.title", { name: chosen?.name })}
        message={t("deleteStation.message")}
        confirmLabel={t("actions.delete", { ns: "common" })}
        onConfirm={handleDelete}
        onClose={() => setDeleting(false)}
      />
    </SectionCard>
  );
}
