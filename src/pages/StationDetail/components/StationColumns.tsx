import type { ReactNode } from "react";
import { Box, Stack } from "@mui/material";

/** The cards of a station page. What goes in `side` stays in sight on a wide screen. */
export default function StationColumns({
  side,
  children,
}: {
  side: ReactNode;
  children: ReactNode;
}) {
  return (
    <Box
      sx={{
        maxWidth: 1200,
        mx: "auto",
        display: "grid",
        gap: 2,
        gridTemplateColumns: side
          ? "minmax(0, 1.6fr) minmax(300px, 1fr)"
          : "minmax(0, 1fr)",
        alignItems: "start",
      }}
    >
      <Stack spacing={2}>{children}</Stack>
      {side ? (
        <Stack spacing={2} sx={{ position: "sticky", top: 80 }}>
          {side}
        </Stack>
      ) : null}
    </Box>
  );
}
