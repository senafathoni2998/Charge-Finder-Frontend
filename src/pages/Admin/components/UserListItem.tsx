import { Box, Stack, Typography } from "@mui/material";
import BlockIcon from "@mui/icons-material/Block";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutlineOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import { useTranslation } from "react-i18next";
import { RowMenu, Tag } from "../../../components";
import { UI } from "../../../theme/theme";
import type { AdminUser } from "../types";

export type UserAction = "suspend" | "activate" | "delete";

/** One account in the admin list. Only what is out of the ordinary gets a label. */
export default function UserListItem({
  user,
  isYou,
  onAction,
}: {
  user: AdminUser;
  /** Your own account has no actions: deleting it would lock you out. */
  isYou: boolean;
  onAction: (action: UserAction) => void;
}) {
  const { t } = useTranslation("admin");
  const isSuspended = user.status === "suspended";

  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start" }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Stack
          direction="row"
          useFlexGap
          spacing={1}
          sx={{ alignItems: "center", flexWrap: "wrap" }}
        >
          <Typography
            component="h3"
            sx={{ fontWeight: 800, color: UI.text, overflowWrap: "anywhere" }}
          >
            {user.name}
          </Typography>
          {isYou ? <Tag label={t("userItem.you")} /> : null}
          {user.role === "admin" ? (
            <Tag tone="brand" label={t("userItem.admin")} />
          ) : null}
          {isSuspended ? (
            <Tag tone="bad" label={t("userItem.suspended")} />
          ) : null}
        </Stack>
        <Typography
          variant="body2"
          sx={{ color: UI.text2, overflowWrap: "anywhere" }}
        >
          {user.email}
        </Typography>
      </Box>
      {isYou ? null : (
        <RowMenu
          label={t("actionsFor", { name: user.name })}
          actions={[
            isSuspended
              ? {
                  label: t("activate.action"),
                  icon: <CheckCircleOutlineIcon fontSize="small" />,
                  onClick: () => onAction("activate"),
                }
              : {
                  label: t("suspend.action"),
                  icon: <BlockIcon fontSize="small" />,
                  onClick: () => onAction("suspend"),
                },
            {
              label: t("delete.action"),
              icon: <DeleteOutlineIcon fontSize="small" />,
              danger: true,
              onClick: () => onAction("delete"),
            },
          ]}
        />
      )}
    </Stack>
  );
}
