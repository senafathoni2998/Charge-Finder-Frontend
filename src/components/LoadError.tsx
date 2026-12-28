import { Alert, Button } from "@mui/material";
import { useTranslation } from "react-i18next";

/** Something could not be loaded, and what to do about it. */
export default function LoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  const { t } = useTranslation("common");
  return (
    <Alert
      severity="error"
      sx={{ borderRadius: 3, alignItems: "center" }}
      action={
        <Button color="inherit" size="small" onClick={onRetry}>
          {t("actions.retry")}
        </Button>
      }
    >
      {message}
    </Alert>
  );
}
