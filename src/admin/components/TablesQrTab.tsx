import React, { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  Plus,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { adminApi, AdminApiError } from '@/src/admin/adminApi';
import type { TableRecord } from '@/src/types/menu';

interface TablesQrTabProps {
  tables: TableRecord[];
  onTablesChanged: () => void;
  onOpenTestTable: (url: string) => void;
}

export function TablesQrTab({
  tables,
  onTablesChanged,
  onOpenTestTable,
}: TablesQrTabProps) {
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [rotatingTarget, setRotatingTarget] = useState<TableRecord | null>(null);
  const [newTableId, setNewTableId] = useState('');
  const [newTableLabel, setNewTableLabel] = useState('');
  const [newTableArea, setNewTableArea] = useState('Indoor');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  const buildTableUrl = (table: TableRecord) =>
    `${origin}/?tableId=${encodeURIComponent(table.id)}&token=${encodeURIComponent(table.token)}`;

  useEffect(() => {
    let active = true;
    (async () => {
      const entries: Record<string, string> = {};
      for (const table of tables) {
        const url = `${origin}/?tableId=${encodeURIComponent(table.id)}&token=${encodeURIComponent(
          table.token
        )}`;
        try {
          entries[table.id] = await QRCode.toDataURL(url, {
            width: 320,
            margin: 2,
            color: { dark: '#17463D', light: '#FFFFFF' },
          });
        } catch {
          // ignore
        }
      }
      if (active) setQrMap(entries);
    })();
    return () => {
      active = false;
    };
  }, [tables, origin]);

  const handleCopyLink = async (table: TableRecord) => {
    const url = buildTableUrl(table);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(table.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setFeedback({ type: 'err', text: `Salin manual link ini: ${url}` });
    }
  };

  const handleDownloadPng = (table: TableRecord) => {
    const dataUrl = qrMap[table.id];
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `qr-meja-${table.id}-nolimit.png`;
    a.click();
  };

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await adminApi.upsertTable({
        id: newTableId.trim(),
        label: newTableLabel.trim() || `Meja ${newTableId.trim()}`,
        area: newTableArea.trim() || null,
        active: true,
      });
      setNewTableId('');
      setNewTableLabel('');
      setFeedback({ type: 'ok', text: 'Meja baru berhasil ditambahkan dengan token QR aman.' });
      onTablesChanged();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal menambah meja.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (table: TableRecord) => {
    try {
      await adminApi.upsertTable({
        id: table.id,
        label: table.label,
        area: table.area,
        active: !table.active,
      });
      onTablesChanged();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal mengubah status meja.',
      });
    }
  };

  const handleRotateConfirm = async () => {
    if (!rotatingTarget) return;
    setBusy(true);
    try {
      await adminApi.rotateTableToken(rotatingTarget.id);
      setFeedback({
        type: 'ok',
        text: `Token QR untuk ${rotatingTarget.label} berhasil diganti. Cetak ulang stiker QR meja tersebut.`,
      });
      setRotatingTarget(null);
      onTablesChanged();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal merotasi token meja.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleGeneratePdf = () => {
    const activeTables = tables.filter((t) => t.active);
    if (activeTables.length === 0) return;

    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const cols = 3;
    const rows = 3;
    const cellW = 60;
    const cellH = 82;
    const startX = 15;
    const startY = 16;

    activeTables.forEach((table, index) => {
      if (index > 0 && index % (cols * rows) === 0) {
        doc.addPage();
      }
      const pos = index % (cols * rows);
      const col = pos % cols;
      const row = Math.floor(pos / cols);
      const x = startX + col * (cellW + 4);
      const y = startY + row * (cellH + 6);

      doc.setDrawColor(23, 70, 61);
      doc.setLineWidth(0.5);
      doc.roundedRect(x, y, cellW, cellH, 4, 4);

      doc.setFillColor(23, 70, 61);
      doc.rect(x, y, cellW, 11, 'F');
      doc.setTextColor(251, 235, 217);
      doc.setFontSize(10);
      doc.text('NO LIMIT COFFEE', x + cellW / 2, y + 7, { align: 'center' });

      const dataUrl = qrMap[table.id];
      if (dataUrl) {
        doc.addImage(dataUrl, 'PNG', x + 7, y + 14, 46, 46);
      }

      doc.setTextColor(16, 43, 37);
      doc.setFontSize(13);
      doc.text(table.label.toUpperCase(), x + cellW / 2, y + 67, { align: 'center' });
      doc.setFontSize(8);
      doc.text('Scan untuk pesan & bayar · Talasalapang', x + cellW / 2, y + 74, {
        align: 'center',
      });
    });

    doc.save('no-limit-coffee-qr-meja.pdf');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="glass-panel rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 shadow-sm">
          <h2 className="font-poster text-2xl text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
            MANAJEMEN MEJA & QR CODE
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Setiap meja memiliki token unik. Stiker QR di meja tidak dapat ditebak nomornya.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="glass-panel min-h-[42px] px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            Cetak Halaman
          </button>
          <button
            type="button"
            onClick={handleGeneratePdf}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--nl-green)] text-[var(--nl-cream)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <FileDown className="w-4 h-4" />
            Unduh PDF Kartu QR
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`rounded-xl px-4 py-3 text-xs font-semibold border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Add Table Form */}
      <form
        onSubmit={handleCreateTable}
        className="glass-panel rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 flex flex-wrap gap-3 items-end"
      >
        <div className="w-28">
          <label className="block text-[11px] font-semibold mb-1">Kode Meja</label>
          <input
            type="text"
            required
            value={newTableId}
            onChange={(e) => setNewTableId(e.target.value)}
            placeholder="16 / VIP1"
            className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
          />
        </div>
        <div className="flex-1 min-w-[160px]">
          <label className="block text-[11px] font-semibold mb-1">Label Tampil</label>
          <input
            type="text"
            value={newTableLabel}
            onChange={(e) => setNewTableLabel(e.target.value)}
            placeholder="Meja 16 / VIP Courtyard"
            className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
          />
        </div>
        <div className="w-36">
          <label className="block text-[11px] font-semibold mb-1">Area</label>
          <select
            value={newTableArea}
            onChange={(e) => setNewTableArea(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
          >
            <option value="Indoor">Indoor</option>
            <option value="Courtyard">Courtyard</option>
            <option value="Outdoor">Outdoor</option>
            <option value="VIP">VIP</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="min-h-[42px] px-4 rounded-xl bg-[var(--nl-green)] text-[var(--nl-cream)] text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          Tambah Meja
        </button>
      </form>

      {/* Tables QR Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tables.map((table) => {
          const testPath = `/?tableId=${encodeURIComponent(table.id)}&token=${encodeURIComponent(
            table.token
          )}`;
          return (
            <div
              key={table.id}
              className={`glass-panel rounded-2xl bg-[var(--bg-surface)] border p-4 space-y-3 ${
                table.active
                  ? 'border-[var(--border-hairline)]'
                  : 'border-dashed border-red-300 opacity-65'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-poster text-xl text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
                    {table.label}
                  </h3>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    ID: {table.id} · Area: {table.area || 'Umum'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleActive(table)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                    table.active
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {table.active ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>

              {qrMap[table.id] && (
                <div className="flex justify-center bg-white rounded-xl p-3 border border-[var(--border-hairline)]">
                  <img
                    src={qrMap[table.id]}
                    alt={`QR ${table.label}`}
                    className="w-36 h-36 object-contain"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleCopyLink(table)}
                  className="min-h-[38px] px-2.5 rounded-xl border border-[var(--border-strong)] text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                >
                  {copiedId === table.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Salin Link
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenTestTable(testPath)}
                  className="min-h-[38px] px-2.5 rounded-xl bg-[var(--nl-yellow)] text-[var(--nl-green-deep)] text-[11px] font-bold inline-flex items-center justify-center gap-1"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Buka Tes Meja
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPng(table)}
                  className="min-h-[38px] px-2.5 rounded-xl border border-[var(--border-strong)] text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  Unduh PNG
                </button>
                <button
                  type="button"
                  onClick={() => setRotatingTarget(table)}
                  className="min-h-[38px] px-2.5 rounded-xl border border-amber-300 text-amber-800 dark:text-amber-300 text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Rotasi Token
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Printable Sheet for window.print() */}
      <div className="print-qr-sheet hidden print:grid grid-cols-3 gap-4 p-4">
        {tables
          .filter((t) => t.active)
          .map((t) => (
            <div key={t.id} className="border-2 border-black rounded-lg p-3 text-center">
              <div className="font-bold text-sm mb-1">NO LIMIT COFFEE</div>
              {qrMap[t.id] && <img src={qrMap[t.id]} alt={t.label} className="w-36 h-36 mx-auto" />}
              <div className="font-bold text-base mt-1">{t.label}</div>
              <div className="text-[10px]">Scan untuk pesan · Talasalapang</div>
            </div>
          ))}
      </div>

      {/* Rotate Token Confirm Modal */}
      {rotatingTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="glass-panel w-full max-w-sm rounded-2xl bg-[var(--bg-surface-elevated)] p-5 shadow-xl border border-[var(--border-hairline)] space-y-4">
            <h3 className="font-poster text-xl text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
              ROTASI TOKEN {rotatingTarget.label.toUpperCase()}?
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Stiker QR lama untuk <strong>{rotatingTarget.label}</strong> tidak akan bisa dipakai
              lagi setelah token diganti. Pastikan Anda mencetak stiker QR baru.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRotatingTarget(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--border-strong)] text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleRotateConfirm}
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--nl-green)] text-[var(--nl-cream)] text-xs font-semibold"
              >
                Ya, Ganti Token
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
