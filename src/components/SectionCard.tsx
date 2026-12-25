import { useId, type ReactNode } from "react";
import { Box, Card, CardContent, Stack, Typography } from "@mui/material";
import { CARD_SX, UI } from "../theme/theme";

const SectionCard = ({
  title,
  subtitle,
  children,
  right,
  heading = "h2",
}: {
  title: string;
  subtitle?: string;
  /** "h1" when the title of this card is the title of the page. */
  heading?: "h1" | "h2";
  right?: ReactNode;
  children: ReactNode;
}) => {
  const titleId = useId();
  return (
    <Card
      component="section"
      aria-labelledby={titleId}
      variant="outlined"
      sx={CARD_SX}
    >
      <CardContent sx={{ p: 2.25, "&:last-child": { pb: 2.25 } }}>
        <Stack spacing={1.5}>
          <Stack
            direction="row"
            spacing={1}
            sx={{ alignItems: subtitle ? "flex-start" : "center" }}
          >
            <Box sx={{ flex: 1 }}>
              <Typography
                id={titleId}
                component={heading}
                sx={{ fontWeight: 950, color: UI.text }}
              >
                {title}
              </Typography>
              {subtitle ? (
                <Typography variant="body2" sx={{ color: UI.text2, mt: 0.25 }}>
                  {subtitle}
                </Typography>
              ) : null}
            </Box>
            {right}
          </Stack>
          {children}
        </Stack>
      </CardContent>
    </Card>
  );
};

export default SectionCard;
