import { Box, Drawer, IconButton, Stack, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";

type PhoneSheetProps = {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Stays in reach below the scrolling content. */
  footer?: ReactNode;
};

// A panel that slides up from the bottom of a phone, leaving a strip of map visible
// above it.
export default function PhoneSheet({
  open,
  title,
  onClose,
  children,
  footer,
}: PhoneSheetProps) {
  const { t } = useTranslation("common");
  return (
    <Drawer
      anchor="bottom"
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          "aria-label": title,
          sx: {
            maxHeight: "82dvh",
            overflow: "hidden",
            borderRadius: "16px 16px 0 0",
            backgroundColor: UI.bg,
            color: UI.text,
          },
        },
      }}
    >
      <Stack
        direction="row"
        sx={{
          pl: 2,
          pr: 1,
          pt: 1,
          pb: 0.5,
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Typography component="h2" sx={{ fontSize: 18, fontWeight: 900 }}>
          {title}
        </Typography>
        <IconButton
          onClick={onClose}
          aria-label={t("actions.close")}
          sx={{ color: UI.text }}
        >
          <CloseIcon />
        </IconButton>
      </Stack>
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overscrollBehavior: "contain",
          px: 2,
          pt: 1,
          pb: 2.5,
        }}
      >
        {children}
      </Box>
      {footer ? (
        <Box
          sx={{
            px: 2,
            py: 1.5,
            borderTop: `1px solid ${UI.border2}`,
            backgroundColor: UI.surface,
          }}
        >
          {footer}
        </Box>
      ) : null}
    </Drawer>
  );
}
