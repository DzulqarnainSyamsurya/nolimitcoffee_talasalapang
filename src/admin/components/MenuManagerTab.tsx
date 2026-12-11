import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Download,
  Edit3,
  ImagePlus,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { adminApi, AdminApiError } from '@/src/admin/adminApi';
import { formatRupiah } from '@/src/lib/format';
import type {
  CategoryMeta,
  MenuBadge,
  MenuCatalogResponse,
  MenuItem,
  MenuOptionGroup,
  TemperatureTag,
} from '@/src/types/menu';

interface MenuManagerTabProps {
  catalog: MenuCatalogResponse;
  onCatalogChanged: () => void;
}

const BADGE_OPTIONS: MenuBadge[] = ['Best Seller', 'Baru', 'Recommended'];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

export function MenuManagerTab({ catalog, onCatalogChanged }: MenuManagerTabProps) {
  const [subTab, setSubTab] = useState<'ITEMS' | 'CATEGORIES'>('ITEMS');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Add/Edit Modal state
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState(catalog.categories[0] || 'Signature');
  const [formPrice, setFormPrice] = useState('25000');
  const [formDesc, setFormDesc] = useState('');
  const [formImage, setFormImage] = useState<string | null>(null);
  const [formAvailable, setFormAvailable] = useState(true);
  const [formBadges, setFormBadges] = useState<MenuBadge[]>([]);
  const [formTemps, setFormTemps] = useState<TemperatureTag[]>([]);
  const [formOptions, setFormOptions] = useState<MenuOptionGroup[]>([]);
  const [uploadingImg, setUploadingImg] = useState(false);

  // Delete confirmation modal
  const [deletingItem, setDeletingItem] = useState<MenuItem | null>(null);

  // Category editor
  const [orderedCats, setOrderedCats] = useState<CategoryMeta[]>(catalog.categoryMetas);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.items.filter((it) => {
      if (categoryFilter !== 'ALL' && it.category !== categoryFilter) return false;
      if (q && !it.name.toLowerCase().includes(q) && !it.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [catalog.items, search, categoryFilter]);

  const openCreateModal = () => {
    setIsCreating(true);
    setEditingItem(null);
    setFormName('');
    setFormCategory(catalog.categories[0] || 'Signature');
    setFormPrice('20000');
    setFormDesc('');
    setFormImage(null);
    setFormAvailable(true);
    setFormBadges([]);
    setFormTemps([]);
    setFormOptions([]);
  };

  const openEditModal = (item: MenuItem) => {
    setIsCreating(false);
    setEditingItem(item);
    setFormName(item.name);
    setFormCategory(item.category);
    setFormPrice(String(item.price));
    setFormDesc(item.description);
    setFormImage(item.image ?? null);
    setFormAvailable(item.isAvailable);
    setFormBadges(item.badges);
    setFormTemps(item.temperatureTags);
    setFormOptions(item.options);
  };

  const handleToggleAvailability = async (item: MenuItem) => {
    setBusyId(item.id);
    setFeedback(null);
    try {
      await adminApi.toggleAvailability(item.id, !item.isAvailable);
      onCatalogChanged();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal mengubah status stok.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    setFeedback(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const uploaded = await adminApi.uploadImage(dataUrl, 'menu');
      setFormImage(uploaded.url);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal upload gambar menu.',
      });
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Math.max(0, Math.round(Number(formPrice)));
    if (!formName.trim() || Number.isNaN(numericPrice)) {
      setFeedback({ type: 'err', text: 'Nama dan harga wajib diisi dengan benar.' });
      return;
    }

    const cleanOptions = formOptions
      .filter((g) => g.group.trim() && g.choices.some((c) => c.label.trim()))
      .map((g) => ({
        group: g.group.trim(),
        type: g.type,
        required: g.required,
        choices: g.choices
          .filter((c) => c.label.trim())
          .map((c) => ({
            label: c.label.trim(),
            priceDelta: Math.max(0, Math.round(Number(c.priceDelta) || 0)),
          })),
      }));

    const payload = {
      name: formName.trim(),
      description: formDesc.trim(),
      price: numericPrice,
      category: formCategory,
      image: formImage,
      badges: formBadges,
      isAvailable: formAvailable,
      temperatureTags: formTemps,
      pairings: editingItem?.pairings ?? [],
      options: cleanOptions,
    };

    setBusyId('save-item');
    setFeedback(null);
    try {
      if (isCreating) {
        await adminApi.createMenuItem(payload);
        setFeedback({ type: 'ok', text: `Menu "${payload.name}" berhasil ditambahkan.` });
      } else if (editingItem) {
        await adminApi.updateMenuItem(editingItem.id, payload);
        setFeedback({ type: 'ok', text: `Menu "${payload.name}" berhasil diperbarui.` });
      }
      setIsCreating(false);
      setEditingItem(null);
      onCatalogChanged();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal menyimpan menu.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingItem) return;
    setBusyId(deletingItem.id);
    try {
      await adminApi.deleteMenuItem(deletingItem.id);
      setFeedback({ type: 'ok', text: `Menu "${deletingItem.name}" dihapus.` });
      setDeletingItem(null);
      onCatalogChanged();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal menghapus menu.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleExportJson = async () => {
    try {
      const data = await adminApi.exportMenu();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `nolimit-menu-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal mengekspor menu.',
      });
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { items?: MenuItem[] } | MenuItem[];
      const items = Array.isArray(parsed) ? parsed : parsed.items;
      if (!Array.isArray(items) || items.length === 0) {
        setFeedback({ type: 'err', text: 'File JSON tidak berisi daftar item menu.' });
        return;
      }
      const res = await adminApi.importMenu(items);
      setFeedback({ type: 'ok', text: `Berhasil mengimpor ${res.importedCount} item menu.` });
      onCatalogChanged();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Format JSON import tidak valid.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const moveCategory = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= orderedCats.length) return;
    const next = [...orderedCats];
    [next[index], next[target]] = [next[target], next[index]];
    setOrderedCats(next);
    try {
      const res = await adminApi.reorderCategories(next.map((c) => c.id));
      setOrderedCats(res.categoryMetas);
      onCatalogChanged();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal mengubah urutan kategori.',
      });
    }
  };

  const updateCategoryPairing = async (cat: CategoryMeta, pairingId: string) => {
    const current = cat.pairingCategoryIds ?? [];
    const nextPairings = current.includes(pairingId)
      ? current.filter((x) => x !== pairingId)
      : [...current, pairingId];
    try {
      await adminApi.upsertCategory({ ...cat, pairingCategoryIds: nextPairings });
      setOrderedCats((prev) =>
        prev.map((c) => (c.id === cat.id ? { ...c, pairingCategoryIds: nextPairings } : c))
      );
      onCatalogChanged();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof AdminApiError ? err.message : 'Gagal menyimpan rekomendasi pairing.',
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('ITEMS')}
            className={`glass-panel min-h-[42px] px-4 rounded-xl text-xs font-semibold border ${
              subTab === 'ITEMS'
                ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
            }`}
          >
            Daftar Menu ({catalog.items.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setOrderedCats(catalog.categoryMetas);
              setSubTab('CATEGORIES');
            }}
            className={`glass-panel min-h-[42px] px-4 rounded-xl text-xs font-semibold border ${
              subTab === 'CATEGORIES'
                ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
            }`}
          >
            Urutan Kategori & Pairing ({catalog.categoryMetas.length})
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="glass-panel min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>
          <label className="glass-panel min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Import JSON
            <input type="file" accept=".json,application/json" onChange={handleImportJson} className="sr-only" />
          </label>
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--nl-green)] text-[var(--nl-cream)] text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Tambah Menu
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

      {subTab === 'ITEMS' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama menu atau kategori..."
                className="glass-panel w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="glass-panel min-h-[44px] px-3 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-semibold"
            >
              <option value="ALL">Semua Kategori</option>
              {catalog.categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="glass-panel rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-surface-muted)] text-[var(--text-secondary)]">
                <tr>
                  <th className="py-3 px-3 font-bold">Menu</th>
                  <th className="py-3 px-3 font-bold">Kategori</th>
                  <th className="py-3 px-3 font-bold">Harga</th>
                  <th className="py-3 px-3 font-bold">Stok</th>
                  <th className="py-3 px-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredItems.map((item) => {
                  const hasMismatch =
                    typeof item.printedPrice === 'number' && item.printedPrice !== item.price;
                  return (
                    <tr key={item.id} className="hover:bg-[var(--bg-surface-muted)]/35">
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-3">
                          {item.image ? (
                            <img
                              src={item.image}
                              alt={item.name}
                              className="w-11 h-11 rounded-xl object-cover bg-[var(--bg-surface-muted)] shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-xl bg-[var(--nl-green)] text-[var(--nl-cream)] flex items-center justify-center font-poster text-sm shrink-0">
                              NL
                            </div>
                          )}
                          <div>
                            <p className="font-bold text-[var(--text-primary)]">{item.name}</p>
                            {hasMismatch && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 mt-0.5">
                                <AlertTriangle className="w-3 h-3" />
                                Berbeda dari buku menu ({formatRupiah(item.printedPrice!)})
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-[var(--text-secondary)]">{item.category}</td>
                      <td className="py-2.5 px-3 font-bold tabular-nums">
                        {formatRupiah(item.price)}
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => handleToggleAvailability(item)}
                          className={`min-h-[36px] px-3 rounded-lg text-[11px] font-bold transition ${
                            item.isAvailable
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-red-100 text-red-700 hover:bg-red-200'
                          }`}
                        >
                          {item.isAvailable ? 'Tersedia' : 'Habis'}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={`Edit ${item.name}`}
                            className="min-h-[38px] px-2.5 rounded-lg border border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingItem(item)}
                            aria-label={`Hapus ${item.name}`}
                            className="min-h-[38px] px-2.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {orderedCats.map((cat, idx) => (
            <div
              key={cat.id}
              className="glass-panel rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-poster text-lg text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
                    {idx + 1}. {cat.name}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--bg-surface-muted)]">
                    {cat.group}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-1">
                  Kategori pasangan (Pairing rekomendasi di bawah kategori ini):
                </p>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {orderedCats
                    .filter((other) => other.id !== cat.id)
                    .map((other) => {
                      const active = (cat.pairingCategoryIds ?? []).includes(other.id);
                      return (
                        <button
                          key={other.id}
                          type="button"
                          onClick={() => updateCategoryPairing(cat, other.id)}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border ${
                            active
                              ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)]'
                              : 'border-[var(--border-strong)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {other.name}
                        </button>
                      );
                    })}
                </div>
              </div>

              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveCategory(idx, -1)}
                  aria-label={`Naikkan ${cat.name}`}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--border-strong)] disabled:opacity-40"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={idx === orderedCats.length - 1}
                  onClick={() => moveCategory(idx, 1)}
                  aria-label={`Turunkan ${cat.name}`}
                  className="min-h-[40px] px-3 rounded-xl border border-[var(--border-strong)] disabled:opacity-40"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {(isCreating || editingItem) && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveItem}
            className="glass-panel w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-[var(--bg-surface-elevated)] p-5 shadow-xl border border-[var(--border-hairline)] space-y-4"
          >
            <h2 className="font-poster text-2xl text-[var(--nl-green)] dark:text-[var(--nl-cream)]">
              {isCreating ? 'TAMBAH MENU BARU' : `EDIT: ${editingItem?.name}`}
            </h2>

            <div className="flex items-center gap-4">
              {formImage ? (
                <img
                  src={formImage}
                  alt="Preview"
                  className="w-20 h-20 rounded-xl object-cover border border-[var(--border-hairline)]"
                />
              ) : (
                <div className="w-20 h-20 rounded-xl bg-[var(--bg-surface-muted)] flex items-center justify-center text-xs text-[var(--text-muted)]">
                  Tanpa Foto
                </div>
              )}
              <div className="space-y-1.5">
                <label className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border-strong)] inline-flex items-center gap-2 text-xs font-semibold cursor-pointer hover:bg-[var(--bg-surface-muted)]">
                  <ImagePlus className="w-4 h-4" />
                  {uploadingImg ? 'Mengompres WebP...' : 'Upload Foto (WebP <= 100 KB)'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageUpload}
                    className="sr-only"
                  />
                </label>
                {formImage && (
                  <button
                    type="button"
                    onClick={() => setFormImage(null)}
                    className="block text-[11px] text-red-600 font-semibold"
                  >
                    Hapus foto
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold mb-1">Nama Menu</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Kategori</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
                >
                  {catalog.categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Harga (Rp)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={formPrice}
                  onChange={(e) => setFormPrice(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs tabular-nums"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formAvailable}
                    onChange={(e) => setFormAvailable(e.target.checked)}
                    className="w-4 h-4 accent-[var(--nl-green)]"
                  />
                  Menu Tersedia (Stok Ready)
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Deskripsi Singkat</label>
              <textarea
                rows={2}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                className="w-full p-3 rounded-xl border border-[var(--border-strong)] bg-white dark:bg-[var(--bg-surface-elevated)] text-xs"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold mb-1.5">Badge</p>
                <div className="flex flex-wrap gap-1.5">
                  {BADGE_OPTIONS.map((b) => {
                    const active = formBadges.includes(b);
                    return (
                      <button
                        key={b}
                        type="button"
                        onClick={() =>
                          setFormBadges((prev) =>
                            active ? prev.filter((x) => x !== b) : [...prev, b]
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border ${
                          active
                            ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)]'
                            : 'border-[var(--border-strong)]'
                        }`}
                      >
                        {b}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold mb-1.5">Suhu Penyajian</p>
                <div className="flex gap-1.5">
                  {(['hot', 'ice'] as const).map((t) => {
                    const active = formTemps.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          setFormTemps((prev) =>
                            active ? prev.filter((x) => x !== t) : [...prev, t]
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border ${
                          active
                            ? 'bg-[var(--nl-green)] text-[var(--nl-cream)] border-[var(--nl-green)]'
                            : 'border-[var(--border-strong)]'
                        }`}
                      >
                        {t === 'hot' ? 'Panas' : 'Dingin'}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Option Groups Editor */}
            <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold">Grup Opsi Kustomisasi</p>
                <button
                  type="button"
                  onClick={() =>
                    setFormOptions((prev) => [
                      ...prev,
                      {
                        group: 'Ukuran / Varian',
                        type: 'single',
                        required: true,
                        choices: [{ label: 'Reguler', priceDelta: 0 }],
                      },
                    ])
                  }
                  className="text-xs font-semibold text-[var(--nl-green)] dark:text-[var(--nl-yellow)] inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Grup Opsi
                </button>
              </div>
              {formOptions.map((grp, gIdx) => (
                <div
                  key={gIdx}
                  className="rounded-xl border border-[var(--border-strong)] p-3 space-y-2 bg-white/60 dark:bg-[var(--bg-surface-elevated)]"
                >
                  <div className="flex flex-wrap gap-2 items-center">
                    <input
                      type="text"
                      value={grp.group}
                      onChange={(e) =>
                        setFormOptions((prev) =>
                          prev.map((g, i) => (i === gIdx ? { ...g, group: e.target.value } : g))
                        )
                      }
                      placeholder="Nama grup (mis. Shot)"
                      className="flex-1 min-h-[36px] px-2.5 rounded-lg border border-[var(--border-strong)] text-xs"
                    />
                    <select
                      value={grp.type}
                      onChange={(e) =>
                        setFormOptions((prev) =>
                          prev.map((g, i) =>
                            i === gIdx
                              ? { ...g, type: e.target.value as 'single' | 'multi' }
                              : g
                          )
                        )
                      }
                      className="min-h-[36px] px-2 rounded-lg border border-[var(--border-strong)] text-xs"
                    >
                      <option value="single">Pilih 1</option>
                      <option value="multi">Multi</option>
                    </select>
                    <label className="text-[11px] font-semibold inline-flex items-center gap-1">
                      <input
                        type="checkbox"
                        checked={grp.required}
                        onChange={(e) =>
                          setFormOptions((prev) =>
                            prev.map((g, i) =>
                              i === gIdx ? { ...g, required: e.target.checked } : g
                            )
                          )
                        }
                      />
                      Wajib
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setFormOptions((prev) => prev.filter((_, i) => i !== gIdx))
                      }
                      className="text-red-600 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {grp.choices.map((c, cIdx) => (
                      <div key={cIdx} className="flex gap-2 items-center">
                        <input
                          type="text"
                          value={c.label}
                          onChange={(e) =>
                            setFormOptions((prev) =>
                              prev.map((g, i) =>
                                i === gIdx
                                  ? {
                                      ...g,
                                      choices: g.choices.map((ch, ci) =>
                                        ci === cIdx ? { ...ch, label: e.target.value } : ch
                                      ),
                                    }
                                  : g
                              )
                            )
                          }
                          placeholder="Label (mis. Double)"
                          className="flex-1 min-h-[34px] px-2 rounded-lg border border-[var(--border-hairline)] text-xs"
                        />
                        <input
                          type="number"
                          min={0}
                          value={c.priceDelta}
                          onChange={(e) =>
                            setFormOptions((prev) =>
                              prev.map((g, i) =>
                                i === gIdx
                                  ? {
                                      ...g,
                                      choices: g.choices.map((ch, ci) =>
                                        ci === cIdx
                                          ? { ...ch, priceDelta: Number(e.target.value) || 0 }
                                          : ch
                                      ),
                                    }
                                  : g
                              )
                            )
                          }
                          placeholder="Harga +"
                          className="w-24 min-h-[34px] px-2 rounded-lg border border-[var(--border-hairline)] text-xs tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setFormOptions((prev) =>
                              prev.map((g, i) =>
                                i === gIdx
                                  ? {
                                      ...g,
                                      choices: g.choices.filter((_, ci) => ci !== cIdx),
                                    }
                                  : g
                              )
                            )
                          }
                          className="text-red-500 text-xs px-1"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setFormOptions((prev) =>
                          prev.map((g, i) =>
                            i === gIdx
                              ? { ...g, choices: [...g.choices, { label: '', priceDelta: 0 }] }
                              : g
                          )
                        )
                      }
                      className="text-[11px] font-semibold text-[var(--nl-green)] dark:text-[var(--nl-yellow)]"
                    >
                      + Tambah Pilihan
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsCreating(false);
                  setEditingItem(null);
                }}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--border-strong)] text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyId === 'save-item'}
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--nl-green)] text-[var(--nl-cream)] text-xs font-semibold"
              >
                {busyId === 'save-item' ? 'Menyimpan...' : 'Simpan Menu'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="glass-panel w-full max-w-sm rounded-2xl bg-[var(--bg-surface-elevated)] p-5 shadow-xl border border-[var(--border-hairline)] space-y-4">
            <h3 className="font-poster text-xl text-red-700">HAPUS MENU?</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Menu <strong>{deletingItem.name}</strong> akan dihapus permanen dari katalog. Jika
              hanya stok kosong, cukup ubah status ke <strong>Habis</strong>.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDeletingItem(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-[var(--border-strong)] text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="flex-1 min-h-[44px] rounded-xl bg-red-600 text-white text-xs font-semibold"
              >
                Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
