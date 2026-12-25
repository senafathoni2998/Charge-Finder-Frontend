import { Box, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";

type AddUserHeaderProps = {
  title?: string;
  subtitle?: string;
};

// Renders the title and supporting copy for the add user flow.
export default function AddUserHeader({
  title,
  subtitle,
}: AddUserHeaderProps) {
  const { t } = useTranslation("addUser");
  const resolvedTitle = title ?? t("header.title");
  const resolvedSubtitle = subtitle ?? t("header.subtitle");

  return (
    <Box>
      <Typography
        component="h1"
        sx={{ fontWeight: 950, color: UI.text, fontSize: 28 }}
      >
        {resolvedTitle}
      </Typography>
      <Typography sx={{ color: UI.text2 }}>{resolvedSubtitle}</Typography>
    </Box>
  );
}
