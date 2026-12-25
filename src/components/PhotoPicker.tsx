import { useRef, type ChangeEvent } from "react";
import { Avatar, Box, Button, Stack, Typography } from "@mui/material";
import PersonIcon from "@mui/icons-material/Person";
import { useTranslation } from "react-i18next";
import type { PickedPhoto } from "../hooks/usePhoto";
import { UI } from "../theme/theme";

type PhotoPickerProps = {
  /** The photo that is there already. */
  current?: string | null;
  photo: PickedPhoto;
};

export default function PhotoPicker({ current, photo }: PhotoPickerProps) {
  const { t } = useTranslation("common");
  const input = useRef<HTMLInputElement>(null);

  const handlePick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    await photo.pick(file);
    // Lets the same file be picked again.
    if (input.current) input.current.value = "";
  };

  const shown = photo.url ?? current ?? undefined;

  return (
    <Box>
      <Typography
        sx={{ color: UI.text2, fontWeight: 700, fontSize: 13, mb: 1 }}
      >
        {t("photo.label")}
      </Typography>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
        <Avatar
          src={shown}
          sx={{ width: 56, height: 56, background: UI.brandGrad }}
        >
          <PersonIcon />
        </Avatar>
        <Button
          variant="outlined"
          size="small"
          disabled={photo.preparing}
          onClick={() => input.current?.click()}
        >
          {photo.preparing
            ? t("photo.preparing")
            : shown
              ? t("photo.change")
              : t("photo.choose")}
        </Button>
        {photo.url && !photo.preparing ? (
          <Button size="small" onClick={photo.clear} sx={{ color: UI.text2 }}>
            {t("photo.undo")}
          </Button>
        ) : null}
      </Stack>
      <input
        ref={input}
        hidden
        type="file"
        accept="image/*"
        aria-label={t("photo.label")}
        onChange={(event) => void handlePick(event)}
      />
      {photo.failed ? (
        <Typography role="alert" variant="body2" color="error" sx={{ mt: 1 }}>
          {t("photo.failed")}
        </Typography>
      ) : null}
    </Box>
  );
}
