import React, { useState } from 'react';
import {
  FileText,
  ImagePlus,
  Save,
  Shield,
  Store,
  UserPlus,
  Users,
} from 'lucide-react';
import { adminApi, AdminApiError } from '@/src/admin/adminApi';
import type {
  AuditLogRecord,
  CategoryMeta,
  OutletInfo,
  StaffRole,
  StaffUser,
} from '@/src/types/menu';

interface SettingsUsersTabProps {
  outlet: OutletInfo;
  categories: CategoryMeta[];
  users: StaffUser[];
  auditLogs: AuditLogRecord[];
  currentUserId: string;
  onOutletUpdated: (outlet: OutletInfo) => void;
  onUsersUpdated: () => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

export function SettingsUsersTab({
  outlet,
  categories,
  users,
  auditLogs,
  currentUserId,
  onOutletUpdated,
  onUsersUpdated,
}: SettingsUsersTabProps) {
  const [subTab, setSubTab] = useState<'OUTLET' | 'USERS' | 'AUDIT'>('OUTLET');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Outlet Settings Form
  const [address, setAddress] = useState(outlet.address ?? '');
  const [instagram, setInstagram] = useState(outlet.instagram ?? '');
  const [whatsapp, setWhatsapp] = useState(outlet.whatsapp ?? '');
  const [openHour, setOpenHour] = useState(outlet.openHour !== null ? String(outlet.openHour) : '');
  const [closeHour, setCloseHour] = useState(
    outlet.closeHour !== null ? String(outlet.closeHour) : ''
  );
  const [hoursLabel, setHoursLabel] = useState(outlet.hoursLabel ?? '');
  const [isAcceptingOrders, setIsAcceptingOrders] = useState(outlet.isAcceptingOrders);
  const [taxPercent, setTaxPercent] = useState(String(Math.round((outlet.taxRate || 0) * 100)));
  const [servicePercent, setServicePercent] = useState(
    String(Math.round((outlet.serviceRate || 0) * 100))
  );
  const [qrisImage, setQrisImage] = useState<string | null>(outlet.qrisImage);
  const [heroImage, setHeroImage] = useState<string | null>(outlet.heroImage);
  const [taglineId, setTaglineId] = useState(outlet.taglineId);
  const [taglineEn, setTaglineEn] = useState(outlet.taglineEn);
  const [promoEnabled, setPromoEnabled] = useState(outlet.promo.enabled);
  const [promoTextId, setPromoTextId] = useState(outlet.promo.textId);
  const [promoTextEn, setPromoTextEn] = useState(outlet.promo.textEn);
  const [promoTarget, setPromoTarget] = useState(outlet.promo.targetCategory ?? '');

  // New Staff User Form
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('BARISTA');
  const [newPassword, setNewPassword] = useState('');

  const handleUploadAsset = async (
    e: React.ChangeEvent<HTMLInputElement>,
    purpose: 'qris' | 'hero'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await adminApi.uploadImage(dataUrl, purpose);
      if (purpose === 'qris') setQrisImage(res.url);
      else setHeroImage(res.url);
      setFeedback({ type: 'ok', text: `Gambar ${purpose.toUpperCase()} berhasil diunggah.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal upload gambar.',
      });
    }
  };

  const handleSaveOutlet = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const parsedOpen = openHour.trim() === '' ? null : Number(openHour);
      const parsedClose = closeHour.trim() === '' ? null : Number(closeHour);
      const taxRate = Math.min(0.3, Math.max(0, (Number(taxPercent) || 0) / 100));
      const serviceRate = Math.min(0.3, Math.max(0, (Number(servicePercent) || 0) / 100));

      const res = await adminApi.updateSettings({
        address: address.trim() || null,
        instagram: instagram.trim() || null,
        whatsapp: whatsapp.trim() || null,
        openHour: parsedOpen !== null && !Number.isNaN(parsedOpen) ? parsedOpen : null,
        closeHour: parsedClose !== null && !Number.isNaN(parsedClose) ? parsedClose : null,
        hoursLabel: hoursLabel.trim() || null,
        isAcceptingOrders,
        taxRate,
        serviceRate,
        qrisImage,
        heroImage,
        taglineId: taglineId.trim() || 'Coffee Without Limits',
        taglineEn: taglineEn.trim() || 'Coffee Without Limits',
        promo: {
          enabled: promoEnabled,
          textId: promoTextId.trim(),
          textEn: promoTextEn.trim(),
          targetCategory: promoTarget || null,
        },
      });
      onOutletUpdated(res.outlet);
      setFeedback({ type: 'ok', text: 'Pengaturan outlet berhasil disimpan.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal menyimpan pengaturan.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      await adminApi.createUser({
        username: newUsername.trim(),
        displayName: newDisplayName.trim(),
        role: newRole,
        password: newPassword,
      });
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      setFeedback({
        type: 'ok',
        text: 'Akun staf baru dibuat (wajib ganti password saat login pertama).',
      });
      onUsersUpdated();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal membuat akun staf.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleUserActive = async (u: StaffUser) => {
    try {
      await adminApi.updateUser(u.id, { active: !u.active, role: u.role });
      onUsersUpdated();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal mengubah status akun.',
      });
    }
  };

  const handleChangeUserRole = async (u: StaffUser, role: StaffRole) => {
    try {
      await adminApi.updateUser(u.id, { active: u.active, role });
      onUsersUpdated();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal mengubah peran akun.',
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'OUTLET' as const, label: 'Pengaturan Outlet & Promo', icon: Store },
          { id: 'USERS' as const, label: `Akun Staf (${users.length})`, icon: Users },
          { id: 'AUDIT' as const, label: `Audit Log (${auditLogs.length})`, icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`glass-panel min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 border ${
                subTab === tab.id
                  ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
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

      {subTab === 'OUTLET' && (
        <form
          onSubmit={handleSaveOutlet}
          className="glass-panel rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 space-y-5"
        >
          {/* Accepting Orders Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--bg-surface-muted)] p-4">
            <div>
              <p className="text-sm font-bold text-[var(--text-primary)]">
                Status Penerimaan Pesanan QR
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Matikan jika bar penuh / outlet tutup sementara (pelanggan tetap bisa melihat menu).
              </p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold">
              <input
                type="checkbox"
                checked={isAcceptingOrders}
                onChange={(e) => setIsAcceptingOrders(e.target.checked)}
                className="w-5 h-5 accent-[var(--nl-green)]"
              />
              {isAcceptingOrders ? 'BUKA (Menerima Order)' : 'TUTUP SEMENTARA'}
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Alamat Lengkap Cabang</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Jl. Talasalapang No. ..."
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Instagram Outlet</label>
              <input
                type="text"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
                placeholder="@nolimit..."
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">WhatsApp Outlet</label>
              <input
                type="text"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="0812..."
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Jam Buka (WITA 0-23)</label>
              <input
                type="number"
                min={0}
                max={23}
                value={openHour}
                onChange={(e) => setOpenHour(e.target.value)}
                placeholder="Kosongkan jika manual"
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Jam Tutup (WITA 0-23)</label>
              <input
                type="number"
                min={0}
                max={23}
                value={closeHour}
                onChange={(e) => setCloseHour(e.target.value)}
                placeholder="Kosongkan jika manual"
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Label Jam Operasional</label>
              <input
                type="text"
                value={hoursLabel}
                onChange={(e) => setHoursLabel(e.target.value)}
                placeholder="Contoh: 09:00 – 23:00 WITA"
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Pajak PB1 (%)</label>
              <input
                type="number"
                min={0}
                max={30}
                step="0.5"
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Service Charge (%)</label>
              <input
                type="number"
                min={0}
                max={30}
                step="0.5"
                value={servicePercent}
                onChange={(e) => setServicePercent(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tagline (ID)</label>
              <input
                type="text"
                value={taglineId}
                onChange={(e) => setTaglineId(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
              />
            </div>
          </div>

          {/* QRIS & Hero Image Upload */}
          <div className="grid gap-4 sm:grid-cols-2 border-t border-[var(--border-hairline)] pt-4">
            <div className="space-y-2">
              <p className="text-xs font-bold">Gambar QRIS Toko (Untuk Pembayaran QRIS)</p>
              <div className="flex items-center gap-3">
                {qrisImage ? (
                  <img
                    src={qrisImage}
                    alt="QRIS Outlet"
                    className="w-20 h-20 rounded-xl object-contain bg-white border border-[var(--border-hairline)]"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-[var(--bg-surface-muted)] flex items-center justify-center text-[10px] text-center p-2 text-[var(--text-muted)]">
                    Belum ada QRIS
                  </div>
                )}
                <div className="space-y-1">
                  <label className="min-h-[38px] px-3 rounded-xl border border-[var(--border-strong)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    <ImagePlus className="w-4 h-4" />
                    Upload QRIS
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => handleUploadAsset(e, 'qris')}
                      className="sr-only"
                    />
                  </label>
                  {qrisImage && (
                    <button
                      type="button"
                      onClick={() => setQrisImage(null)}
                      className="block text-[11px] text-red-600 font-semibold"
                    >
                      Hapus QRIS
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold">Foto Hero Outlet (Bebas Watermark)</p>
              <div className="flex items-center gap-3">
                {heroImage ? (
                  <img
                    src={heroImage}
                    alt="Hero Outlet"
                    className="w-28 h-20 rounded-xl object-cover border border-[var(--border-hairline)]"
                  />
                ) : (
                  <div className="w-28 h-20 rounded-xl bg-[var(--bg-surface-muted)] flex items-center justify-center text-[10px] text-center p-2 text-[var(--text-muted)]">
                    Default foto outlet
                  </div>
                )}
                <div className="space-y-1">
                  <label className="min-h-[38px] px-3 rounded-xl border border-[var(--border-strong)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    <ImagePlus className="w-4 h-4" />
                    Ganti Foto Hero
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => handleUploadAsset(e, 'hero')}
                      className="sr-only"
                    />
                  </label>
                  {heroImage && (
                    <button
                      type="button"
                      onClick={() => setHeroImage(null)}
                      className="block text-[11px] text-red-600 font-semibold"
                    >
                      Reset ke default
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Promo Banner Settings */}
          <div className="border-t border-[var(--border-hairline)] pt-4 space-y-3">
            <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={promoEnabled}
                onChange={(e) => setPromoEnabled(e.target.checked)}
                className="w-4 h-4 accent-[var(--nl-green)]"
              />
              Tampilkan Strip Promo di Atas Menu Pelanggan
            </label>

            {promoEnabled && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Teks Promo (ID)</label>
                  <input
                    type="text"
                    value={promoTextId}
                    onChange={(e) => setPromoTextId(e.target.value)}
                    placeholder="Contoh: Signature Series Baru!"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Promo Text (EN)</label>
                  <input
                    type="text"
                    value={promoTextEn}
                    onChange={(e) => setPromoTextEn(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1">Arahkan ke Kategori</label>
                  <select
                    value={promoTarget}
                    onChange={(e) => setPromoTarget(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
                  >
                    <option value="">Tidak ada target khusus</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] px-6 rounded-xl bg-[var(--nl-green)] hover:bg-[var(--nl-green-deep)] text-[var(--nl-cream)] text-sm font-semibold inline-flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan Outlet'}
          </button>
        </form>
      )}

      {subTab === 'USERS' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <form
            onSubmit={handleCreateUser}
            className="glass-panel lg:col-span-5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 space-y-3 h-fit"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[var(--nl-green)]" />
              <h3 className="font-poster text-xl text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
                TAMBAH AKUN STAF
              </h3>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Username</label>
              <input
                type="text"
                required
                minLength={3}
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="kasir_pagi / barista_andi"
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Nama Tampilan</label>
              <input
                type="text"
                required
                minLength={2}
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder="Andi (Barista)"
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Peran (RBAC)</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as StaffRole)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
              >
                <option value="BARISTA">BARISTA (Antrean Dapur & Panggilan)</option>
                <option value="CASHIER">CASHIER (Bayar, POS Manual, Laporan)</option>
                <option value="OWNER">OWNER (Akses Penuh)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Password Awal (min. 8 char)</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] rounded-xl bg-[var(--nl-green)] text-[var(--nl-cream)] text-xs font-semibold"
            >
              Buat Akun Staf
            </button>
          </form>

          <div className="glass-panel lg:col-span-7 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-[var(--nl-green)]" />
              <h3 className="font-poster text-xl text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
                DAFTAR STAF TERDAFTAR
              </h3>
            </div>
            <div className="space-y-2.5">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="rounded-xl border border-[var(--border-hairline)] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-[var(--text-primary)]">
                      {u.displayName}{' '}
                      <span className="font-normal text-[var(--text-muted)]">@{u.username}</span>
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {u.forcePasswordChange ? 'Belum ganti password awal · ' : ''}
                      Dibuat {new Date(u.createdAt).toLocaleDateString('id-ID')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Ubah peran ${u.username}`}
                      value={u.role}
                      disabled={u.id === currentUserId}
                      onChange={(e) => handleChangeUserRole(u, e.target.value as StaffRole)}
                      className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs font-semibold disabled:opacity-60"
                    >
                      <option value="BARISTA">BARISTA</option>
                      <option value="CASHIER">CASHIER</option>
                      <option value="OWNER">OWNER</option>
                    </select>
                    <button
                      type="button"
                      disabled={u.id === currentUserId}
                      onClick={() => handleToggleUserActive(u)}
                      className={`min-h-[36px] px-3 rounded-lg text-[11px] font-bold disabled:opacity-50 ${
                        u.active
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {u.active ? 'Aktif' : 'Nonaktif'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'AUDIT' && (
        <div className="glass-panel rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]">
              <tr>
                <th className="py-3 px-3 font-bold">Waktu (WITA)</th>
                <th className="py-3 px-3 font-bold">Staf</th>
                <th className="py-3 px-3 font-bold">Aksi</th>
                <th className="py-3 px-3 font-bold">Target</th>
                <th className="py-3 px-3 font-bold">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-3 whitespace-nowrap text-[var(--text-muted)] tabular-nums">
                    {new Date(log.createdAt).toLocaleString('id-ID', {
                      timeZone: 'Asia/Makassar',
                    })}
                  </td>
                  <td className="py-2.5 px-3 font-semibold">{log.username}</td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded bg-[var(--bg-surface-muted)] font-mono text-[10px]">
                      {log.action}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-[var(--text-secondary)]">
                    {log.targetType}:{log.targetId}
                  </td>
                  <td className="py-2.5 px-3 text-[var(--text-muted)]">{log.details || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
