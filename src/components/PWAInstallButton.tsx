import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 active:scale-95 transition whitespace-nowrap shrink-0 min-h-[44px]"
      >
        <Download className="w-4 h-4" />
        <span>アプリを入れる</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 active:scale-95 transition whitespace-nowrap shrink-0 min-h-[44px]"
        >
          <Download className="w-3.5 h-3.5" />
          <span>ホームに追加</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl border border-slate-100">
              <h3 className="text-lg font-bold text-slate-900 font-display">
                iPhone / iPad でアプリとして使う
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                1. Safariの下にある <strong>共有ボタン（□↑）</strong> をタップします。
                <br />
                2. 下にスクロールして <strong>「ホーム画面に追加」</strong> をタップすると、オフラインでもすぐ遊べます。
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
  }

  return null;
};
