import React, { useEffect, useState } from 'react';

export const CAFE_PHOTOS = {
  /** Foto 02 — Fasad senja dengan papan neon hijau NOLIMIT */
  facadeSunset: '/assets/cafe/foto-02.webp',
  /** Foto 03 — Interior cerah sofa hijau tua dan meja kayu */
  interiorSofas: '/assets/cafe/foto-03.webp',
  /** Foto 04 — Deretan meja kayu dan sofa hijau di dalam ruangan */
  tablesGrid: '/assets/cafe/foto-04.webp',
  /** Bar kopi dengan counter hijau 'Coffee' dan mesin espresso (tanpa orang) */
  coffeeBar: '/assets/aistudio/Gemini_Generated_Image_cw2k4mcw2k4mcw2k_bb6837c2.jpeg',
  /** Area mesin espresso & bar kopi bersih tanpa orang (Antrean Live) */
  baristaAction: '/assets/aistudio/image_bb209d6d.png',
  /** Foto 09 — Meja kayu penuh hidangan dengan latar neon 'Nolimit' */
  foodSpread: '/assets/cafe/foto-09.webp',
  /** Foto 14 — Teras malam bangku beton berlampu LED */
  eveningCourtyard: '/assets/cafe/foto-14.webp',
  /** Foto 17 — Area duduk indoor luas dengan sofa hijau & tiang */
  spaciousLounge: '/assets/cafe/foto-17.webp',
  /** Foto 19 — Area courtyard dengan pohon kamboja & pencahayaan hangat */
  courtyardGarden: '/assets/cafe/foto-19.webp',
} as const;

interface CafeBackdropProps {
  imageUrl: string;
  variant?: 'customer' | 'admin';
}

/**
 * Full-viewport fixed cafe photo backdrop with smooth crossfade and high-contrast
 * warm-cream (#F7EFE2) / deep-forest (#0F241D) overlay scrims.
 */
export const CafeBackdrop: React.FC<CafeBackdropProps> = ({
  imageUrl,
  variant = 'customer',
}) => {
  const [displayedUrl, setDisplayedUrl] = useState(imageUrl);
  const [previousUrl, setPreviousUrl] = useState<string | null>(null);
  const [isFading, setIsFading] = useState(false);

  useEffect(() => {
    if (imageUrl === displayedUrl) return;

    let cancelled = false;
    const img = new Image();
    img.src = imageUrl;

    const commitSwap = () => {
      if (cancelled) return;
      setPreviousUrl(displayedUrl);
      setDisplayedUrl(imageUrl);
      setIsFading(true);
    };

    if (img.complete) {
      commitSwap();
    } else {
      img.onload = commitSwap;
      img.onerror = commitSwap;
    }

    return () => {
      cancelled = true;
    };
  }, [imageUrl, displayedUrl]);

  useEffect(() => {
    if (!isFading) return;
    const timer = window.setTimeout(() => {
      setIsFading(false);
      setPreviousUrl(null);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [isFading]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden bg-[var(--bg-canvas)] print:hidden"
    >
      {/* Previous image layer kept underneath during crossfade */}
      {previousUrl && (
        <div
          className="cafe-bg-photo absolute inset-0"
          style={{ backgroundImage: `url(${previousUrl})` }}
        />
      )}

      {/* Active cafe photo layer */}
      <div
        key={displayedUrl}
        className={`cafe-bg-photo absolute inset-0 ${previousUrl ? 'cafe-bg-enter' : ''}`}
        style={{ backgroundImage: `url(${displayedUrl})` }}
      />

      {/* Crisp, vivid cafe backdrop scrim matching light & dark visual references */}
      {variant === 'admin' ? (
        <>
          <div
            className="absolute inset-0 dark:hidden"
            style={{
              background:
                'linear-gradient(180deg, rgba(247, 239, 226, 0.28) 0%, rgba(247, 239, 226, 0.36) 48%, rgba(247, 239, 226, 0.48) 100%)',
            }}
          />
          <div
            className="hidden dark:block absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(10, 26, 21, 0.38) 0%, rgba(15, 36, 29, 0.48) 48%, rgba(15, 36, 29, 0.58) 100%)',
            }}
          />
        </>
      ) : (
        <>
          <div
            className="absolute inset-0 dark:hidden"
            style={{
              background:
                'linear-gradient(180deg, rgba(16, 36, 29, 0.14) 0%, rgba(247, 239, 226, 0.28) 38%, rgba(247, 239, 226, 0.44) 100%)',
            }}
          />
          <div
            className="hidden dark:block absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(10, 24, 19, 0.34) 0%, rgba(15, 36, 29, 0.44) 45%, rgba(15, 36, 29, 0.56) 100%)',
            }}
          />
        </>
      )}
    </div>
  );
};
