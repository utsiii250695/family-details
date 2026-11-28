import React, { useEffect, useState } from 'react';
import {
  Download,
  Share,
  X,
  Smartphone,
  MoreVertical,
  CheckCircle2,
  MonitorDown,
} from 'lucide-react';
import {
  detectPlatform,
  getDeferredPrompt,
  isAppInstalled,
  subscribePwaInstall,
  triggerNativeInstall,
} from '../pwaInstall';

const DISMISS_KEY = 'family_vault_install_dismissed_v2';

interface InstallAppModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InstallAppModal: React.FC<InstallAppModalProps> = ({ isOpen, onClose }) => {
  const [hasPrompt, setHasPrompt] = useState(() => Boolean(getDeferredPrompt()));
  const [installState, setInstallState] = useState<'idle' | 'installing' | 'accepted' | 'manual'>('idle');
  const platform = detectPlatform();

  useEffect(() => {
    const unsub = subscribePwaInstall(() => {
      setHasPrompt(Boolean(getDeferredPrompt()));
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (isOpen) {
      setHasPrompt(Boolean(getDeferredPrompt()));
      setInstallState('idle');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleInstall = async () => {
    setInstallState('installing');
    const result = await triggerNativeInstall();
    if (result === 'accepted') {
      setInstallState('accepted');
    } else {
      setInstallState('manual');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Install Family Vault App</h3>
              <p className="text-[11px] text-slate-500">Full-screen home screen app · No App Store needed</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-slate-700">
          {installState === 'accepted' ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                Installing Family Vault!
              </div>
              <p className="leading-relaxed">
                Your device is adding <strong>Family Vault</strong> to your Home Screen / App Drawer (takes ~5–10 seconds on Android). You can now open it straight from your home screen!
              </p>
            </div>
          ) : (
            <>
              {hasPrompt && (
                <button
                  type="button"
                  onClick={handleInstall}
                  className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Install Family Vault Now
                </button>
              )}

              {/* Device-specific manual steps (always shown if browser prompt isn't available or already used) */}
              <div className="space-y-3">
                {platform === 'ios' ? (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <Share className="w-4 h-4 text-indigo-600" /> iPhone / iPad (Safari)
                    </div>
                    <ol className="list-decimal list-inside space-y-1.5 text-slate-600">
                      <li>Make sure this page is open in <strong>Safari</strong> (not WhatsApp or Chrome).</li>
                      <li>Tap the <strong>Share</strong> icon (square with upward arrow) at the bottom.</li>
                      <li>Scroll down and tap <strong>Add to Home Screen</strong> → <strong>Add</strong>.</li>
                    </ol>
                  </div>
                ) : platform === 'android' ? (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <MoreVertical className="w-4 h-4 text-indigo-600" /> Android (Chrome)
                    </div>
                    <ol className="list-decimal list-inside space-y-1.5 text-slate-600">
                      <li>Open this link in <strong>Google Chrome</strong> (not an in-app browser).</li>
                      <li>Tap the <strong>⋮ menu</strong> at the top-right corner of Chrome.</li>
                      <li>
                        Tap <strong>Add to Home screen</strong> → <strong>Install</strong>.
                      </li>
                    </ol>
                    <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 mt-2">
                      <strong>Tip:</strong> If Chrome shows <em>&ldquo;Open Family Vault&rdquo;</em> instead of Install, it&apos;s already installed — check your phone&apos;s App Drawer!
                    </p>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <MonitorDown className="w-4 h-4 text-indigo-600" /> Desktop (Chrome / Edge / Safari)
                    </div>
                    <ol className="list-decimal list-inside space-y-1.5 text-slate-600">
                      <li>
                        <strong>Chrome / Edge:</strong> Click the install icon on the right side of the address bar (or menu <strong>⋮ → Cast, save, and share → Install Family Vault</strong>).
                      </li>
                      <li>
                        <strong>Mac Safari:</strong> Click <strong>File → Add to Dock…</strong>
                      </li>
                    </ol>
                    <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 mt-2">
                      <strong>Already clicked Install once?</strong> Check your Applications / Chrome Apps / Dock — Chrome only shows the automatic popup once if it was already installed or dismissed.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface InstallAppBannerProps {
  onOpenInstallModal: () => void;
}

export const InstallAppBanner: React.FC<InstallAppBannerProps> = ({ onOpenInstallModal }) => {
  const [hasPrompt, setHasPrompt] = useState(() => Boolean(getDeferredPrompt()));
  const [installed, setInstalled] = useState(() => isAppInstalled());
  const [installingMsg, setInstallingMsg] = useState('');
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(DISMISS_KEY) === '1');
  const platform = detectPlatform();

  useEffect(() => {
    const sync = () => {
      setHasPrompt(Boolean(getDeferredPrompt()));
      setInstalled(isAppInstalled());
    };
    sync();
    return subscribePwaInstall(sync);
  }, []);

  if (installed || dismissed) return null;
  if (!hasPrompt && platform === 'desktop') return null;

  const handleInstallClick = async () => {
    if (hasPrompt) {
      const outcome = await triggerNativeInstall();
      if (outcome === 'accepted') {
        setInstallingMsg('Installing Family Vault! Check your Home Screen / App Drawer in a few seconds.');
        return;
      }
    }
    onOpenInstallModal();
  };

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, '1');
    setDismissed(true);
  };

  if (installingMsg) {
    return (
      <div className="mb-4 p-3.5 rounded-2xl bg-emerald-600 text-white shadow-md flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs font-semibold">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{installingMsg}</span>
        </div>
        <button
          type="button"
          onClick={() => setInstallingMsg('')}
          className="p-1 text-emerald-100 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="mb-4 p-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
          <Smartphone className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-bold">Install Family Vault as an App</div>
          <p className="text-[11px] text-indigo-100">
            {hasPrompt
              ? 'Add to your home screen for 1-tap full-screen access.'
              : platform === 'ios'
              ? 'Tap Share (↑) → Add to Home Screen on iPhone/iPad.'
              : 'Tap ⋮ in Chrome → Add to Home screen → Install.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleInstallClick}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 text-xs font-bold shadow-xs cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          {hasPrompt ? 'Install' : 'How to Install'}
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss install banner"
          className="p-1.5 rounded-lg text-indigo-200 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
