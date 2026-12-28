import { Box, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { UI } from "../theme/theme";
import { formatCurrency } from "../utils/distance";
import { formatKwh } from "../utils/energy";
import type { SessionReceipt } from "../utils/receipt";
import InfoRow from "./InfoRow";

// Names of their own, the same in every language.
const METHODS: Record<string, string> = {
  qris: "QRIS",
  gopay: "GoPay",
  shopeepay: "ShopeePay",
};

/** What a session delivered, and how its price is made up. */
export default function Receipt({ receipt }: { receipt: SessionReceipt }) {
  const { t } = useTranslation("common");
  const {
    ticketKwh,
    deliveredKwh,
    amountIdr,
    pricePerKwhIdr,
    serviceFeeIdr,
    paymentMethod: method,
  } = receipt;
  const money = (amount: number) => formatCurrency("IDR", amount);

  return (
    <Stack spacing={1}>
      <Stack component="dl" spacing={1} sx={{ m: 0 }}>
        <InfoRow
          label={t("receipt.delivered")}
          value={formatKwh(deliveredKwh)}
        />
        <InfoRow
          label={t("receipt.ticket", {
            kwh: formatKwh(ticketKwh),
            rate: money(pricePerKwhIdr),
          })}
          value={money(amountIdr - serviceFeeIdr)}
        />
        {serviceFeeIdr > 0 ? (
          <InfoRow
            label={t("receipt.serviceFee")}
            value={money(serviceFeeIdr)}
          />
        ) : null}
        <Box
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            pt: 1,
            borderTop: `1px solid ${UI.border2}`,
            color: UI.text,
          }}
        >
          <Typography component="dt" sx={{ fontWeight: 800 }}>
            {t("receipt.total")}
          </Typography>
          <Typography component="dd" sx={{ m: 0, fontSize: 22, fontWeight: 900 }}>
            {money(amountIdr)}
          </Typography>
        </Box>
      </Stack>
      <Typography variant="caption" sx={{ color: UI.text2 }}>
        {!method
          ? t("constants.payment.simulatedHelper", { ns: "stationDetail" })
          : method === "credit_card"
            ? t("receipt.paidByCard")
            : METHODS[method]
              ? t("receipt.paidWith", { method: METHODS[method] })
              : t("receipt.paid")}
      </Typography>
    </Stack>
  );
}
