import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { useTranslation } from "react-i18next";
import { InfoRow } from "../../../components";
import { UI, VISUALLY_HIDDEN_SX } from "../../../theme/theme";
import { useCopy } from "../hooks/useCopy";

// Any date to come will do, and the rest is the same for everybody.
// https://docs.midtrans.com/docs/testing-payment-on-sandbox
const CARD = {
  number: "4811 1111 1111 1114",
  expires: "12/35",
  cvv: "123",
  code: "112233",
};

/** The card to pay with, before somebody leaves for the page where Midtrans asks for it. */
export default function TestCardDialog({
  open,
  onClose,
  onPay,
}: {
  open: boolean;
  onClose: () => void;
  onPay: () => void;
}) {
  const { t } = useTranslation("stationDetail");
  const { copied, copy } = useCopy(CARD.number.replaceAll(" ", ""));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="test-card-dialog-title"
    >
      <DialogTitle id="test-card-dialog-title">{t("testCard.title")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <Typography variant="body2" sx={{ color: UI.text2 }}>
            {t("testCard.intro")}
          </Typography>
          <Box
            sx={{
              p: 2,
              borderRadius: 3,
              border: `1px solid ${UI.border2}`,
              backgroundColor: "rgba(124,92,255,0.05)",
            }}
          >
            <Stack component="dl" spacing={1} sx={{ m: 0 }}>
              <div>
                <Typography
                  component="dt"
                  variant="body2"
                  sx={{ color: UI.text3, fontWeight: 750 }}
                >
                  {t("testCard.number")}
                </Typography>
                <Typography
                  component="dd"
                  sx={{
                    m: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: 20,
                    fontWeight: 900,
                    color: UI.text,
                  }}
                >
                  {CARD.number}
                  <IconButton
                    size="small"
                    onClick={copy}
                    aria-label={t("testCard.copy")}
                    sx={{ color: UI.text2 }}
                  >
                    {copied ? (
                      <CheckIcon fontSize="small" />
                    ) : (
                      <ContentCopyIcon fontSize="small" />
                    )}
                  </IconButton>
                </Typography>
              </div>
              <InfoRow label={t("testCard.expires")} value={CARD.expires} />
              <InfoRow label={t("testCard.cvv")} value={CARD.cvv} />
              <InfoRow label={t("testCard.code")} value={CARD.code} />
            </Stack>
            <Typography role="status" sx={VISUALLY_HIDDEN_SX}>
              {copied ? t("testCard.copied") : null}
            </Typography>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onClose}>
          {t("testCard.later")}
        </Button>
        <Button variant="contained" onClick={onPay}>
          {t("testCard.go")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
