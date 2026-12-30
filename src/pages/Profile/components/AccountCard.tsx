import type { ReactNode } from "react";
import {
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
} from "@mui/material";
import AlternateEmailIcon from "@mui/icons-material/AlternateEmail";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import LanguageIcon from "@mui/icons-material/Language";
import LockIcon from "@mui/icons-material/Lock";
import LogoutIcon from "@mui/icons-material/Logout";
import PersonIcon from "@mui/icons-material/Person";
import PrivacyTipIcon from "@mui/icons-material/PrivacyTip";
import { Form, Link, useNavigation } from "react-router";
import { useTranslation } from "react-i18next";
import { LanguageToggle, SectionCard } from "../../../components";
import { UI } from "../../../theme/theme";

type AccountCardProps = {
  onEditProfile: () => void;
  onChangeEmail: () => void;
  onChangePassword: () => void;
};

const ROW = { borderRadius: 3, px: 1, minHeight: 52 };

const Icon = ({ children }: { children: ReactNode }) => (
  <ListItemIcon sx={{ minWidth: 40, color: UI.brand }}>{children}</ListItemIcon>
);

/** Settings of the account itself, which are needed far less often than the cars. */
export default function AccountCard({
  onEditProfile,
  onChangeEmail,
  onChangePassword,
}: AccountCardProps) {
  const { t } = useTranslation("profile");
  const signingOut = useNavigation().state !== "idle";

  return (
    <SectionCard title={t("account.title")}>
      <List disablePadding sx={{ mx: -1 }}>
        <ListItem disablePadding>
          <ListItemButton onClick={onEditProfile} sx={ROW}>
            <Icon>
              <PersonIcon />
            </Icon>
            <ListItemText primary={t("account.edit")} />
            <ChevronRightIcon sx={{ color: UI.text3 }} />
          </ListItemButton>
        </ListItem>
        <ListItem disablePadding>
          <ListItemButton onClick={onChangeEmail} sx={ROW}>
            <Icon>
              <AlternateEmailIcon />
            </Icon>
            <ListItemText primary={t("account.email")} />
            <ChevronRightIcon sx={{ color: UI.text3 }} />
          </ListItemButton>
        </ListItem>
        <ListItem disablePadding>
          <ListItemButton onClick={onChangePassword} sx={ROW}>
            <Icon>
              <LockIcon />
            </Icon>
            <ListItemText primary={t("account.password")} />
            <ChevronRightIcon sx={{ color: UI.text3 }} />
          </ListItemButton>
        </ListItem>
        <ListItem sx={ROW}>
          <Icon>
            <LanguageIcon />
          </Icon>
          <ListItemText primary={t("language.title", { ns: "common" })} />
          <LanguageToggle />
        </ListItem>
        <ListItem disablePadding>
          <ListItemButton component={Link} to="/terms" sx={ROW}>
            <Icon>
              <PrivacyTipIcon />
            </Icon>
            <ListItemText primary={t("account.terms")} />
            <ChevronRightIcon sx={{ color: UI.text3 }} />
          </ListItemButton>
        </ListItem>
        <ListItem disablePadding>
          <Form method="post" style={{ width: "100%" }}>
            <input type="hidden" name="intent" value="logout" />
            <ListItemButton
              component="button"
              type="submit"
              disabled={signingOut}
              sx={{ ...ROW, width: "100%", color: "error.main" }}
            >
              <ListItemIcon sx={{ minWidth: 40, color: "inherit" }}>
                <LogoutIcon />
              </ListItemIcon>
              <ListItemText primary={t("account.signOut")} />
            </ListItemButton>
          </Form>
        </ListItem>
      </List>
    </SectionCard>
  );
}
