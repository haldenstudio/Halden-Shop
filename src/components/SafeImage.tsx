import { useState } from 'react';
import { Leaf } from 'lucide-react';

interface SafeImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
  fallbackLabel?: string;
}

export function SafeImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  loading = 'lazy',
  fallbackLabel,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className="w-full h-full flex flex-col items-center justify-center bg-[#EAE7DF] text-[#5F6662] p-4 text-center"
        role="img"
        aria-label={alt}
      >
        <Leaf className="w-6 h-6 text-[#6B8275] mb-2" strokeWidth={1.5} />
        {fallbackLabel && (
          <span className="text-xs tracking-wide text-[#5F6662] max-w-[180px] truncate">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
