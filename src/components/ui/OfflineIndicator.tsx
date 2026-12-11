import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import type { Language } from '@/src/types/menu';
import { getCopy } from '@/src/lib/i18n';

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const OfflineIndicator: React.FC<{ language: Language }> = ({ language }) => {
  const isOnline = useOnlineStatus();
  const t = getCopy(language);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="mx-auto mt-2.5 flex max-w-6xl items-center gap-2 rounded-xl border border-[#B5463E]/35 bg-[#B5463E]/10 px-3.5 py-2 text-xs font-semibold text-[#8E2F29] sm:px-6 dark:text-[#F6ACA7]"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
      <span>{t.offlineBanner}</span>
    </div>
  );
};
