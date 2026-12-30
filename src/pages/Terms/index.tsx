import { Box, Link, Stack, Typography } from "@mui/material";
import { Trans, useTranslation } from "react-i18next";
import { SectionCard } from "../../components";
import { UI } from "../../theme/theme";
import { contactEmail } from "../../utils/contactEmail";

/** Since when the text counts. It changes together with the text. */
const SINCE = new Date(2026, 11, 31);

type Section = { title: string; body?: string; items?: string[] };

/**
 * What people agree to when they sign up, and what happens to their data.
 *
 * Every sentence about data is a promise. Whoever changes what is stored, for how long, or
 * which service receives it, changes the text as well.
 */
export default function TermsPage() {
  const { t, i18n } = useTranslation("terms");
  const email = contactEmail();
  const text = { color: UI.text2, lineHeight: 1.6 };

  const sectionsOf = (part: "terms" | "privacy") =>
    (t(`${part}.sections`, { returnObjects: true }) as Section[]).map(
      ({ title, body, items }) => (
        <Box key={title}>
          <Typography component="h3" variant="body2" sx={{ fontWeight: 700, color: UI.text }}>
            {title}
          </Typography>
          {body ? (
            <Typography variant="body2" sx={text}>
              {body}
            </Typography>
          ) : null}
          {items ? (
            <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5 }}>
              {items.map((item) => (
                <Typography key={item} component="li" variant="body2" sx={{ ...text, mb: 0.75 }}>
                  {item}
                </Typography>
              ))}
            </Box>
          ) : null}
        </Box>
      ),
    );

  return (
    <Box sx={{ backgroundColor: UI.bg, px: { xs: 2, md: 3 }, py: { xs: 2, md: 3 } }}>
      {/* Not wider: lines of more than about 80 letters are hard to read. */}
      <Stack spacing={2} sx={{ maxWidth: 600, mx: "auto" }}>
        <SectionCard
          title={t("title")}
          heading="h1"
          subtitle={t("since", {
            date: SINCE.toLocaleDateString(i18n.language || undefined, { dateStyle: "long" }),
          })}
        >
          <Typography variant="body2" sx={text}>
            {t("intro")}
          </Typography>
        </SectionCard>
        <SectionCard title={t("terms.title")}>{sectionsOf("terms")}</SectionCard>
        <SectionCard title={t("privacy.title")}>
          {sectionsOf("privacy")}
          {email ? (
            <Typography variant="body2" sx={{ ...text, overflowWrap: "anywhere" }}>
              <Trans
                t={t}
                i18nKey="contact"
                values={{ email }}
                components={{ a: <Link href={`mailto:${email}`} sx={{ fontWeight: 700 }} /> }}
              />
            </Typography>
          ) : null}
        </SectionCard>
      </Stack>
    </Box>
  );
}
