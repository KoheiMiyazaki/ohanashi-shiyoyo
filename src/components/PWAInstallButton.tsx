import React, { useState } from 'react';
import { Download, Smartphone } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'button' | 'card';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'button',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  const handleAction = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      {variant === 'card' ? (
        <div
          className={`rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 flex items-center justify-between gap-3 ${className}`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">ホーム画面に追加</p>
              <p className="text-xs text-slate-600 truncate">アイコンからすぐ遊べるアプリにします</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleAction}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 active:scale-95 transition whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isInstallable ? 'アプリを入れる' : '追加方法'}</span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleAction}
          className={`inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-emerald-200 bg-emerald-50/80 px-5 py-3 text-sm font-bold text-emerald-900 shadow-xs hover:bg-emerald-100 active:scale-95 transition whitespace-nowrap shrink-0 min-h-[52px] ${className}`}
        >
          <Download className="w-4 h-4 text-emerald-700" />
          <span>{isInstallable ? 'アプリを入れる' : 'ホーム画面に追加'}</span>
        </button>
      )}

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-slate-100">
            <h3 className="text-lg font-bold text-slate-900 font-display">
              iPhone / iPad でアプリとして使う
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              1. Safariの下にある <strong>共有ボタン（□↑）</strong> をタップします。
              <br />
              2. 下にスクロールして <strong>「ホーム画面に追加」</strong> をタップすると、ホーム画面からすぐ遊べます。
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white hover:bg-slate-800 transition min-h-[44px]"
            >
              とじる
            </button>
          </div>
        </div>
      )}
    </>
  );
};
