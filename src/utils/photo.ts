import { MAX_IMAGE_UPLOAD_BYTES } from "./assets";

/** Long side of an uploaded profile photo, which is never shown larger than 64 px. */
const PROFILE_SIDE = 512;

const toJpeg = async (image: ImageBitmap, scale: number): Promise<Blob> => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser has no canvas.");
  // Transparent parts would turn black in a JPEG.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((done) =>
    canvas.toBlob(done, "image/jpeg", 0.85),
  );
  if (!blob) throw new Error("The picture could not be saved.");
  return blob;
};

/**
 * A JPEG copy that is small enough to upload: the server takes 500 KB, photos from a
 * phone are several MB. Throws when the file is not a picture this browser can open.
 */
export const shrinkPhoto = async (
  file: File,
  maxSide = PROFILE_SIDE,
): Promise<File> => {
  const image = await createImageBitmap(file);
  let scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  let blob = await toJpeg(image, scale);
  while (blob.size > MAX_IMAGE_UPLOAD_BYTES) {
    scale *= 0.75;
    blob = await toJpeg(image, scale);
  }
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
};
