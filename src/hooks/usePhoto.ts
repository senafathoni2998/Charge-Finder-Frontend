import { useEffect, useState } from "react";
import { shrinkPhoto } from "../utils/photo";

type Prepared = { file: File; thumb: File | null };

/**
 * Takes a photo from the device, and makes it small enough to upload. With `thumbSide` it
 * makes a second one for lists.
 */
export function usePhoto(maxSide?: number, thumbSide?: number) {
  /** The photo to upload, if one was chosen. */
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  /** Still being made smaller. Sending the form now would leave it out. */
  const [preparing, setPreparing] = useState(false);
  const [failed, setFailed] = useState(false);

  // Frees a preview once it is replaced, or the form is gone.
  useEffect(() => {
    if (!url) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);

  const pick = async (original: File) => {
    setPreparing(true);
    try {
      const file = await shrinkPhoto(original, maxSide);
      const thumb = thumbSide ? await shrinkPhoto(original, thumbSide) : null;
      setPrepared({ file, thumb });
      setUrl(URL.createObjectURL(file));
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setPreparing(false);
  };

  const clear = () => {
    setPrepared(null);
    setUrl(null);
    setFailed(false);
  };

  return {
    file: prepared?.file ?? null,
    thumb: prepared?.thumb ?? null,
    url,
    preparing,
    failed,
    pick,
    clear,
  };
}

export type PickedPhoto = ReturnType<typeof usePhoto>;

/** Wide enough for the top of the station page on a large screen, and small for lists. */
export const useStationPhoto = () => {
  const photo = usePhoto(1600, 240);
  const { file: picture, thumb } = photo;
  return { ...photo, upload: picture && thumb ? { picture, thumb } : null };
};
