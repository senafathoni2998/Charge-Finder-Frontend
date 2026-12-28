import { useEffect, useMemo, useState } from "react";
import { Alert, Box, Snackbar, Typography } from "@mui/material";
import EvStationIcon from "@mui/icons-material/EvStation";
import PeopleIcon from "@mui/icons-material/People";
import VerifiedUserIcon from "@mui/icons-material/VerifiedUser";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { fetchStationIssues } from "../../api/adminStations";
import { fetchStations } from "../../api/stations";
import { fetchUsers } from "../../api/users";
import { useRequest } from "../../hooks/useRequest";
import { UI } from "../../theme/theme";
import AdminLayout from "./components/AdminLayout";
import StationIssuesCard from "./components/StationIssuesCard";
import StationManagementCard from "./components/StationManagementCard";
import StatsGrid from "./components/StatsGrid";
import UserManagementCard from "./components/UserManagementCard";
import type { AdminUser } from "./types";
import { normalizeAdminUser } from "./utils";

const loadStations = (signal?: AbortSignal) =>
  fetchStations({ signal, fresh: true });

/** What only admins can change: the stations and the accounts. */
export default function AdminPage() {
  const { t } = useTranslation("admin");
  const navigate = useNavigate();
  const { pathname, state } = useLocation();
  // The station or user that a form has just saved.
  const [saved] = useState<string | undefined>(state?.saved);
  const [noteOpen, setNoteOpen] = useState(Boolean(saved));
  const stationsRequest = useRequest(loadStations);
  const issuesRequest = useRequest(fetchStationIssues);
  const usersRequest = useRequest(fetchUsers);

  // Reloading the page should not say it again.
  useEffect(() => {
    if (state) navigate(pathname, { replace: true, state: null });
  }, [navigate, pathname, state]);

  const stations = stationsRequest.result?.ok
    ? stationsRequest.result.stations
    : null;
  // Whoever signed up last comes first. The server has them the other way around.
  const users = useMemo(
    () =>
      usersRequest.result?.ok
        ? usersRequest.result.users
            .map((user) => normalizeAdminUser(t, user))
            .filter((user): user is AdminUser => !!user)
            .reverse()
        : null,
    [usersRequest.result, t],
  );
  const totalUsers = usersRequest.result?.total ?? 0;
  const suspended = users?.filter((user) => user.status === "suspended").length;
  const available = stations?.filter((s) => s.status === "AVAILABLE").length;

  return (
    <AdminLayout>
      <Box>
        <Typography
          component="h1"
          sx={{ fontWeight: 950, color: UI.text, fontSize: { xs: 24, sm: 30 } }}
        >
          {t("header.title")}
        </Typography>
        <Typography sx={{ color: UI.text2 }}>{t("header.subtitle")}</Typography>
      </Box>

      <StatsGrid
        label={t("stats.title")}
        stats={[
          {
            label: t("stats.stations"),
            value: stations?.length,
            caption: available && t("stats.available", { count: available }),
            icon: <EvStationIcon fontSize="small" />,
          },
          {
            label: t("stats.offline"),
            value: stations?.filter((s) => s.status === "OFFLINE").length,
            icon: <WarningAmberIcon fontSize="small" />,
          },
          {
            label: t("stats.users"),
            value: users ? totalUsers : undefined,
            caption: suspended && t("stats.suspended", { count: suspended }),
            icon: <PeopleIcon fontSize="small" />,
          },
          {
            label: t("stats.admins"),
            value: users?.filter((user) => user.role === "admin").length,
            icon: <VerifiedUserIcon fontSize="small" />,
          },
        ]}
      />

      <StationIssuesCard
        result={issuesRequest.result}
        onRetry={() => void issuesRequest.reload()}
      />

      <Box
        sx={{
          display: "grid",
          gap: 2.5,
          alignItems: "start",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            lg: "minmax(0, 1.35fr) minmax(0, 1fr)",
          },
        }}
      >
        <StationManagementCard
          stations={stations}
          error={stationsRequest.result?.error}
          onReload={() => {
            void issuesRequest.reload();
            return stationsRequest.reload();
          }}
        />
        <UserManagementCard
          users={users}
          total={totalUsers}
          error={usersRequest.result?.error}
          onReload={usersRequest.reload}
        />
      </Box>

      <Snackbar
        open={noteOpen}
        autoHideDuration={6000}
        onClose={() => setNoteOpen(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          severity="success"
          variant="filled"
          onClose={() => setNoteOpen(false)}
        >
          {t("saved", { name: saved })}
        </Alert>
      </Snackbar>
    </AdminLayout>
  );
}
