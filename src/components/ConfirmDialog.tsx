import { useState, type ReactNode } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";
import { useTranslation } from "react-i18next";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  /** Defaults to "Cancel". */
  cancelLabel?: string;
  /** Nothing is lost by it, so the button is not red. */
  harmless?: boolean;
  /** Runs the action. Return a message to keep the dialog open and show it. */
  onConfirm: () => Promise<string | null | void> | string | null | void;
  onClose: () => void;
};

/** For the body of a dialog that sends something, and stays open until it is done. */
export type BusyProps = { busy: boolean; onBusy: (busy: boolean) => void };

/** Asks before something that matters, mostly because it cannot be undone. */
export default function ConfirmDialog(props: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog
      open={props.open}
      // Closed too soon, nobody sees how it went.
      onClose={busy ? undefined : props.onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="confirm-dialog-title"
    >
      <DialogTitle id="confirm-dialog-title">{props.title}</DialogTitle>
      {/* Starts fresh each time, so an old error is not shown for a new question. */}
      {props.open ? (
        <ConfirmDialogBody {...props} busy={busy} onBusy={setBusy} />
      ) : null}
    </Dialog>
  );
}

function ConfirmDialogBody({
  message,
  confirmLabel,
  cancelLabel,
  harmless,
  onConfirm,
  onClose,
  busy,
  onBusy,
}: ConfirmDialogProps & BusyProps) {
  const { t } = useTranslation("common");
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    onBusy(true);
    setError(null);
    const problem = await onConfirm();
    onBusy(false);
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <>
      <DialogContent>
        <DialogContentText>{message}</DialogContentText>
        {error ? (
          <Alert severity="error" sx={{ mt: 2, borderRadius: 3 }}>
            {error}
          </Alert>
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose} disabled={busy}>
          {cancelLabel ?? t("actions.cancel")}
        </Button>
        <Button
          variant="contained"
          color={harmless ? "primary" : "error"}
          onClick={() => void handleConfirm()}
          disabled={busy}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </>
  );
}
