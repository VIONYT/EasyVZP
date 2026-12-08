import { HttpError } from './http.js';

export const MAX_IMAGE_BYTES = 512 * 1024;

/** Bildtyp anhand der ersten Bytes (Magic Bytes), nicht anhand der Angabe des Clients. */
export function imageType(buf: Buffer): 'image/png' | 'image/jpeg' | undefined {
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  return undefined;
}

/** Nimmt ein Bild als Base64 oder Data-URL entgegen; nur PNG/JPEG bis 512 KB. */
export function decodeImage(data: string): Buffer {
  const base64 = data.replace(/^data:image\/(png|jpeg);base64,/, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(base64)) throw new HttpError(400, 'image_invalid');
  const buf = Buffer.from(base64, 'base64');
  if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) throw new HttpError(400, 'image_too_large');
  if (!imageType(buf)) throw new HttpError(400, 'image_type');
  return buf;
}
