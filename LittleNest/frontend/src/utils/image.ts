import { UserError } from "@/services/api/http";
/**
 * Reads an image file and returns a compressed JPEG data URL (max `size` px on
 * the long side). Used for seller product photos in the mock backend; with the
 * real API the file would be uploaded (multipart) and a URL returned instead.
 */
export async function fileToDataUrl(file: File, size = 900, quality = 0.82): Promise<string> {
  if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(file.type)) throw new UserError("Please choose a JPG, PNG or WebP image.");
  if (file.size > 12 * 1024 * 1024) throw new UserError("That image is larger than 12 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#F5F2EC";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}
