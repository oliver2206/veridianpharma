import { useState } from 'react';

interface DrugImageProps {
  sku: string;
  fallbackUrl?: string;
  alt: string;
  className?: string;
}

// Tries a real product photo first (public/assets/products/<SKU>.jpg|png|webp),
// then the entry's built-in image, so adding a photo just means dropping a file in.
export function DrugImage({ sku, fallbackUrl, alt, className }: DrugImageProps) {
  const candidates = [
    `/assets/products/${sku}.jpg`,
    `/assets/products/${sku}.png`,
    `/assets/products/${sku}.webp`,
    ...(fallbackUrl ? [fallbackUrl] : []),
  ];
  const [index, setIndex] = useState(0);
  if (index >= candidates.length) return null;
  return (
    <img
      key={candidates[index]}
      src={candidates[index]}
      alt={alt}
      className={className}
      onError={() => setIndex((i) => i + 1)}
    />
  );
}
