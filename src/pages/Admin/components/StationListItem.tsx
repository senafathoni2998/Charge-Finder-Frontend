import { Box, Link, Stack, Typography } from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import EditIcon from "@mui/icons-material/Edit";
import { Link as RouterLink, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { RowMenu } from "../../../components";
import type { Station } from "../../../models/model";
import { UI } from "../../../theme/theme";
import { stationPorts } from "../../../utils/distance";
import { formatTimeAgo } from "../../../utils/time";
import StatusChip from "../../MainPage/components/StatusChip";

/** One station in the admin list. Its name leads to the form that changes it. */
export default function StationListItem({
  station,
  onDelete,
}: {
  station: Station;
  onDelete: () => void;
}) {
  const { t } = useTranslation("admin");
  const navigate = useNavigate();
  const { free, total } = stationPorts(station.connectors);
  const types = [...new Set(station.connectors.map((c) => c.type))];
  const updated = formatTimeAgo(station.lastUpdatedISO);
  const editPath = `/admin/stations/${station.id}/edit`;

  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack
          direction="row"
          useFlexGap
          spacing={1}
          sx={{ alignItems: "center", flexWrap: "wrap" }}
        >
          <Typography component="h3" sx={{ fontWeight: 800 }}>
            <Link
              component={RouterLink}
              to={editPath}
              underline="hover"
              sx={{ color: UI.text, overflowWrap: "anywhere" }}
            >
              {station.name}
            </Link>
          </Typography>
          <StatusChip status={station.status} />
        </Stack>
        <Typography variant="body2" sx={{ color: UI.text2, mt: 0.5 }}>
          {station.address}
        </Typography>
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {[t("stationItem.ports", { free, total }), ...types].join(", ")}
        </Typography>
        {updated ? (
          <Typography variant="body2" sx={{ color: UI.text3 }}>
            {t("stationItem.updated", { when: updated })}
          </Typography>
        ) : null}
      </Box>
      <RowMenu
        label={t("actionsFor", { name: station.name })}
        actions={[
          {
            label: t("actions.edit", { ns: "common" }),
            icon: <EditIcon fontSize="small" />,
            onClick: () => navigate(editPath),
          },
          {
            label: t("actions.delete", { ns: "common" }),
            icon: <DeleteOutlineIcon fontSize="small" />,
            danger: true,
            onClick: onDelete,
          },
        ]}
      />
    </Stack>
  );
}
