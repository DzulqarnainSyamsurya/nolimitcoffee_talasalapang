import type { OutletInfo } from '@/src/types/menu';

export function formatRupiah(amount: number): string {
  const rounded = Math.round(amount);
  const formatted = new Intl.NumberFormat('id-ID').format(rounded);
  return `Rp ${formatted}`;
}

export function getTableParamsFromUrl(): {
  tableId: string | null;
  tableToken: string | null;
} {
  if (typeof window === 'undefined') {
    return { tableId: null, tableToken: null };
  }
  const params = new URLSearchParams(window.location.search);
  const rawTable = params.get('tableId') || params.get('table') || params.get('meja');
  const rawToken = params.get('token') || params.get('t');

  if (!rawTable || !rawToken) {
    return { tableId: null, tableToken: null };
  }

  const cleanedTable = rawTable.trim().slice(0, 20);
  const normalizedTable =
    /^\d+$/.test(cleanedTable) && cleanedTable.length === 1
      ? `0${cleanedTable}`
      : cleanedTable;

  return {
    tableId: normalizedTable || null,
    tableToken: rawToken.trim().slice(0, 80) || null,
  };
}

export function isOutletOpen(outlet: OutletInfo): boolean {
  if (!outlet.isAcceptingOrders) return false;
  if (outlet.openHour === null || outlet.closeHour === null) return true;
  // Makassar uses WITA (UTC+8)
  const now = new Date();
  const witaHour = (now.getUTCHours() + 8) % 24;
  if (outlet.openHour < outlet.closeHour) {
    return witaHour >= outlet.openHour && witaHour < outlet.closeHour;
  }
  return witaHour >= outlet.openHour || witaHour < outlet.closeHour;
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
