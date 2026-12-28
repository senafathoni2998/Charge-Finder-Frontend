import { useState } from "react";
import { Alert, Box, Snackbar, Stack } from "@mui/material";
import { useLoaderData, useRevalidator } from "react-router";
import { useTranslation } from "react-i18next";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { updateProfile } from "../../features/auth/authSlice";
import type {
  ChangePasswordValues,
  EditProfileValues,
} from "../../forms/schemas";
import { UI } from "../../theme/theme";
import { resolveAssetUrl } from "../../utils/assets";
import AccountCard from "./components/AccountCard";
import CarsCard from "./components/CarsCard";
import ChangePasswordDialog from "./components/ChangePasswordDialog";
import ChargingHistoryCard from "./components/ChargingHistoryCard";
import EditProfileDialog from "./components/EditProfileDialog";
import ProfileOverviewCard from "./components/ProfileOverviewCard";
import ReservationsCard from "./components/ReservationsCard";
import { changePasswordRequest, updateProfileRequest } from "./profileRequests";
import { persistProfileToStorage } from "./profileStorage";
import type { ProfileLoaderData } from "./types";

export { profileAction, profileLoader } from "./profileRoute";

export default function ProfilePage() {
  const dispatch = useAppDispatch();
  const { t } = useTranslation("profile");
  const loaderData = useLoaderData() as ProfileLoaderData | undefined;
  const { revalidate } = useRevalidator();
  const { email, userId, name, region } = useAppSelector((state) => state.auth);
  const [dialog, setDialog] = useState<"profile" | "password" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const avatarUrl = resolveAssetUrl(loaderData?.user?.image);

  const open = (next: "profile" | "password") => {
    setError(null);
    setDialog(next);
  };
  const close = () => setDialog(null);

  const handleSaveProfile = async (
    values: EditProfileValues,
    image: File | null,
  ) => {
    setError(null);
    const result = await updateProfileRequest({
      userId: userId || "",
      name: values.name,
      // Only when somebody changed it: this browser can remember an older one.
      ...(values.region !== (region?.trim() ?? "") && { region: values.region }),
      image,
    });
    if (!result.ok) return setError(result.error);
    const profile = { name: values.name, region: values.region || null };
    dispatch(updateProfile(profile));
    persistProfileToStorage(profile.name, profile.region);
    // Where a new photo ended up is something only the server knows.
    void revalidate();
    close();
  };

  const handleChangePassword = async (values: ChangePasswordValues) => {
    setError(null);
    const result = await changePasswordRequest({
      userId: userId || "",
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
    });
    if (!result.ok) return setError(result.error);
    setPasswordChanged(true);
    close();
  };

  return (
    <Box
      sx={{
        backgroundColor: UI.bg,
        px: { xs: 2, md: 3 },
        py: { xs: 2, md: 3 },
      }}
    >
      {/* One column on a phone, with the settings last. On a wide screen the person
          and their settings sit beside the cars and the charging. */}
      <Box
        sx={{
          maxWidth: { xs: 720, md: 1200 },
          mx: "auto",
          display: "grid",
          gap: 2,
          alignItems: "start",
          gridTemplateColumns: {
            xs: "minmax(0, 1fr)",
            md: "minmax(0, 1.6fr) minmax(0, 1fr)",
          },
          gridTemplateRows: { md: "auto 1fr" },
        }}
      >
        <Box sx={{ gridColumn: { md: 2 }, gridRow: { md: 1 } }}>
          <ProfileOverviewCard
            name={name}
            email={email}
            region={region}
            avatarUrl={avatarUrl}
          />
        </Box>
        <Stack
          spacing={2}
          sx={{ gridColumn: { md: 1 }, gridRow: { md: "1 / span 2" } }}
        >
          <CarsCard />
          <ReservationsCard />
          <ChargingHistoryCard />
        </Stack>
        <Box sx={{ gridColumn: { md: 2 }, gridRow: { md: 2 } }}>
          <AccountCard
            onEditProfile={() => open("profile")}
            onChangePassword={() => open("password")}
          />
        </Box>
      </Box>

      <EditProfileDialog
        open={dialog === "profile"}
        onClose={close}
        email={email}
        initialName={name?.trim() ?? ""}
        initialRegion={region?.trim() ?? ""}
        avatarUrl={avatarUrl}
        serverError={error}
        onDismissError={() => setError(null)}
        onSubmit={handleSaveProfile}
      />
      <ChangePasswordDialog
        open={dialog === "password"}
        onClose={close}
        serverError={error}
        onDismissError={() => setError(null)}
        onSubmit={handleChangePassword}
      />

      <Snackbar
        open={passwordChanged}
        autoHideDuration={6000}
        onClose={() => setPasswordChanged(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          severity="success"
          variant="filled"
          onClose={() => setPasswordChanged(false)}
        >
          {t("toast.passwordUpdated")}
        </Alert>
      </Snackbar>
    </Box>
  );
}
