import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { adminApi, AdminApiError } from '@/src/admin/adminApi';
import { CAFE_PHOTOS, CafeBackdrop } from '@/src/components/ui/CafeBackdrop';
import type { StaffUser } from '@/src/types/menu';

interface BootstrapOwnerFormProps {
  onSuccess: (user: StaffUser) => void;
  onBackToMenu: () => void;
}

export function BootstrapOwnerView({ onSuccess, onBackToMenu }: BootstrapOwnerFormProps) {
  const [username, setUsername] = useState('owner');
  const [displayName, setDisplayName] = useState('Owner Talasalapang');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password minimal 8 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi password tidak cocok.');
      return;
    }
    setLoading(true);
    try {
      const res = await adminApi.bootstrapOwner({
        username: username.trim(),
        displayName: displayName.trim(),
        password,
      });
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Gagal membuat akun Owner awal.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-dvh bg-transparent text-[var(--text-primary)] flex flex-col items-center justify-center px-4 py-8">
      <CafeBackdrop imageUrl={CAFE_PHOTOS.facadeSunset} variant="admin" />
      <div className="relative z-10 glass-panel w-full max-w-md rounded-2xl bg-[var(--bg-surface)] text-[var(--text-primary)] p-6 shadow-2xl border border-[var(--border-hairline)]">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="No Limit Coffee" className="w-10 h-10 rounded-xl" />
            <div>
              <p className="font-poster text-xl tracking-wide text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
                SETUP OWNER AWAL
              </p>
              <p className="text-xs text-[var(--text-muted)]">No Limit Coffee – Talasalapang</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackToMenu}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--nl-green)] dark:hover:text-[var(--nl-yellow)] px-2.5 py-2 rounded-lg"
          >
            <ArrowLeft className="w-4 h-4" />
            Menu
          </button>
        </div>

        <div className="mb-5 rounded-xl bg-[var(--nl-cream)] dark:bg-[var(--bg-surface-muted)] border border-[var(--nl-yellow)]/40 p-3.5 text-xs text-[var(--text-secondary)] leading-relaxed">
          Belum ada akun staf terdaftar. Buat akun <strong>Owner</strong> pertama untuk mengelola
          pesanan, menu, QR meja, dan staf kasir/barista.
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Username Owner
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={3}
              pattern="[a-zA-Z0-9_.\-]+"
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nl-green)]"
              placeholder="owner"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Nama Tampilan
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
              minLength={2}
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nl-green)]"
              placeholder="Owner Talasalapang"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Password (minimal 8 karakter)
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nl-green)]"
              placeholder="••••••••"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Konfirmasi Password
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={8}
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nl-green)]"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-[var(--nl-green)] hover:bg-[var(--nl-green-deep)] text-[var(--nl-cream)] font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <UserPlus className="w-4 h-4" />
            {loading ? 'Menyimpan...' : 'Buat Akun Owner & Masuk'}
          </button>
        </form>
      </div>
    </div>
  );
}

interface LoginViewProps {
  onSuccess: (user: StaffUser) => void;
  onBackToMenu: () => void;
}

export function AdminLoginView({ onSuccess, onBackToMenu }: LoginViewProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await adminApi.login({ username: username.trim(), password });
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Gagal masuk ke panel admin.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-dvh bg-transparent text-[var(--text-primary)] flex flex-col items-center justify-center px-4 py-8">
      <CafeBackdrop imageUrl={CAFE_PHOTOS.facadeSunset} variant="admin" />
      <div className="relative z-10 glass-panel w-full max-w-md rounded-2xl bg-[var(--bg-surface)] text-[var(--text-primary)] p-6 shadow-2xl border border-[var(--border-hairline)]">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="No Limit Coffee" className="w-10 h-10 rounded-xl" />
            <div>
              <p className="font-poster text-2xl leading-none tracking-wide text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
                STAFF & POS PANEL
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                No Limit Coffee – Talasalapang
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackToMenu}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--nl-green)] dark:hover:text-[var(--nl-yellow)] px-2.5 py-2 rounded-lg"
          >
            <ArrowLeft className="w-4 h-4" />
            Menu
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Username Staf
            </label>
            <input
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nl-green)]"
              placeholder="owner / kasir / barista"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Password
            </label>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--nl-green)]"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl bg-[var(--nl-green)] hover:bg-[var(--nl-green-deep)] text-[var(--nl-cream)] font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Lock className="w-4 h-4" />
            {loading ? 'Memeriksa...' : 'Masuk ke Panel'}
          </button>
        </form>

        <p className="mt-5 text-[11px] text-center text-[var(--text-muted)]">
          Akses terbatas untuk Barista, Kasir, dan Owner outlet Talasalapang.
        </p>
      </div>
    </div>
  );
}

interface ForcePasswordChangeViewProps {
  user: StaffUser;
  onChanged: () => void;
  onLogout: () => void;
}

export function ForcePasswordChangeView({
  user,
  onChanged,
  onLogout,
}: ForcePasswordChangeViewProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError('Password baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Konfirmasi password baru tidak cocok.');
      return;
    }
    setLoading(true);
    try {
      await adminApi.changePassword({ currentPassword, newPassword });
      onChanged();
    } catch (err) {
      setError(err instanceof AdminApiError ? err.message : 'Gagal memperbarui password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-dvh bg-transparent text-[var(--text-primary)] flex flex-col items-center justify-center px-4 py-8">
      <CafeBackdrop imageUrl={CAFE_PHOTOS.facadeSunset} variant="admin" />
      <div className="relative z-10 glass-panel w-full max-w-md rounded-2xl bg-[var(--bg-surface)] text-[var(--text-primary)] p-6 shadow-2xl border border-[var(--border-hairline)]">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-[var(--nl-yellow)]/25 text-[var(--nl-yellow-deep)] dark:text-[var(--nl-yellow)] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-poster text-2xl leading-none text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
              GANTI PASSWORD WAJIB
            </h1>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Akun: <strong>{user.displayName}</strong> ({user.role})
            </p>
          </div>
        </div>

        <p className="text-xs text-[var(--text-secondary)] mb-5 leading-relaxed">
          Demi keamanan outlet, akun baru atau akun bootstrap harus mengganti password sementara
          sebelum membuka dashboard operasional.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Password Saat Ini
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] px-3.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Password Baru (min. 8 karakter)
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={8}
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] px-3.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Ulangi Password Baru
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={8}
              className="w-full min-h-[44px] rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] px-3.5 text-sm"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-200"
            >
              {error}
            </div>
          )}

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--border-strong)] text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
            >
              Keluar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 min-h-[44px] rounded-xl bg-[var(--nl-green)] hover:bg-[var(--nl-green-deep)] text-[var(--nl-cream)] font-semibold text-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4" />
              {loading ? 'Menyimpan...' : 'Simpan Password Baru'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
