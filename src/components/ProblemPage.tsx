import type { ReactNode } from "react";
import { Box, Card, CardContent, Stack, Typography } from "@mui/material";
import { UI } from "../theme/theme";

/** A page that cannot be shown: what happened, and the way on from here. */
export default function ProblemPage({
  icon,
  title,
  description,
  detail,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  /** Small print for whoever has to look into it. */
  detail?: string;
  /** The buttons. */
  children: ReactNode;
}) {
  return (
    <Box
      sx={{
        maxWidth: 720,
        mx: "auto",
        px: { xs: 2, md: 3 },
        py: { xs: 3, md: 5 },
      }}
    >
      <Card
        variant="outlined"
        sx={{
          borderRadius: 5,
          borderColor: UI.border2,
          background: UI.surface,
          boxShadow: UI.shadow,
        }}
      >
        <Box sx={{ height: 6, background: UI.brandGradStrong }} />
        <CardContent sx={{ p: { xs: 2.5, sm: 3.5 } }}>
          <Stack spacing={2}>
            <Box
              sx={{
                width: 52,
                height: 52,
                borderRadius: 3,
                display: "grid",
                placeItems: "center",
                background: "rgba(244,67,54,0.12)",
                color: "rgba(244,67,54,0.9)",
              }}
            >
              {icon}
            </Box>
            <Typography
              component="h1"
              sx={{ fontWeight: 900, fontSize: 28, lineHeight: 1.25 }}
            >
              {title}
            </Typography>
            <Typography sx={{ color: UI.text2 }}>{description}</Typography>
            {detail ? (
              <Typography
                sx={{ color: UI.text3, fontSize: 13, overflowWrap: "anywhere" }}
              >
                {detail}
              </Typography>
            ) : null}
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
              {children}
            </Stack>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
