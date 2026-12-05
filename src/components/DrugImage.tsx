import { useEffect, useState } from 'react';
import { Package } from 'lucide-react';

interface DrugImageProps {
  sku: string;
  imageUrl?: string;
  fallbackUrl?: string;
  alt: string;
  className?: string;
}

// Tries a real product photo first (public/assets/products/<SKU>.jpg|png|webp),
// then the entry's built-in image, so adding a photo just means dropping a file in.
export function DrugImage({ sku, imageUrl, fallbackUrl, alt, className }: DrugImageProps) {
  const candidates = [
    ...(imageUrl ? [imageUrl] : []),
    `/assets/products/${sku}.jpg`,
    `/assets/products/${sku}.png`,
    `/assets/products/${sku}.webp`,
    ...(fallbackUrl ? [fallbackUrl] : []),
  ];
  const [index, setIndex] = useState(0);
  useEffect(() => setIndex(0), [sku, imageUrl, fallbackUrl]);
  if (index >= candidates.length) {
    return (
      <div
        role="img"
        aria-label={`${alt} image unavailable`}
        className={`${className ?? ''} flex items-center justify-center text-slate-300`}
      >
        <Package className="h-5 w-5" aria-hidden="true" />
      </div>
    );
  }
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
