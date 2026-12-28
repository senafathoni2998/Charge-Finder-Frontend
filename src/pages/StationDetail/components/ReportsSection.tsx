import { useId, type ReactNode } from "react";
import { Box, Button, Skeleton, Stack, Typography } from "@mui/material";
import CancelIcon from "@mui/icons-material/Cancel";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import DoNotDisturbOnIcon from "@mui/icons-material/DoNotDisturbOn";
import WatchLaterIcon from "@mui/icons-material/WatchLater";
import { useTranslation } from "react-i18next";
import type {
  CheckInOutcome,
  StationReports,
  StationReportsResult,
} from "../../../api/checkIns";
import { SectionCard } from "../../../components";
import { UI } from "../../../theme/theme";
import { formatTimeAgo } from "../../../utils/time";

const ICONS: Record<CheckInOutcome, ReactNode> = {
  WORKING: <CheckCircleIcon sx={{ fontSize: 18, color: "#1B7A48" }} />,
  OCCUPIED: <WatchLaterIcon sx={{ fontSize: 18, color: "#8A6108" }} />,
  BROKEN: <CancelIcon sx={{ fontSize: 18, color: "#B3261E" }} />,
  INACCESSIBLE: <DoNotDisturbOnIcon sx={{ fontSize: 18, color: "#B3261E" }} />,
};
const OUTCOMES = Object.keys(ICONS) as CheckInOutcome[];

type ReportsSectionProps = {
  /** Null while it is loading. */
  result: StationReportsResult | null;
  onRetry: () => void;
};

/**
 * What drivers found here lately, and when. The score at the top of the page puts two
 * months in one number, which does not say when somebody last made sure.
 */
export default function ReportsSection({ result, onRetry }: ReportsSectionProps) {
  const { t } = useTranslation("stationDetail");
  const reports = result?.reports;

  return (
    <SectionCard
      title={t("reports.title")}
      subtitle={
        reports?.people
          ? t("reports.subtitle", { days: reports.days })
          : undefined
      }
    >
      {!result ? (
        <Skeleton variant="rounded" height={48} />
      ) : !reports ? (
        <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {result.error}
          </Typography>
          <Button variant="outlined" onClick={onRetry}>
            {t("page.retry")}
          </Button>
        </Stack>
      ) : reports.people ? (
        <Reports {...reports} />
      ) : (
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t("reports.none", { days: reports.days })}
        </Typography>
      )}
    </SectionCard>
  );
}

function Reports({ people, outcomes, latest }: StationReports) {
  const { t } = useTranslation("stationDetail");
  const nameOf = (outcome: CheckInOutcome) =>
    t(`checkInDialog.outcome.${outcome.toLowerCase()}`);
  // Counting a list that already has everybody on it adds nothing.
  const complete = people <= latest.length;

  return (
    <Stack spacing={1.5}>
      {complete ? null : (
        <Items title={t("reports.people", { count: people })} inline>
          {OUTCOMES.filter((outcome) => outcomes[outcome]).map((outcome) => (
            <Item key={outcome} icon={ICONS[outcome]}>
              {nameOf(outcome)}: {outcomes[outcome]}
            </Item>
          ))}
        </Items>
      )}
      <Items title={complete ? undefined : t("reports.latest")}>
        {latest
          .filter(({ outcome }) => outcome in ICONS)
          .map(({ outcome, connectorType, createdAt }, index) => (
            <Item
              key={index}
              icon={ICONS[outcome]}
              when={formatTimeAgo(createdAt)}
            >
              {nameOf(outcome)}
              {connectorType ? ` (${connectorType})` : null}
            </Item>
          ))}
      </Items>
    </Stack>
  );
}

function Items({
  title,
  inline = false,
  children,
}: {
  title?: string;
  /** Next to each other as far as they fit. */
  inline?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <Box>
      {title ? (
        <Typography
          id={titleId}
          variant="body2"
          sx={{ fontWeight: 800, color: UI.text2, mb: 0.75 }}
        >
          {title}
        </Typography>
      ) : null}
      <Box
        component="ul"
        aria-labelledby={title ? titleId : undefined}
        sx={{
          m: 0,
          p: 0,
          listStyle: "none",
          display: "flex",
          flexDirection: inline ? "row" : "column",
          flexWrap: "wrap",
          columnGap: 2,
          rowGap: 0.75,
        }}
      >
        {children}
      </Box>
    </Box>
  );
}

function Item({
  icon,
  when,
  children,
}: {
  icon: ReactNode;
  when?: string;
  children: ReactNode;
}) {
  return (
    <Stack
      component="li"
      direction="row"
      spacing={0.75}
      sx={{ alignItems: "center", color: UI.text }}
    >
      {icon}
      <Typography variant="body2" sx={{ flex: 1, fontWeight: 700 }}>
        {children}
      </Typography>
      {when ? (
        <Typography variant="body2" sx={{ color: UI.text2, whiteSpace: "nowrap" }}>
          {when}
        </Typography>
      ) : null}
    </Stack>
  );
}
