import { useId } from "react";
import { Box, Button, Skeleton, Stack, Typography } from "@mui/material";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import type {
  StationIssue,
  StationIssuesResult,
  StationWithIssues,
} from "../../../api/adminStations";
import { LoadError, LongList, SectionCard, Tag } from "../../../components";
import { UI } from "../../../theme/theme";
import { formatCurrency, formatDistance } from "../../../utils/distance";
import { formatAmount } from "../../../utils/energy";
import { formatSlot, formatTimeAgo } from "../../../utils/time";

/** One sentence that says what is odd. Null for what only a newer server knows. */
const explain = (issue: StationIssue, t: TFunction<"admin">): string | null => {
  // By the name that the field has in the form, so that it is easy to find there.
  const field = (name: string) => t(`pricing.${name}`, { ns: "addStation" });
  const rupiah = (amount: number) => formatCurrency("IDR", amount);

  switch (issue.kind) {
    case "reportedBroken":
      return t("issues.reportedBroken", {
        bad: issue.bad,
        count: issue.people,
        when: formatTimeAgo(issue.latest),
      });
    case "closedReserved":
      return t("issues.closedReserved", {
        count: issue.reservations,
        when: formatSlot(issue.first),
      });
    case "closedInUse":
      return t("issues.closedInUse", { count: issue.cars });
    case "abroad":
      // Not as "lng": that is where i18next looks for a language.
      return t("issues.abroad", { place: `${issue.lat}, ${issue.lng}` });
    case "notOnMap":
      return t("issues.notOnMap");
    case "price":
      return t("issues.price", {
        field: field(issue.field),
        amount: rupiah(issue.amount),
      });
    case "serviceFee":
      return t("issues.serviceFee", {
        field: field(issue.field),
        amount: rupiah(issue.amount),
        most: rupiah(issue.most),
      });
    case "freePorts":
      return t("issues.freePorts", {
        type: issue.connectorType,
        recorded: issue.recorded,
        possible: issue.possible,
      });
    case "looksFull":
      return t("issues.looksFull", { when: formatTimeAgo(issue.since) });
    case "power":
      return t("issues.power", {
        type: issue.connectorType,
        power: formatAmount(issue.powerKW),
      });
    case "twin":
      return t("issues.twin", {
        address: issue.address,
        distance: formatDistance(issue.distanceKm),
      });
    default:
      return null;
  }
};

/** Stations with something in their data that is probably wrong, the worst first. */
export default function StationIssuesCard({
  result,
  onRetry,
}: {
  /** Null until it is loaded. */
  result: StationIssuesResult | null;
  onRetry: () => void;
}) {
  const { t } = useTranslation("admin");

  return (
    <SectionCard
      title={t("issues.title")}
      subtitle={result?.found ? t("issues.subtitle") : undefined}
    >
      {!result ? (
        <Skeleton variant="rounded" height={64} sx={{ borderRadius: 3 }} />
      ) : !result.ok ? (
        <LoadError message={result.error ?? ""} onRetry={onRetry} />
      ) : result.stations.length ? (
        <>
          <LongList items={result.stations} first={5}>
            {(station) => <Item station={station} />}
          </LongList>
          {result.found > result.stations.length ? (
            <Typography variant="body2" sx={{ color: UI.text2 }}>
              {t("issues.worst", { count: result.found })}
            </Typography>
          ) : null}
        </>
      ) : (
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t("issues.none", { count: result.checked })}
        </Typography>
      )}
    </SectionCard>
  );
}

function Item({
  station: { id, name, address, issues, real, closed },
}: {
  station: StationWithIssues;
}) {
  const { t } = useTranslation("admin");
  const nameId = useId();
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
      <Box sx={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
        <Stack
          direction="row"
          useFlexGap
          sx={{ alignItems: "center", flexWrap: "wrap", columnGap: 1 }}
        >
          <Typography
            id={nameId}
            component="h3"
            sx={{ fontWeight: 800, color: UI.text }}
          >
            {name}
          </Typography>
          {closed ? <Tag label={t("issues.closed")} /> : null}
        </Stack>
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {address}
        </Typography>
        <Box
          component="ul"
          aria-labelledby={nameId}
          sx={{ m: 0, mt: 0.75, pl: 2.25, color: UI.text }}
        >
          {issues.map((issue, index) => {
            const text = explain(issue, t);
            const notes = issue.kind === "reportedBroken" ? issue.notes : [];
            return text ? (
              <Typography key={index} component="li" variant="body2">
                {[text, ...notes.map((note) => `“${note}”`)].join(" ")}
              </Typography>
            ) : null;
          })}
        </Box>
      </Box>
      <Button
        component={Link}
        // A real one has no form. What can be done about it is on its own page.
        to={real ? `/station/${id}` : `/admin/stations/${id}/edit`}
        variant="outlined"
        size="small"
        aria-label={t(real ? "issues.open" : "issues.edit", { name })}
      >
        {t(real ? "actions.open" : "actions.edit", { ns: "common" })}
      </Button>
    </Stack>
  );
}
