import React, { useState } from 'react';
import { BellRing, Check, Clock, Instagram, MapPin, QrCode, ShieldCheck } from 'lucide-react';
import type { Language, OutletInfo } from '@/src/types/menu';
import { PWAInstallButton } from '@/src/components/ui/PWAInstallButton';
import { getCopy } from '@/src/lib/i18n';

interface FooterProps {
  outlet: OutletInfo;
  tableLabel: string | null;
  tableVerified: boolean;
  language: Language;
  onCallWaiter: () => Promise<void>;
  onOpenCafeInfo: () => void;
  onOpenAdmin: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  outlet,
  tableLabel,
  tableVerified,
  language,
  onCallWaiter,
  onOpenCafeInfo,
  onOpenAdmin,
}) => {
  const t = getCopy(language);
  const [calling, setCalling] = useState(false);
  const [called, setCalled] = useState(false);

  const handleWaiterClick = async () => {
    if (calling || !tableVerified) return;
    setCalling(true);
    try {
      await onCallWaiter();
      setCalled(true);
      setTimeout(() => setCalled(false), 5000);
    } finally {
      setCalling(false);
    }
  };

  return (
    <footer className="mt-8 border-t border-black/10 bg-white/85 py-6 backdrop-blur-md dark:border-white/10 dark:bg-slate-900/85">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <p className="font-poster text-2xl leading-none tracking-wider text-slate-900 dark:text-[#FBEBD9]">
              {outlet.brand} · {outlet.branch}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
              <p className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#17463D] dark:text-[#FDB913]" strokeWidth={2} />
                <span>
                  {outlet.address
                    ? outlet.address
                    : `${outlet.branch}, ${outlet.city}`}
                </span>
              </p>
              {outlet.hoursLabel && (
                <p className="flex items-center gap-1.5 tabular-nums">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[#17463D] dark:text-[#FDB913]" strokeWidth={2} />
                  <span>{outlet.hoursLabel}</span>
                </p>
              )}
              {outlet.instagram && (
                <p className="flex items-center gap-1.5">
                  <Instagram className="h-3.5 w-3.5 shrink-0 text-[#17463D] dark:text-[#FDB913]" strokeWidth={2} />
                  <a
                    href={`https://instagram.com/${outlet.instagram.replace('@', '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-slate-950 hover:underline dark:hover:text-white"
                  >
                    {outlet.instagram}
                  </a>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:justify-end">
            <button
              type="button"
              onClick={onOpenCafeInfo}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-900/15 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-900 backdrop-blur-sm transition-colors hover:bg-white dark:border-white/15 dark:bg-slate-800/80 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <QrCode className="h-3.5 w-3.5 text-[#9A6E04] dark:text-[#FDB913]" strokeWidth={2} />
              <span>{language === 'en' ? 'Cafe Info & QR' : 'Info Kafe & QR'}</span>
            </button>

            {tableVerified && tableLabel && (
              <button
                type="button"
                onClick={handleWaiterClick}
                disabled={calling}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-900/15 bg-white/80 px-3.5 py-2 text-xs font-semibold text-slate-900 backdrop-blur-sm transition-colors hover:bg-white disabled:opacity-60 dark:border-white/15 dark:bg-slate-800/80 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                {called ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#17463D] dark:text-[#FDB913]" strokeWidth={2.2} />
                    <span>{t.waiterCalled}</span>
                  </>
                ) : (
                  <>
                    <BellRing className="h-3.5 w-3.5 text-[#9A6E04] dark:text-[#FDB913]" strokeWidth={2} />
                    <span>
                      {t.callWaiter} ({tableLabel})
                    </span>
                  </>
                )}
              </button>
            )}

            <PWAInstallButton language={language} />

            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                onOpenAdmin();
              }}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-900/15 bg-slate-900/5 px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-900/30 hover:bg-slate-900/10 hover:text-slate-950 dark:border-white/15 dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/15"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#17463D] dark:text-[#FDB913]" />
              <span>Panel Staf</span>
            </a>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-3 text-[11px] font-medium text-slate-700 dark:border-white/10 dark:text-slate-300">
          <span>
            © {new Date().getFullYear()} {outlet.brand} {outlet.branch}, {outlet.city}.
          </span>
        </div>
      </div>
    </footer>
  );
};
