export const UI = {
  bg: "#F6F7FB",
  surface: "#FFFFFF",
  surface2: "rgba(255,255,255,0.85)",
  glass: "rgba(255,255,255,0.72)",
  text: "rgba(10, 10, 16, 0.92)",
  text2: "rgba(10, 10, 16, 0.68)",
  text3: "rgba(10, 10, 16, 0.6)",
  border: "rgba(10, 10, 16, 0.12)",
  border2: "rgba(10, 10, 16, 0.08)",
  shadow: "0 12px 30px rgba(10,10,16,0.10)",
  // The gradient's purple as a flat colour, a shade darker so that text and icons
  // in it stay readable on white.
  brand: "#6B4EF0",
  brandTint: "#EFEBFF",
  danger: "#C62828",
  brandGrad:
    "linear-gradient(135deg, rgba(124,92,255,0.95), rgba(0,229,255,0.85))",
  brandGradStrong:
    "linear-gradient(135deg, rgba(124,92,255,1), rgba(0,229,255,0.90))",
  brandGradDisabled:
    "linear-gradient(135deg, rgba(124,92,255,0.40), rgba(0,229,255,0.30))",
};

/** The white cards that every page is made of. */
export const CARD_SX = {
  borderRadius: 4,
  borderColor: UI.border2,
  backgroundColor: UI.surface,
  boxShadow: "0 10px 22px rgba(10,10,16,0.06)",
};

/** An item in a list inside a card. */
export const ROW_SX = {
  p: 1.5,
  borderRadius: 3,
  border: `1px solid ${UI.border2}`,
  backgroundColor: "rgba(10,10,16,0.02)",
};

/** Only for people who have the page read to them. */
export const VISUALLY_HIDDEN_SX = {
  position: "absolute",
  // Not 1, which means 100% here.
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
};
