import { useState } from "react";
import { Alert, Box, Snackbar, Stack } from "@mui/material";
import { useLoaderData, useRevalidator } from "react-router";
import { useTranslation } from "react-i18next";
import { ConfirmDialog } from "../../components";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import {
  accountDeleted,
  emailChanged,
  updateProfile,
} from "../../features/auth/authSlice";
import type {
  ChangeEmailValues,
  ChangePasswordValues,
  EditProfileValues,
} from "../../forms/schemas";
import { UI } from "../../theme/theme";
import { resolveAssetUrl } from "../../utils/assets";
import { syncPush } from "../../utils/push";
import { saveJson } from "../../utils/saveFile";
import { requestResetLink } from "../Login/loginRoute";
import { forgetRememberedLoginEmail } from "../Login/loginStorage";
import AccountCard from "./components/AccountCard";
import CarsCard from "./components/CarsCard";
import ChangeEmailDialog from "./components/ChangeEmailDialog";
import ChangePasswordDialog from "./components/ChangePasswordDialog";
import ChargingHistoryCard from "./components/ChargingHistoryCard";
import DeleteAccountDialog, { type Outcome } from "./components/DeleteAccountDialog";
import EditProfileDialog from "./components/EditProfileDialog";
import ProfileOverviewCard from "./components/ProfileOverviewCard";
import ReservationsCard from "./components/ReservationsCard";
import {
  changeEmailRequest,
  changePasswordRequest,
  deleteAccountRequest,
  ownDataRequest,
  updateProfileRequest,
} from "./profileRequests";
import {
  clearAuthStorage,
  persistEmailToStorage,
  persistProfileToStorage,
} from "./profileStorage";
import type { ProfileLoaderData } from "./types";

export { profileAction, profileLoader } from "./profileRoute";

type DialogName = "profile" | "email" | "password" | "newPassword" | "delete";

export default function ProfilePage() {
  const dispatch = useAppDispatch();
  const { t } = useTranslation("profile");
  const loaderData = useLoaderData() as ProfileLoaderData | undefined;
  const { revalidate } = useRevalidator();
  const { email, userId, name, region, role } = useAppSelector((state) => state.auth);
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<Outcome>({ text: "", severity: "success" });
  const [saidOpen, setSaidOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const avatarUrl = resolveAssetUrl(loaderData?.user?.image);
  // Whoever signs in with Google may have none, and needs one to change the address.
  const hasPassword = loaderData?.user?.hasPassword !== false;

  const say = (outcome: Outcome) => {
    setSaid(outcome);
    setSaidOpen(true);
  };
  const open = (next: DialogName) => {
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
    say({ text: t("toast.passwordUpdated"), severity: "success" });
    close();
  };

  /** Answers why there is no link, if there is none. */
  const handleCreatePassword = async () => {
    const result = await requestResetLink(email ?? "");
    if (!result.ok) return result.error;
    say({ text: t("toast.linkSent", { email }), severity: "success" });
  };

  const handleChangeEmail = async (values: ChangeEmailValues) => {
    setError(null);
    const result = await changeEmailRequest(values);
    if (!result.ok) return setError(result.error);
    dispatch(emailChanged(result.email));
    persistEmailToStorage(result.email);
    say({ text: t("toast.emailUpdated", { email: result.email }), severity: "success" });
    close();
  };

  /** Saves a copy of their data, and answers how that went. */
  const download = async (): Promise<Outcome> => {
    setDownloading(true);
    const result = await ownDataRequest();
    setDownloading(false);
    if (!result.ok) return { text: result.error, severity: "error" };
    saveJson(`chargefinder-${new Date().toISOString().slice(0, 10)}.json`, result.data);
    return { text: t("toast.dataDownloaded"), severity: "success" };
  };

  const handleDeleteAccount = async (proof: string) => {
    setError(null);
    const result = await deleteAccountRequest(
      hasPassword ? { currentPassword: proof } : { email: proof },
    );
    if (!result.ok) return setError(result.error);
    // Before the page notices, which leads whoever is signed out away from here.
    clearAuthStorage();
    forgetRememberedLoginEmail();
    dispatch(accountDeleted());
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
            onChangeEmail={() => open(hasPassword ? "email" : "newPassword")}
            onChangePassword={() => open(hasPassword ? "password" : "newPassword")}
            hasPassword={hasPassword}
            onDownload={() => void download().then(say)}
            downloading={downloading}
            // The server refuses it too: this one may be the last.
            onDelete={role === "admin" ? undefined : () => open("delete")}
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
        hasGoogle={loaderData?.user?.hasGoogle}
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
      <ConfirmDialog
        open={dialog === "newPassword"}
        title={t("account.newPassword")}
        message={t("newPasswordDialog.message", { email })}
        confirmLabel={t("newPasswordDialog.send")}
        harmless
        onConfirm={handleCreatePassword}
        onClose={close}
      />

      <DeleteAccountDialog
        open={dialog === "delete"}
        onClose={close}
        serverError={error}
        onDismissError={() => setError(null)}
        onDownload={download}
        address={hasPassword ? undefined : (email ?? undefined)}
        onSubmit={handleDeleteAccount}
      />

      <Snackbar
        open={saidOpen}
        autoHideDuration={6000}
        onClose={() => setSaidOpen(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert
          severity={said.severity}
          variant="filled"
          onClose={() => setSaidOpen(false)}
        >
          {said.text}
        </Alert>
      </Snackbar>
    </Box>
  );
}
