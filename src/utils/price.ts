import i18n from "../i18n";

// Digits in groups of three, with a different sign for the fraction: "2.466,78".
const GROUPED = /^[1-9]\d{0,2}([.,])\d{3}(?:\1\d{3})*(?:(?!\1)[.,]\d+)?$/;
const PLAIN = /^\d+(?:[.,]\d+)?$/;

/**
 * Reads a price the way people write it: "2.500" and "2,500" are both 2500, because
 * three digits after a dot or a comma are thousands. NaN for anything else.
 */
export const parsePrice = (text: string): number => {
  const price = text.replace(/^\s*rp|\s/gi, "");
  const thousands = GROUPED.exec(price)?.[1];
  if (!thousands && !PLAIN.test(price)) return Number.NaN;
  const digits = thousands ? price.split(thousands).join("") : price;
  return Number(digits.replace(",", "."));
};

/** The same price for a text field: "2.500" in Indonesian, "2,500" in English. */
export const formatPrice = (price: number): string =>
  new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 10 }).format(
    price,
  );
