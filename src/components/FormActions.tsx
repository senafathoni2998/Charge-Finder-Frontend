import { Alert, Button, Stack } from "@mui/material";
import { useTranslation } from "react-i18next";
import { bringIntoView } from "../utils/scroll";

type FormActionsProps = {
  submitLabel: string;
  submittingLabel: string;
  isSubmitting: boolean;
  /** Something in the form is still being worked on. */
  notReady?: boolean;
  /** Why the form could not be sent. */
  error?: string | null;
  onCancel: () => void;
};

/** The end of a form: what went wrong, sending it, and leaving it. */
export default function FormActions({
  submitLabel,
  submittingLabel,
  isSubmitting,
  notReady,
  error,
  onCancel,
}: FormActionsProps) {
  const { t } = useTranslation("common");
  return (
    <>
      {error ? (
        <Alert ref={bringIntoView} severity="error" sx={{ borderRadius: 3 }}>
          {error}
        </Alert>
      ) : null}
      <Stack
        // The main button comes first on a phone, right under the last field.
        direction={{ xs: "column-reverse", sm: "row" }}
        spacing={1}
        sx={{ justifyContent: "space-between" }}
      >
        <Button variant="outlined" onClick={onCancel}>
          {t("actions.cancel")}
        </Button>
        <Button
          variant="contained"
          type="submit"
          disabled={isSubmitting || notReady}
        >
          {isSubmitting ? submittingLabel : submitLabel}
        </Button>
      </Stack>
    </>
  );
}
