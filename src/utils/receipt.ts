/** What a session delivered, and what it cost. */
export type SessionReceipt = {
  /** What was bought. It can be more than there was room for in the battery. */
  ticketKwh: number;
  deliveredKwh: number;
  /** All of it, with the service fee. */
  amountIdr: number;
  pricePerKwhIdr: number;
  serviceFeeIdr: number;
  /** As Midtrans calls it. Missing when nobody paid: then it was a simulation. */
  paymentMethod?: string;
};

const isAmount = (value: unknown): value is number =>
  typeof value === "number" && value >= 0;

/**
 * The receipt in what the server says about a session. Null when it has no price:
 * nobody wrote that down before there were receipts, and it does not mean free.
 */
export const receiptOf = ({
  ticketKwh,
  deliveredKwh,
  amountIdr,
  pricePerKwhIdr,
  serviceFeeIdr,
  paymentMethod,
}: {
  [field in keyof SessionReceipt]?: unknown;
}): SessionReceipt | null =>
  isAmount(ticketKwh) &&
  isAmount(deliveredKwh) &&
  isAmount(amountIdr) &&
  isAmount(pricePerKwhIdr)
    ? {
        ticketKwh,
        deliveredKwh,
        amountIdr,
        pricePerKwhIdr,
        serviceFeeIdr: isAmount(serviceFeeIdr) ? serviceFeeIdr : 0,
        ...(typeof paymentMethod === "string" && { paymentMethod }),
      }
    : null;
