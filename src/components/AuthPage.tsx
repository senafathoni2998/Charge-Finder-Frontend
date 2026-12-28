import type { ReactNode } from "react";
import { AppBar, Box, Link, Toolbar, Typography } from "@mui/material";
import { useTranslation } from "react-i18next";
import { Link as RouterLink } from "react-router";
import { UI } from "../theme/theme";
import LanguageSwitcher from "./LanguageSwitcher";
import { SEO } from "./SEO";

/** The page around signing in and signing up, which the app's own bar is not on. */
export default function AuthPage({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const { t } = useTranslation("nav");

  return (
    <Box
      sx={{
        minHeight: "100dvh",
        display: "flex",
        flexDirection: "column",
        backgroundColor: UI.bg,
      }}
    >
      <SEO title={title} />
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          backgroundColor: UI.glass,
          backdropFilter: "blur(10px)",
          borderBottom: `1px solid ${UI.border2}`,
          color: UI.text,
        }}
      >
        <Toolbar>
          <Link
            component={RouterLink}
            to="/"
            underline="none"
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.25,
              color: UI.text,
            }}
          >
            <Box
              sx={{
                width: 38,
                height: 38,
                borderRadius: 2.5,
                display: "grid",
                placeItems: "center",
                background: UI.brandGrad,
                boxShadow: "0 12px 30px rgba(124,92,255,0.14)",
              }}
            >
              <Box
                component="img"
                src="/app-logo.svg"
                alt=""
                sx={{ width: 22, height: 22 }}
              />
            </Box>
            <Box>
              <Typography sx={{ fontWeight: 950, lineHeight: 1.1 }}>
                {t("brand")}
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  color: UI.text2,
                  // No room for it on a phone.
                  display: { xs: "none", sm: "block" },
                }}
              >
                {t("tagline")}
              </Typography>
            </Box>
          </Link>
          <Box sx={{ flex: 1 }} />
          <LanguageSwitcher color={UI.text} />
        </Toolbar>
      </AppBar>

      <Box
        component="main"
        sx={{
          flex: 1,
          display: "flex",
          px: { xs: 2, md: 3 },
          py: { xs: 2.5, md: 4 },
          backgroundImage: [
            "radial-gradient(circle 240px at 100px 100px, rgba(124,92,255,0.22), transparent)",
            "radial-gradient(circle 240px at calc(100% - 80px) calc(100% - 40px), rgba(0,229,255,0.18), transparent)",
          ].join(","),
        }}
      >
        <Box sx={{ width: "100%", maxWidth: 520, m: "auto" }}>{children}</Box>
      </Box>
    </Box>
  );
}
