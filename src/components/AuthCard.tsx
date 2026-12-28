import type { ReactNode } from "react";
import { Box, Card, CardContent, Stack, Typography } from "@mui/material";
import { UI } from "../theme/theme";

/** The card on an AuthPage. */
export default function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <Card
      variant="outlined"
      sx={{
        borderRadius: 5,
        borderColor: UI.border2,
        background: UI.surface,
        boxShadow: "0 18px 50px rgba(10,10,16,0.12)",
        overflow: "hidden",
      }}
    >
      <Box
        sx={{
          height: 10,
          background: UI.brandGradStrong,
        }}
      />
      <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
        <Stack spacing={2.5}>
          <Box>
            <Typography
              component="h1"
              sx={{
                fontWeight: 900,
                color: UI.text,
                fontSize: { xs: 24, sm: 26 },
                lineHeight: 1.15,
              }}
            >
              {title}
            </Typography>
            <Typography sx={{ color: UI.text2, mt: 0.5 }}>{subtitle}</Typography>
          </Box>
          {children}
        </Stack>
      </CardContent>
    </Card>
  );
}
