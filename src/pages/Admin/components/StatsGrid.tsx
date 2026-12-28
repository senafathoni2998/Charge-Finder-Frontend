import type { ReactNode } from "react";
import { Box, Card, Stack, Typography } from "@mui/material";
import { CARD_SX, UI } from "../../../theme/theme";

type AdminStat = {
  label: string;
  /** Left out while it is not known. */
  value?: number;
  caption?: ReactNode;
  icon: ReactNode;
};

/** The totals at the top of the admin page, two by two on a phone. */
export default function StatsGrid({
  label,
  stats,
}: {
  label: string;
  stats: AdminStat[];
}) {
  return (
    <Box
      component="ul"
      aria-label={label}
      sx={{
        display: "grid",
        gap: { xs: 1.25, sm: 2 },
        gridTemplateColumns: {
          xs: "repeat(2, minmax(0, 1fr))",
          md: "repeat(4, minmax(0, 1fr))",
        },
        m: 0,
        p: 0,
        listStyle: "none",
      }}
    >
      {stats.map((stat) => (
        <Card
          component="li"
          key={stat.label}
          variant="outlined"
          sx={{ ...CARD_SX, p: { xs: 1.5, sm: 2.25 } }}
        >
          <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
            <Box
              sx={{
                width: 38,
                height: 38,
                flexShrink: 0,
                borderRadius: 2.5,
                display: "grid",
                placeItems: "center",
                color: UI.brand,
                backgroundColor: UI.brandTint,
              }}
            >
              {stat.icon}
            </Box>
            <Typography sx={{ fontWeight: 900, fontSize: 24, color: UI.text }}>
              {stat.value ?? "–"}
            </Typography>
          </Stack>
          <Typography sx={{ color: UI.text2, fontWeight: 700, mt: 1 }}>
            {stat.label}
          </Typography>
          {stat.caption ? (
            <Typography variant="body2" sx={{ color: UI.text3 }}>
              {stat.caption}
            </Typography>
          ) : null}
        </Card>
      ))}
    </Box>
  );
}
