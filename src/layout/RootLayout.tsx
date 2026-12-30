import { useEffect } from "react";
import { Outlet, useLocation, useNavigate, useNavigation } from "react-router";
import {
  AppBar,
  Box,
  Backdrop,
  Toolbar,
  Typography,
  IconButton,
  Tooltip,
  Stack,
} from "@mui/material";
import PersonIcon from "@mui/icons-material/Person";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import AdminPanelSettingsIcon from "@mui/icons-material/AdminPanelSettings";
import AltRouteIcon from "@mui/icons-material/AltRoute";
import { useTranslation } from "react-i18next";
import { UI } from "../theme/theme";
import { useAppDispatch, useAppSelector } from "../app/hooks";
import { InstallAppButton, LanguageSwitcher, SEO } from "../components";
import { noticeSeen } from "../features/auth/authSlice";
import { updateSeen, useAppUpdate } from "../hooks/useAppUpdate";
import { useDetour } from "../hooks/useDetour";
import { syncPush } from "../utils/push";
import Notice from "./Notice";
import PageLoading from "./PageLoading";

export default function RootLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const detour = useDetour();
  const dispatch = useAppDispatch();
  const { t, i18n } = useTranslation(["nav", "common"]);
  const notice = useAppSelector((state) => state.auth.notice);
  const isFarewell = useAppSelector((state) => Boolean(state.auth.isFarewell));
  const isUpdateReady = useAppUpdate();
  const showBack = location.pathname !== "/";
  const isMapPage = location.pathname === "/";
  const showAdmin =
    useAppSelector(
      (state) => state.auth.isAuthenticated && state.auth.role === "admin",
    ) && location.pathname !== "/admin";
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const isRouteLoading = navigation.state === "loading";

  // The server sends notifications in the language that it knows of this browser.
  useEffect(() => {
    if (isAuthenticated) void syncPush();
  }, [isAuthenticated, i18n.language]);

  const navTitle = (() => {
    const path = location.pathname;
    if (path === "/") return t("titles.home");
    if (path === "/route" || /^\/station\/[^/]+\/route$/.test(path)) {
      return t("titles.route");
    }
    if (path.startsWith("/station/")) return t("titles.stationDetail");
    if (path.startsWith("/admin/stations/new")) return t("titles.addStation");
    if (path.startsWith("/admin/stations/") && path.endsWith("/edit")) {
      return t("titles.editStation");
    }
    if (path.startsWith("/admin/users/new")) return t("titles.addUser");
    if (path.startsWith("/admin")) return t("titles.admin");
    if (path.startsWith("/profile/cars/new")) return t("titles.addCar");
    if (path.startsWith("/profile/cars/")) return t("titles.editCar");
    if (path.startsWith("/profile")) return t("titles.profile");
    if (path.startsWith("/trip")) return t("titles.trip");
    if (path === "/terms") return t("titles.terms");
    return t("titles.home");
  })();
  const navigateBack = () => {
    const [, section, page, rest] = location.pathname.split("/");
    // React Router numbers the pages of a tab. A shared link opens the first one, and
    // so does signing in on the way there: going back would lead out of the app.
    const isFirst = !window.history.state?.idx;
    if (section === "profile" || section === "admin") {
      // What came before either page is often the form that was just saved there.
      if (!page) return navigate("/");
      if (isFirst) return navigate(`/${section}`);
    }
    if (isFirst && section === "station" && rest) return navigate(`/station/${page}`);
    if (isFirst) return navigate("/");
    navigate(-1);
  };

  return (
    <Box sx={{ minHeight: "100dvh", backgroundColor: UI.bg }}>
      {/* The home page is called after the whole app. */}
      <SEO title={isMapPage ? undefined : navTitle} />

      {/* First focusable element on every page. Without it a keyboard or screen
          reader user had to traverse the whole toolbar before reaching content,
          on every single navigation. Visually hidden until focused. */}
      <Box
        component="a"
        href="#main-content"
        sx={{
          position: "absolute",
          left: 8,
          top: -64,
          zIndex: (theme) => theme.zIndex.tooltip + 1,
          px: 2,
          py: 1,
          borderRadius: 2,
          backgroundColor: UI.surface,
          color: UI.text,
          border: `1px solid ${UI.border}`,
          textDecoration: "none",
          fontWeight: 700,
          transition: "top 120ms ease",
          "&:focus": { top: 8 },
        }}
      >
        {t("skipToContent")}
      </Box>

      <Backdrop
        open={isRouteLoading}
        sx={{
          zIndex: (theme) => theme.zIndex.modal + 1,
          backgroundColor: "rgba(246,247,251,0.8)",
        }}
      >
        <PageLoading />
      </Backdrop>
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
        <Toolbar sx={{ gap: { xs: 0.75, sm: 1.25 } }}>
          {showBack && (
            <Tooltip title={t("tooltips.back")}>
              <IconButton
                onClick={navigateBack}
                sx={{
                  border: `1px solid ${UI.border2}`,
                  borderRadius: 3,
                  backgroundColor: "rgba(10,10,16,0.03)",
                  color: UI.text,
                }}
                aria-label={t("aria.back")}
              >
                <ArrowBackIcon />
              </IconButton>
            </Tooltip>
          )}
          <Box
            sx={{
              width: 38,
              height: 38,
              flexShrink: 0,
              borderRadius: 2.5,
              display: "grid",
              placeItems: "center",
              background: UI.brandGrad,
              boxShadow: "0 12px 30px rgba(124,92,255,0.14)",
              mr: 0.5,
              color: "white",
            }}
          >
            <Box
              component="img"
              src="/app-logo.svg"
              alt={t("aria.logo")}
              sx={{ width: 22, height: 22 }}
            />
          </Box>
          <Typography
            // The other pages have a heading of their own.
            component={isMapPage ? "h1" : "p"}
            noWrap
            sx={{ fontWeight: 950, letterSpacing: 0.2, color: UI.text }}
          >
            {navTitle}
          </Typography>

          {/* On a phone the padding of the buttons is all the space there is. */}
          <Stack
            direction="row"
            sx={{ ml: "auto", flexShrink: 0, gap: { sm: 1.25 } }}
          >
            <LanguageSwitcher color={UI.text} />

            <InstallAppButton color={UI.text} />

            {showAdmin && (
              <Tooltip title={t("tooltips.admin")}>
                <IconButton
                  onClick={() => navigate("/admin")}
                  sx={{
                    borderRadius: 3,
                    color: UI.text,
                    // backgroundColor: "rgba(124,92,255,0.08)",
                    ":hover": {
                      border: `1px solid ${UI.border2}`,
                      backgroundColor: "rgba(10,10,16,0.03)",
                    },
                  }}
                  aria-label={t("aria.admin")}
                >
                  <AdminPanelSettingsIcon />
                </IconButton>
              </Tooltip>
            )}

            {isMapPage && isAuthenticated && (
              <Tooltip title={t("tooltips.trip")}>
                <IconButton
                  onClick={() => navigate("/trip")}
                  sx={{
                    borderRadius: 3,
                    color: UI.text,
                    ":hover": {
                      border: `1px solid ${UI.border2}`,
                      backgroundColor: "rgba(10,10,16,0.03)",
                    },
                  }}
                  aria-label={t("aria.trip")}
                >
                  <AltRouteIcon />
                </IconButton>
              </Tooltip>
            )}

            {isMapPage && (
              <Tooltip title={t("tooltips.profile")}>
                <IconButton
                  onClick={() => navigate("/profile")}
                  sx={{
                    borderRadius: 3,
                    color: UI.text,
                    ":hover": {
                      border: `1px solid ${UI.border2}`,
                      backgroundColor: "rgba(10,10,16,0.03)",
                    },
                  }}
                  aria-label={t("aria.profile")}
                >
                  <PersonIcon />
                </IconButton>
              </Tooltip>
            )}
          </Stack>
        </Toolbar>
      </AppBar>

      {/* The pages that need an account lead to signing in, which says it there. */}
      <Notice
        open={Boolean(notice)}
        severity="warning"
        action={t("signIn")}
        onAction={() => detour("/login")}
        onClose={() => dispatch(noticeSeen())}
      >
        {notice}
      </Notice>
      <Notice
        open={isFarewell}
        severity="success"
        onClose={() => dispatch(noticeSeen())}
      >
        {t("accountDeleted")}
      </Notice>
      <Notice
        open={isUpdateReady && !notice && !isFarewell}
        severity="info"
        action={t("update.reload", { ns: "common" })}
        onAction={() => navigate(0)}
        onClose={updateSeen}
      >
        {t("update.ready", { ns: "common" })}
      </Notice>

      {/* The app had no landmarks at all before this, so there was no way to jump
          past the chrome to the page itself. */}
      <Box component="main" id="main-content" tabIndex={-1}>
        <Outlet />
      </Box>
    </Box>
  );
}
