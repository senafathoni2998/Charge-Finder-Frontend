import { Link, Typography } from "@mui/material";
import { Trans, useTranslation } from "react-i18next";
import { UI } from "../theme/theme";

/**
 * What somebody agrees to by signing in or signing up.
 *
 * It opens in a tab of its own. In this one, what they typed would be gone when they come
 * back to the form.
 */
export default function TermsNote({ ns }: { ns: "login" | "signup" }) {
  const { t } = useTranslation(ns);

  return (
    <Typography variant="caption" sx={{ color: UI.text2 }}>
      <Trans
        t={t}
        i18nKey="terms"
        components={{
          a: <Link href="/terms" target="_blank" rel="noopener" sx={{ fontWeight: 700 }} />,
        }}
      />
    </Typography>
  );
}
