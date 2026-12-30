import { useState } from "react";
import { Alert, Box, Snackbar } from "@mui/material";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { useAppSelector } from "../../app/hooks";
import { SEO } from "../../components";
import { useOpenWay } from "../Route/hooks/useOpenWay";
import CloseStation from "./components/CloseStation";
import ConnectorsSection from "./components/ConnectorsSection";
import OperatorPanel from "./components/OperatorPanel";
import PricingSection from "./components/PricingSection";
import ReportDialog from "./components/ReportDialog";
import ReportsSection from "./components/ReportsSection";
import ShareDialog from "./components/ShareDialog";
import SourceNote from "./components/SourceNote";
import StationColumns from "./components/StationColumns";
import StationOverviewSection from "./components/StationOverviewSection";
import StationPhotos from "./components/StationPhotos";
import type { StationPageData } from "./hooks/useStationPage";
import type { Station } from "./types";
import { shareStation } from "./utils";

/**
 * A station that is really there. This app can say where it is and what drivers found, but
 * not sell anything: whoever runs it does.
 */
export default function RealStation({
  station,
  page: { isWide, data, garage, reports, geo, distanceKm },
}: {
  station: Station;
  page: StationPageData;
}) {
  const { t } = useTranslation("stationDetail");
  const navigate = useNavigate();
  const signedIn = useAppSelector((state) => state.auth.isAuthenticated);
  const isAdmin = useAppSelector((state) => state.auth.role === "admin");
  const { cars } = garage;
  const [opened, setOpened] = useState<"report" | "share" | null>(null);
  const [thanks, setThanks] = useState(false);
  const openWay = useOpenWay();

  const panel = (
    <OperatorPanel station={station} onFindAnother={() => navigate("/")} />
  );
  const rates = <PricingSection station={station} />;

  return (
    <Box sx={{ px: { xs: 2, md: 3 }, py: { xs: 2, md: 3 } }}>
      <SEO title={station.name} />
      <StationColumns
        side={
          isWide ? (
            <>
              {panel}
              {rates}
            </>
          ) : null
        }
      >
        <StationOverviewSection
          station={station}
          isChargingHere={false}
          cars={cars}
          distanceKm={distanceKm}
          onRoute={
            station.source?.gone
              ? undefined
              : () => openWay(station)
          }
          onShare={() => void shareStation(station, () => setOpened("share"))}
          onReport={
            signedIn
              ? () => {
                  // Read again each time: people open the page at home and report at
                  // the station.
                  void geo.request();
                  setOpened("report");
                }
              : undefined
          }
        />
        {isWide ? null : panel}
        <ConnectorsSection station={station} live={false} cars={cars} />
        {isWide ? null : rates}
        <ReportsSection
          result={reports.result}
          onRetry={() => void reports.reload()}
        />
        {isAdmin ? (
          <>
            <StationPhotos
              station={station}
              onChanged={(pictures) => data.change({ pictures })}
              onStale={data.refresh}
            />
            <CloseStation station={station} onChanged={data.refresh} />
          </>
        ) : null}
        {station.source ? <SourceNote source={station.source} /> : null}
      </StationColumns>

      <ReportDialog
        // It is done in somebody's name, so it closes when their session ends.
        open={signedIn && opened === "report"}
        station={station}
        geo={geo}
        distanceKm={distanceKm}
        onClose={() => setOpened(null)}
        onSent={() => {
          setThanks(true);
          // It counts towards the trust score on this page.
          void data.refresh();
          void reports.reload();
        }}
      />
      <ShareDialog
        open={opened === "share"}
        station={station}
        onClose={() => setOpened(null)}
      />
      <Snackbar
        open={thanks}
        autoHideDuration={6000}
        onClose={(_event, reason) => {
          if (reason !== "clickaway") setThanks(false);
        }}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          severity="success"
          variant="filled"
          onClose={() => setThanks(false)}
          sx={{ borderRadius: 3 }}
        >
          {t("checkInDialog.thanks")}
        </Alert>
      </Snackbar>
    </Box>
  );
}
