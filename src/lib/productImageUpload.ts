import {
  MAX_PRODUCT_IMAGE_BYTES,
  MAX_PRODUCT_IMAGE_DATA_URL_LENGTH,
} from './productImageConstants';

const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function prepareProductImage(file: File): Promise<string> {
  if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Choose a JPEG, PNG, or WebP image.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Choose an image no larger than 12 MB.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('The selected image could not be opened.'));
      image.src = objectUrl;
    });
    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error('The selected image has no readable dimensions.');
    }

    for (const dimension of [640, 480, 320]) {
      const scale = Math.min(1, dimension / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Image processing is unavailable in this browser.');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.82, 0.68, 0.54]) {
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64Length = dataUrl.length - dataUrl.indexOf(',') - 1;
        const bytes = Math.floor((base64Length * 3) / 4);
        if (
          dataUrl.startsWith('data:image/jpeg;base64,') &&
          bytes <= MAX_PRODUCT_IMAGE_BYTES &&
          dataUrl.length <= MAX_PRODUCT_IMAGE_DATA_URL_LENGTH
        ) {
          return dataUrl;
        }
      }
    }

    throw new Error('The image could not be compressed to 700 KB. Choose a smaller image.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
