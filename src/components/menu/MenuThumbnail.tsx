import React, { useState } from 'react';
import { Coffee } from 'lucide-react';
import { cn } from '@/src/lib/format';

interface MenuThumbnailProps {
  name: string;
  image?: string | null;
  isAvailable: boolean;
  className?: string;
}

export const MenuThumbnail: React.FC<MenuThumbnailProps> = ({
  name,
  image,
  isAvailable,
  className,
}) => {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  return (
    <div
      className={cn(
        'relative overflow-hidden bg-[var(--bg-surface-muted)] select-none',
        !isAvailable && 'grayscale opacity-65',
        className
      )}
    >
      {image && !errored ? (
        <>
          {!loaded && (
            <div
              className="skeleton-shimmer absolute inset-0"
              aria-hidden="true"
            />
          )}
          <img
            src={image}
            alt={name}
            width={440}
            height={440}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)}
            onError={() => setErrored(true)}
            className={cn(
              'h-full w-full object-cover transition-opacity duration-300',
              loaded ? 'opacity-100' : 'opacity-0'
            )}
          />
        </>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#17463D] to-[#10332C] p-2 text-center text-[#FBEBD9]">
          <Coffee className="h-7 w-7 text-[#FDB913]" strokeWidth={1.75} />
          <span className="mt-1 line-clamp-2 text-[10px] font-semibold tracking-wide opacity-90">
            {name}
          </span>
        </div>
      )}
    </div>
  );
};
