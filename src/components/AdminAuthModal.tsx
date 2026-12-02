import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, ShieldCheck, X } from 'lucide-react';
import { DEFAULT_ADMIN_PIN } from '../utils/storage';

interface AdminAuthModalProps {
  isOpen: boolean;
  mode: 'login' | 'change-pin';
  currentPin: string;
  onClose: () => void;
  onLoginSuccess: () => void;
  onPinChanged: (nextPin: string) => void;
}

export function AdminAuthModal({
  isOpen,
  mode,
  currentPin,
  onClose,
  onLoginSuccess,
  onPinChanged,
}: AdminAuthModalProps) {
  const [pinInput, setPinInput] = useState('');
  const [oldPinInput, setOldPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPinInput('');
    setOldPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setShowPin(false);
    setError(null);

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, mode, onClose]);

  if (!isOpen) return null;

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim() !== currentPin) {
      setError('PIN Admin tidak sesuai. Silakan periksa kembali.');
      return;
    }
    onLoginSuccess();
    onClose();
  };

  const handleChangePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (oldPinInput.trim() !== currentPin) {
      setError('PIN lama tidak sesuai.');
      return;
    }
    if (newPinInput.trim().length < 4) {
      setError('PIN baru minimal 4 karakter atau angka.');
      return;
    }
    if (newPinInput.trim() !== confirmPinInput.trim()) {
      setError('Konfirmasi PIN baru tidak cocok.');
      return;
    }
    onPinChanged(newPinInput.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-auth-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-400">
            {mode === 'login' ? (
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            ) : (
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog admin"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h2
          id="admin-auth-title"
          className="mt-4 text-lg font-bold tracking-tight text-slate-900 dark:text-white"
        >
          {mode === 'login' ? 'Masuk Mode Admin' : 'Ubah PIN Admin'}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {mode === 'login'
            ? 'Hanya Admin Kurikulum yang dapat menambah, mengedit, atau menghapus aplikasi dan kategori.'
            : 'Perbarui PIN akses admin yang tersimpan pada browser perangkat ini.'}
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
          >
            {error}
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="admin-pin-input"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Masukkan PIN Admin
              </label>
              <div className="relative">
                <input
                  id="admin-pin-input"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  placeholder="••••••"
                  autoFocus
                  required
                  className="h-10 w-full rounded-lg border border-slate-300 bg-white pr-10 pl-3 font-mono-tabular text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPin((prev) => !prev)}
                  aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                  className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {currentPin === DEFAULT_ADMIN_PIN && (
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  PIN awal: <span className="font-mono-tabular font-semibold">123456</span> (dapat diubah setelah masuk).
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-9 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Buka Akses Admin
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleChangePinSubmit} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="old-pin-input"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                PIN Saat Ini
              </label>
              <input
                id="old-pin-input"
                type={showPin ? 'text' : 'password'}
                value={oldPinInput}
                onChange={(e) => setOldPinInput(e.target.value)}
                required
                autoFocus
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono-tabular text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="new-pin-input"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                PIN Baru (min. 4 karakter)
              </label>
              <input
                id="new-pin-input"
                type={showPin ? 'text' : 'password'}
                value={newPinInput}
                onChange={(e) => setNewPinInput(e.target.value)}
                required
                minLength={4}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono-tabular text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="confirm-pin-input"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Ulangi PIN Baru
              </label>
              <input
                id="confirm-pin-input"
                type={showPin ? 'text' : 'password'}
                value={confirmPinInput}
                onChange={(e) => setConfirmPinInput(e.target.value)}
                required
                minLength={4}
                className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono-tabular text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={showPin}
                onChange={(e) => setShowPin(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <span>Tampilkan PIN</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-9 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                Simpan PIN Baru
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
