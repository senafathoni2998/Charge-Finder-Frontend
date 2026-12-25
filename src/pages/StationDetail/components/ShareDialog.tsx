import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { useTranslation } from "react-i18next";
import { UI } from "../../../theme/theme";
import { useCopy } from "../hooks/useCopy";
import type { Station } from "../types";
import { getSharePayload } from "../utils";

type ShareDialogProps = {
  open: boolean;
  station: Station;
  onClose: () => void;
};

/** For browsers without a share menu of their own: a link to copy. */
export default function ShareDialog({
  open,
  station,
  onClose,
}: ShareDialogProps) {
  const { t } = useTranslation("stationDetail");
  const { url } = getSharePayload(station);
  const { copied, copy } = useCopy(url);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="share-dialog-title"
    >
      <DialogTitle id="share-dialog-title">{t("shareDialog.title")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <div>
            <Typography sx={{ fontWeight: 800, color: UI.text }}>
              {station.name}
            </Typography>
            <Typography variant="body2" sx={{ color: UI.text2 }}>
              {station.address}
            </Typography>
          </div>
          <TextField
            fullWidth
            size="small"
            label={t("shareDialog.link")}
            value={url}
            onFocus={(event) => (event.target as HTMLInputElement).select()}
            slotProps={{ htmlInput: { readOnly: true } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose}>
          {t("shareDialog.close")}
        </Button>
        <Button
          variant="contained"
          onClick={copy}
          startIcon={copied ? <CheckIcon /> : <ContentCopyIcon />}
        >
          {t(copied ? "shareDialog.copied" : "shareDialog.copy")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
