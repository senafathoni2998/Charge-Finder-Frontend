import { useRef, type ChangeEvent } from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import { useTranslation } from "react-i18next";
import type { PickedPhoto } from "../../../hooks/usePhoto";
import { UI } from "../../../theme/theme";

/** A new photo, or no photo any more. Neither keeps the one there is. */
export type StationPhotoChange = { file: File | null; remove: boolean };

type StationPhotoProps = {
  current?: string | null;
  photo: PickedPhoto;
  onRemove: () => void;
};

export default function StationPhoto({
  current,
  photo,
  onRemove,
}: StationPhotoProps) {
  const { t } = useTranslation("addStation");
  const input = useRef<HTMLInputElement>(null);
  const shown = photo.url ?? current;
  const label = shown ? t("photo.change") : t("photo.choose");

  const handlePick = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    await photo.pick(file);
    // Lets the same file be picked again.
    if (input.current) input.current.value = "";
  };

  return (
    <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 700, color: UI.text2 }}>
          {t("photo.title")}
        </Typography>
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t("photo.hint")}
        </Typography>
      </Box>
      {shown ? (
        <Box
          component="img"
          src={shown}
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
          disabled={photo.preparing}
          onClick={() => input.current?.click()}
        >
          {photo.preparing ? t("photo.preparing", { ns: "common" }) : label}
        </Button>
        {shown && !photo.preparing ? (
          <Button
            size="small"
            startIcon={<DeleteOutlineIcon />}
            onClick={onRemove}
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
