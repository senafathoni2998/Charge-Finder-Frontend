import { Avatar, Box, Card, CardContent, Stack, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { CARD_SX, UI } from "../../../theme/theme";

type ProfileOverviewCardProps = {
  name: string | null;
  email: string | null;
  region: string | null;
  avatarUrl: string | null;
};

/** Who is signed in. */
export default function ProfileOverviewCard({
  name,
  email,
  region,
  avatarUrl,
}: ProfileOverviewCardProps) {
  const { t } = useTranslation("profile");
  const shownName =
    name?.trim() || email?.split("@")[0] || t("overview.defaultName");

  return (
    <Card
      variant="outlined"
      sx={CARD_SX}
    >
      <Box sx={{ height: 6, background: UI.brandGradStrong }} />
      <CardContent sx={{ p: 2.25, "&:last-child": { pb: 2.25 } }}>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center" }}>
          <Avatar
            src={avatarUrl ?? undefined}
            sx={{
              width: 64,
              height: 64,
              background: UI.brandGrad,
              fontWeight: 900,
              fontSize: 26,
            }}
          >
            {shownName.charAt(0).toUpperCase()}
          </Avatar>
          <Box sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
            <Typography
              component="h1"
              sx={{
                fontWeight: 950,
                color: UI.text,
                fontSize: { xs: 20, md: 22 },
                lineHeight: 1.2,
              }}
            >
              {shownName}
            </Typography>
            {[email, region?.trim()].map((line) =>
              line ? (
                <Typography
                  key={line}
                  variant="body2"
                  sx={{ color: UI.text2, mt: 0.25 }}
                >
                  {line}
                </Typography>
              ) : null,
            )}
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}
