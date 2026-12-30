import { useRef, type ChangeEvent } from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import { useTranslation } from "react-i18next";
import type { PickedPhoto } from "../hooks/usePhoto";
import { UI } from "../theme/theme";

/** Picks a photo of a station from the device, and shows it before it is uploaded. */
export default function StationPhotoField({
  photo,
  chooseLabel,
  disabled,
}: {
  photo: PickedPhoto;
  /** Defaults to "Choose photo". */
  chooseLabel?: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation("addStation");
  const input = useRef<HTMLInputElement>(null);
  const label = photo.url
    ? t("photo.change")
    : (chooseLabel ?? t("photo.choose"));

  const handlePick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    await photo.pick(file);
    // Lets the same file be picked again.
    if (input.current) input.current.value = "";
  };

  return (
    <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
      {photo.url ? (
        <Box
          component="img"
          src={photo.url}
          alt={t("photo.alt")}
          sx={{
            width: "100%",
            maxWidth: 360,
            aspectRatio: "16 / 9",
            objectFit: "cover",
            borderRadius: 3,
            border: `1px solid ${UI.border2}`,
          }}
        />
      ) : null}
      <Stack direction="row" spacing={1}>
        <Button
          variant="outlined"
          size="small"
          startIcon={<ImageOutlinedIcon />}
          disabled={disabled || photo.preparing}
          onClick={() => input.current?.click()}
        >
          {photo.preparing ? t("photo.preparing", { ns: "common" }) : label}
        </Button>
        {photo.url && !photo.preparing ? (
          <Button
            size="small"
            startIcon={<DeleteOutlineIcon />}
            disabled={disabled}
            onClick={photo.clear}
            sx={{ color: UI.text2 }}
          >
            {t("photo.remove")}
          </Button>
        ) : null}
      </Stack>
      <input
        ref={input}
        hidden
        type="file"
        accept="image/*"
        aria-label={label}
        disabled={disabled}
        onChange={(event) => void handlePick(event)}
      />
      {photo.failed ? (
        <Typography role="alert" variant="body2" color="error">
          {t("photo.failed", { ns: "common" })}
        </Typography>
      ) : null}
    </Stack>
  );
}
