import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_PRODUCT_IMAGE_BYTES,
  MAX_PRODUCT_IMAGE_DATA_URL_LENGTH,
} from '../lib/productImageConstants';
import { decodeProductImageDataUrl } from './productImage';

const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString('base64');

test('decodes supported product image data URLs', () => {
  const image = decodeProductImageDataUrl(`data:image/jpeg;base64,${jpegHeader}`);
  assert.ok(image);
  assert.equal(image.contentType, 'image/jpeg');
  assert.deepEqual(image.data, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
});

test('rejects unsupported, malformed, and MIME-spoofed product images', () => {
  assert.equal(decodeProductImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), null);
  assert.equal(decodeProductImageDataUrl('data:image/jpeg;base64,not-base64!'), null);
  assert.equal(decodeProductImageDataUrl(`data:image/png;base64,${jpegHeader}`), null);
});

test('rejects product images exceeding the configured payload limits', () => {
  const oversized = Buffer.alloc(MAX_PRODUCT_IMAGE_BYTES + 1);
  oversized[0] = 0xff;
  oversized[1] = 0xd8;
  oversized[2] = 0xff;
  const dataUrl = `data:image/jpeg;base64,${oversized.toString('base64')}`;
  assert.equal(decodeProductImageDataUrl(dataUrl), null);
  assert.equal(decodeProductImageDataUrl(`data:image/jpeg;base64,${jpegHeader}${' '.repeat(MAX_PRODUCT_IMAGE_DATA_URL_LENGTH)}`), null);
});
