import type { TFunction } from "i18next";
import type { PaymentMethod } from "./types";

// Default "notify me at battery %" threshold when the user first enables it.
export const DEFAULT_NOTIFY_AT_PERCENT = 80;

// Payment methods shown in the ticket purchase dialog.
//
// One honest option until a gateway exists. This previously listed a saved Visa
// ending 4242, GoPay and a BCA transfer — none real, none registered by the user,
// and the selection was never sent to the server anyway. Naming a specific card
// or wallet reads as a working integration and sets an expectation the product
// cannot meet. Midtrans/QRIS is planned but gated on the station-ownership
// question; when it lands, this list becomes real.
export const getPaymentMethods = (t: TFunction): PaymentMethod[] => [
  {
    id: "simulated",
    label: t("constants.payment.simulatedLabel"),
    helper: t("constants.payment.simulatedHelper"),
  },
];

// Issue types offered in the report dialog.
export const getReportIssueTypes = (t: TFunction): string[] => [
  t("constants.report.brokenConnector"),
  t("constants.report.occupied"),
  t("constants.report.paymentProblem"),
  t("constants.report.stationOffline"),
  t("constants.report.other"),
];

// Default ticket size and estimated session length.
export const TICKET_KWH = 20;
export const TOTAL_CHARGE_MINUTES = 0;
