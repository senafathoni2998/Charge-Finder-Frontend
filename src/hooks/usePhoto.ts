import { useEffect, useState } from "react";
import { shrinkPhoto } from "../utils/photo";

/** Takes a photo from the device, and makes it small enough to upload. */
export function usePhoto(maxSide?: number) {
  /** The photo to upload, if one was chosen. */
  const [file, setFile] = useState<File | null>(null);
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
      const photo = await shrinkPhoto(original, maxSide);
      setFile(photo);
      setUrl(URL.createObjectURL(photo));
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setPreparing(false);
  };

  const clear = () => {
    setFile(null);
    setUrl(null);
    setFailed(false);
  };

  return { file, url, preparing, failed, pick, clear };
}

export type PickedPhoto = ReturnType<typeof usePhoto>;
