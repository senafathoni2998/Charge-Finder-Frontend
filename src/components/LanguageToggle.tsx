import { ToggleButton, ToggleButtonGroup } from "@mui/material";
import { useTranslation } from "react-i18next";
import { SUPPORTED_LANGUAGES, type LanguageCode } from "../i18n";

/** Picks the language of the app. */
export default function LanguageToggle() {
  const { t, i18n } = useTranslation();
  const current: LanguageCode = i18n.language?.startsWith("id") ? "id" : "en";

  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={current}
      onChange={(_event, value: LanguageCode | null) => {
        if (value) void i18n.changeLanguage(value);
      }}
      aria-label={t("language.change")}
    >
      {SUPPORTED_LANGUAGES.map((language) => (
        <ToggleButton key={language.code} value={language.code}>
          {language.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
