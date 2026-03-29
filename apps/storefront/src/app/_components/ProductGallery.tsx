'use client';

/**
 * ProductGallery — client component.
 *
 * Renders a main image with a thumbnail strip below it.
 * Thumbnails are clickable to switch the main image.
 */

import { useState } from 'react';
import Image from 'next/image';

interface GalleryImage {
  id: string;
  url: string;
  alt_text: string | null;
  sort_order: number;
}

interface Props {
  images: GalleryImage[];
  title: string;
}

export function ProductGallery({ images, title }: Props): JSX.Element {
  const [selectedIndex, setSelectedIndex] = useState(0);

  if (images.length === 0) {
    return (
      <div className="aspect-square bg-gray-100 rounded-2xl flex items-center justify-center text-gray-300">
        <svg
          className="w-24 h-24"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1}
            d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M13.5 10.5h.008v.008H13.5V10.5z"
          />
        </svg>
      </div>
    );
  }

  const current = images[selectedIndex];

  if (!current) {
    // selectedIndex is out of bounds — reset to first image
    return null as unknown as JSX.Element;
  }

  return (
    <div className="space-y-3">
      {/* Main image */}
      <div className="relative aspect-square rounded-2xl overflow-hidden bg-gray-50 border border-gray-100">
        <Image
          src={current.url}
          alt={current.alt_text ?? title}
          fill
          sizes="(max-width: 1024px) 100vw, 50vw"
          className="object-cover"
          priority
        />
      </div>

      {/* Thumbnail strip */}
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setSelectedIndex(i)}
              aria-label={`View image ${i + 1}`}
              className={`relative flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-colors ${
                i === selectedIndex
                  ? 'border-primary-500'
                  : 'border-transparent hover:border-gray-300'
              }`}
            >
              <Image
                src={img.url}
                alt={img.alt_text ?? `${title} image ${i + 1}`}
                fill
                sizes="64px"
                className="object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
