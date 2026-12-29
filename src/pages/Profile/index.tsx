import { useState } from "react";
import { Alert, Box, Snackbar, Stack } from "@mui/material";
import { useLoaderData, useRevalidator } from "react-router";
import { useTranslation } from "react-i18next";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { emailChanged, updateProfile } from "../../features/auth/authSlice";
import type {
  ChangeEmailValues,
  ChangePasswordValues,
  EditProfileValues,
} from "../../forms/schemas";
import { UI } from "../../theme/theme";
import { resolveAssetUrl } from "../../utils/assets";
import { syncPush } from "../../utils/push";
import AccountCard from "./components/AccountCard";
import CarsCard from "./components/CarsCard";
import ChangeEmailDialog from "./components/ChangeEmailDialog";
import ChangePasswordDialog from "./components/ChangePasswordDialog";
import ChargingHistoryCard from "./components/ChargingHistoryCard";
import EditProfileDialog from "./components/EditProfileDialog";
import ProfileOverviewCard from "./components/ProfileOverviewCard";
import ReservationsCard from "./components/ReservationsCard";
import {
  changeEmailRequest,
  changePasswordRequest,
  updateProfileRequest,
} from "./profileRequests";
import { persistEmailToStorage, persistProfileToStorage } from "./profileStorage";
import type { ProfileLoaderData } from "./types";

export { profileAction, profileLoader } from "./profileRoute";

export default function ProfilePage() {
  const dispatch = useAppDispatch();
  const { t } = useTranslation("profile");
  const loaderData = useLoaderData() as ProfileLoaderData | undefined;
  const { revalidate } = useRevalidator();
  const { email, userId, name, region } = useAppSelector((state) => state.auth);
  const [dialog, setDialog] = useState<"profile" | "email" | "password" | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState("");
  const [doneOpen, setDoneOpen] = useState(false);
  const avatarUrl = resolveAssetUrl(loaderData?.user?.image);

  const say = (text: string) => {
    setDone(text);
    setDoneOpen(true);
  };
  const open = (next: "profile" | "email" | "password") => {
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
    // The server forgets every device of the account with it, this one too.
    void syncPush();
    say(t("toast.passwordUpdated"));
    close();
  };

  const handleChangeEmail = async (values: ChangeEmailValues) => {
    setError(null);
    const result = await changeEmailRequest(values);
    if (!result.ok) return setError(result.error);
    dispatch(emailChanged(result.email));
    persistEmailToStorage(result.email);
    say(t("toast.emailUpdated", { email: result.email }));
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
            onChangeEmail={() => open("email")}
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
      <ChangeEmailDialog
        open={dialog === "email"}
        current={email}
        onClose={close}
        serverError={error}
        onDismissError={() => setError(null)}
        onSubmit={handleChangeEmail}
      />
      <ChangePasswordDialog
        open={dialog === "password"}
        onClose={close}
        serverError={error}
        onDismissError={() => setError(null)}
        onSubmit={handleChangePassword}
      />

      <Snackbar
        open={doneOpen}
        autoHideDuration={6000}
        onClose={() => setDoneOpen(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          severity="success"
          variant="filled"
          onClose={() => setDoneOpen(false)}
        >
          {done}
        </Alert>
      </Snackbar>
    </Box>
  );
}
