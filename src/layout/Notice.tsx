import type { ReactNode } from "react";
import {
  Alert,
  Button,
  IconButton,
  Portal,
  Snackbar,
  type AlertColor,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useTranslation } from "react-i18next";
import { UI } from "../theme/theme";

type NoticeProps = {
  open: boolean;
  severity: AlertColor;
  /** What the button says, if there is something to do about it. */
  action?: string;
  onAction?: () => void;
  onClose: () => void;
  children: ReactNode;
};

/** Something about the whole app. It stays below the toolbar until somebody closes it. */
export default function Notice({
  open,
  severity,
  action,
  onAction,
  onClose,
  children,
}: NoticeProps) {
  const { t } = useTranslation("common");
  return (
    // Outside of the page, which an open dialog hides from screen readers.
    <Portal>
      <Snackbar
        open={open}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        sx={{ top: { xs: 68, sm: 80 } }}
      >
        <Alert
          severity={severity}
          variant="filled"
          sx={{
            maxWidth: 460,
            ...(severity === "info" && { backgroundColor: UI.brand }),
          }}
          action={
            <>
              {action ? (
                <Button
                  color="inherit"
                  size="small"
                  onClick={onAction}
                  sx={{ whiteSpace: "nowrap" }}
                >
                  {action}
                </Button>
              ) : null}
              <IconButton
                color="inherit"
                size="small"
                aria-label={t("actions.close")}
                onClick={onClose}
              >
                <CloseIcon fontSize="small" />
              </IconButton>
            </>
          }
        >
          {children}
        </Alert>
      </Snackbar>
    </Portal>
  );
}
