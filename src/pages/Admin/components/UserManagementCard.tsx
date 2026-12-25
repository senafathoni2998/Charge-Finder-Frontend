import { useState } from "react";
import { Button, Skeleton, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { deleteUser, patchUser } from "../../../api/users";
import { useAppSelector } from "../../../app/hooks";
import { ConfirmDialog, LoadError, SectionCard } from "../../../components";
import { UI } from "../../../theme/theme";
import SearchField from "../../MainPage/components/SearchField";
import type { AdminUser } from "../types";
import LongList from "./LongList";
import UserListItem, { type UserAction } from "./UserListItem";

type UserManagementCardProps = {
  /** Null until they are loaded. */
  users: AdminUser[] | null;
  /** How many there are, which can be more than the list holds. */
  total: number;
  error?: string;
  onReload: () => Promise<void>;
};

/** All accounts: find one, suspend or delete it, or add another. */
export default function UserManagementCard({
  users,
  total,
  error,
  onReload,
}: UserManagementCardProps) {
  const { t } = useTranslation("admin");
  const ownId = useAppSelector((state) => state.auth.userId);
  const [query, setQuery] = useState("");
  // What is being asked, and about whom. Stays while the question closes.
  const [question, setQuestion] = useState<{
    user: AdminUser;
    action: UserAction;
  } | null>(null);
  const [asking, setAsking] = useState(false);
  const action = question?.action ?? "delete";

  const needle = query.trim().toLowerCase();
  const found = (users ?? []).filter((user) =>
    [user.name, user.email].some((text) => text.toLowerCase().includes(needle)),
  );

  const handleConfirm = async () => {
    if (!question) return null;
    const { user } = question;
    const answer =
      action === "delete"
        ? await deleteUser(user.id)
        : await patchUser({
            userId: user.id,
            data: { status: action === "suspend" ? "suspended" : "active" },
          });
    if (!answer.ok) {
      // It can have worked all the same, or somebody else was first.
      void onReload();
      return answer.error ?? t("errors.changeUser");
    }
    await onReload();
    return null;
  };

  return (
    <SectionCard
      title={t("userCard.title")}
      right={
        <Button
          component={Link}
          to="/admin/users/new"
          variant="contained"
          startIcon={<AddIcon />}
        >
          {t("userCard.add")}
        </Button>
      }
    >
      <SearchField
        label={t("userCard.search")}
        placeholder={t("userCard.searchPlaceholder")}
        value={query}
        onChange={setQuery}
      />
      {users && users.length < total ? (
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t("userCard.cutOff", { listed: users.length, total })}
        </Typography>
      ) : null}

      {error ? (
        <LoadError message={error} onRetry={() => void onReload()} />
      ) : !users ? (
        <Skeleton variant="rounded" height={240} sx={{ borderRadius: 3 }} />
      ) : found.length ? (
        <LongList items={found}>
          {(user) => (
            <UserListItem
              user={user}
              isYou={user.id === ownId}
              onAction={(next) => {
                setQuestion({ user, action: next });
                setAsking(true);
              }}
            />
          )}
        </LongList>
      ) : (
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t("userCard.noMatch")}
        </Typography>
      )}

      <ConfirmDialog
        open={asking}
        title={t(`${action}.title`, { name: question?.user.name })}
        message={t(`${action}.message`)}
        confirmLabel={t(`${action}.action`)}
        harmless={action === "activate"}
        onConfirm={handleConfirm}
        onClose={() => setAsking(false)}
      />
    </SectionCard>
  );
}
