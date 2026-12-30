import { useState } from "react";
import {
  Alert,
  Box,
  Button,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { useTranslation } from "react-i18next";
import {
  addStationPicture,
  changeStationPicture,
  removeStationPicture,
  type PicturesResult,
} from "../../../api/adminStations";
import {
  ConfirmDialog,
  SectionCard,
  StationPhotoField,
  Tag,
} from "../../../components";
import { useStationPhoto } from "../../../hooks/usePhoto";
import type { StationPicture } from "../../../models/model";
import { UI } from "../../../theme/theme";
import { resolveAssetUrl } from "../../../utils/assets";
import type { Station } from "../types";

// The same as at the server.
const MOST = 5;
const LONGEST_CAPTION = 60;

/** For admins: the photos of a station, a sample or a real one. */
export default function StationPhotos({
  station: { id, pictures: photos = [] },
  onChanged,
  onStale,
}: {
  station: Station;
  /** With all photos that there are now. */
  onChanged: (pictures: StationPicture[]) => void;
  /** The server said no. That can be because somebody else changed them. */
  onStale: () => Promise<void>;
}) {
  const { t } = useTranslation("stationDetail");
  const photo = useStationPhoto();
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState<"upload" | "other" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<StationPicture | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  /** Answers what went wrong, if anything did. */
  const run = async (kind: typeof busy, request: Promise<PicturesResult>) => {
    setBusy(kind);
    setError(null);
    const answer = await request;
    if (answer.ok) onChanged(answer.pictures);
    else await onStale();
    setBusy(null);
    return answer.ok ? null : (answer.error ?? t("page.couldNotChange"));
  };

  const handleUpload = async () => {
    if (!photo.upload) return;
    const problem = await run(
      "upload",
      addStationPicture(id, photo.upload, caption),
    );
    setError(problem);
    if (problem) return;
    photo.clear();
    setCaption("");
  };

  const handleChange = async (
    pictureId: string,
    change: Parameters<typeof changeStationPicture>[2],
  ) => {
    const problem = await run(
      "other",
      changeStationPicture(id, pictureId, change),
    );
    setError(problem);
    if (!problem) setEditing(null);
  };

  return (
    <SectionCard title={t("photos.title")}>
      <Typography variant="body2" sx={{ color: UI.text2 }}>
        {t("photos.hint")}
      </Typography>

      {photos.length ? (
        <Stack
          component="ul"
          spacing={1.5}
          sx={{ m: 0, p: 0, listStyle: "none" }}
        >
          {photos.map((picture, i) => {
            const name = picture.label ?? t("photos.nth", { number: i + 1 });
            /** Each row has the same buttons. */
            const about = (action: string) => ({
              "aria-label": `${action}: ${name}`,
            });
            return (
              <Stack
                component="li"
                key={picture.id}
                direction="row"
                spacing={1.5}
                sx={{ alignItems: "flex-start" }}
              >
                <Box
                  component="img"
                  src={resolveAssetUrl(picture.thumb) ?? undefined}
                  alt=""
                  sx={{
                    width: 96,
                    height: 72,
                    flexShrink: 0,
                    objectFit: "cover",
                    borderRadius: 2,
                    background: UI.brandGrad,
                  }}
                />
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  {editing === picture.id ? (
                    <CaptionForm
                      caption={picture.label ?? ""}
                      disabled={busy !== null}
                      onSave={(label) =>
                        void handleChange(picture.id, { label })
                      }
                      onCancel={() => setEditing(null)}
                    />
                  ) : (
                    <>
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: "center" }}
                      >
                        <Typography
                          variant="body2"
                          sx={{ fontWeight: 700, minWidth: 0 }}
                          noWrap
                        >
                          {name}
                        </Typography>
                        {i === 0 ? (
                          <Tag tone="brand" label={t("photos.main")} />
                        ) : null}
                      </Stack>
                      {i === 0 ? (
                        <Typography variant="body2" sx={{ color: UI.text2 }}>
                          {t("photos.mainHint")}
                        </Typography>
                      ) : null}
                      <Stack
                        direction="row"
                        useFlexGap
                        sx={{ flexWrap: "wrap", ml: -0.75 }}
                      >
                        {i > 0 ? (
                          <Button
                            size="small"
                            disabled={busy !== null}
                            onClick={() =>
                              void handleChange(picture.id, { first: true })
                            }
                            {...about(t("photos.makeMain"))}
                          >
                            {t("photos.makeMain")}
                          </Button>
                        ) : null}
                        <Button
                          size="small"
                          disabled={busy !== null}
                          onClick={() => setEditing(picture.id)}
                          {...about(t("photos.editCaption"))}
                        >
                          {t("photos.editCaption")}
                        </Button>
                        <Button
                          size="small"
                          color="error"
                          disabled={busy !== null}
                          onClick={() => setRemoving(picture)}
                          {...about(t("photos.remove"))}
                        >
                          {t("photos.remove")}
                        </Button>
                      </Stack>
                    </>
                  )}
                </Box>
              </Stack>
            );
          })}
        </Stack>
      ) : null}

      {photos.length >= MOST ? (
        <Typography variant="body2" sx={{ color: UI.text2 }}>
          {t("photos.full")}
        </Typography>
      ) : (
        <StationPhotoField
          photo={photo}
          chooseLabel={t("photos.add")}
          disabled={busy !== null}
        />
      )}
      {photo.upload ? (
        <>
          <TextField
            label={t("photos.caption")}
            helperText={t("photos.captionExample")}
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            disabled={busy !== null}
            size="small"
            slotProps={{ htmlInput: { maxLength: LONGEST_CAPTION } }}
          />
          <Button
            variant="contained"
            disabled={busy !== null || photo.preparing}
            onClick={() => void handleUpload()}
            sx={{ alignSelf: "flex-start" }}
          >
            {t(busy === "upload" ? "photos.uploading" : "photos.upload")}
          </Button>
        </>
      ) : null}
      {error ? <Alert severity="error">{error}</Alert> : null}

      <ConfirmDialog
        open={removing !== null}
        title={t("photos.removeTitle")}
        message={t("photos.removeText")}
        confirmLabel={t("photos.remove")}
        onConfirm={() =>
          removing ? run("other", removeStationPicture(id, removing.id)) : null
        }
        onClose={() => setRemoving(null)}
      />
    </SectionCard>
  );
}

function CaptionForm({
  caption,
  disabled,
  onSave,
  onCancel,
}: {
  caption: string;
  disabled: boolean;
  onSave: (caption: string) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("stationDetail");
  const [value, setValue] = useState(caption);
  return (
    <Stack
      component="form"
      spacing={1}
      onSubmit={(event) => {
        event.preventDefault();
        onSave(value.trim());
      }}
    >
      <TextField
        label={t("photos.caption")}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        disabled={disabled}
        autoFocus
        size="small"
        fullWidth
        slotProps={{ htmlInput: { maxLength: LONGEST_CAPTION } }}
      />
      <Stack direction="row" spacing={1}>
        <Button
          type="submit"
          variant="contained"
          size="small"
          disabled={disabled}
        >
          {t("photos.save")}
        </Button>
        <Button size="small" disabled={disabled} onClick={onCancel}>
          {t("actions.cancel", { ns: "common" })}
        </Button>
      </Stack>
    </Stack>
  );
}
