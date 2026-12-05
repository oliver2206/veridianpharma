import {
  MAX_PRODUCT_IMAGE_BYTES,
  MAX_PRODUCT_IMAGE_DATA_URL_LENGTH,
} from '../lib/productImageConstants';

const DATA_URL_PATTERN = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/;

export interface DecodedProductImage {
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
  data: Buffer;
}

export function decodeProductImageDataUrl(value: unknown): DecodedProductImage | null {
  if (typeof value !== 'string' || value.length > MAX_PRODUCT_IMAGE_DATA_URL_LENGTH) {
    return null;
  }

  const match = DATA_URL_PATTERN.exec(value);
  if (!match) return null;

  const data = Buffer.from(match[2], 'base64');
  if (data.length === 0 || data.length > MAX_PRODUCT_IMAGE_BYTES || data.toString('base64') !== match[2]) {
    return null;
  }

  const contentType = match[1] as DecodedProductImage['contentType'];
  const isJpeg = contentType === 'image/jpeg' && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  const isPng =
    contentType === 'image/png' &&
    data.length >= 8 &&
    data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp =
    contentType === 'image/webp' &&
    data.length >= 12 &&
    data.toString('ascii', 0, 4) === 'RIFF' &&
    data.toString('ascii', 8, 12) === 'WEBP';

  if (!isJpeg && !isPng && !isWebp) return null;
  return { contentType, data };
}
