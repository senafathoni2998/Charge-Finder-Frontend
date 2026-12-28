import { createTheme } from "@mui/material/styles";
import { UI } from "./theme";

/**
 * Gives MUI's own controls the app's look: purple instead of MUI's default blue, the
 * gradient on main buttons, and rounded dialogs. Components only need `sx` for what is
 * particular to them.
 */
export const muiTheme = createTheme({
  palette: { primary: { main: UI.brand }, error: { main: UI.danger } },
  typography: { button: { textTransform: "none" } },
  components: {
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          fontWeight: 700,
          variants: [
            {
              props: { variant: "contained", color: "primary" },
              style: {
                color: "white",
                background: UI.brandGradStrong,
                boxShadow: "0 10px 24px rgba(124,92,255,0.18)",
                "&:hover": { filter: "brightness(1.05)" },
                // Clearly off, but still readable: the label often says what the
                // person is waiting for.
                "&.Mui-disabled": {
                  color: UI.text2,
                  background: "rgba(10,10,16,0.08)",
                },
              },
            },
            {
              props: { variant: "outlined", color: "primary" },
              style: {
                color: UI.text,
                borderColor: UI.border,
                "&:hover": {
                  borderColor: UI.border,
                  backgroundColor: "rgba(10,10,16,0.03)",
                },
              },
            },
          ],
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: ({ theme }) => ({
          borderRadius: 16,
          border: `1px solid ${UI.border}`,
          backgroundColor: UI.surface,
          color: UI.text,
          boxShadow: "0 24px 70px rgba(10,10,16,0.18)",
          // Phones have no width to spare for MUI's 32px margins.
          [theme.breakpoints.down("sm")]: {
            margin: 12,
            width: "calc(100% - 24px)",
            maxHeight: "calc(100% - 24px)",
          },
        }),
      },
    },
    MuiDialogTitle: {
      styleOverrides: { root: { fontWeight: 900, padding: "18px 20px 4px" } },
    },
    MuiDialogContent: {
      styleOverrides: {
        root: {
          padding: "4px 20px 16px",
          // The label on the border of a first field was cut off at the top.
          ".MuiDialogTitle-root + &": { paddingTop: 10 },
        },
      },
    },
    MuiDialogActions: {
      styleOverrides: { root: { padding: "12px 20px 18px", gap: 8 } },
    },
    MuiDialogContentText: { styleOverrides: { root: { color: UI.text2 } } },
    // Errors are scrolled into view. Not right up against the edge of the screen.
    MuiAlert: { styleOverrides: { root: { scrollMargin: 16 } } },
    MuiOutlinedInput: { styleOverrides: { root: { borderRadius: 12 } } },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          minHeight: 40,
          padding: "4px 12px",
          borderColor: UI.border,
          color: UI.text2,
          "&.Mui-selected, &.Mui-selected:hover": {
            backgroundColor: UI.brandTint,
            color: UI.brand,
            fontWeight: 700,
          },
        },
      },
    },
  },
});
