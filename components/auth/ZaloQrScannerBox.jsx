'use client';

import React from 'react';
import { AlertCircle, Loader2, QrCode, RefreshCw, Smartphone, ExternalLink } from 'lucide-react';

function formatCountdown(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Shared Zalo QR scanner box used by both checkout and the Zalo login page.
 */
export default function ZaloQrScannerBox({
  cleanPhone,
  zaloQr,
  generatingQr,
  zaloQrError,
  qrCountdown,
  onRefreshQr,
  title = 'Quét mã QR Zalo để đăng nhập & tạo tài khoản tự động',
  confirmStepText = 'Xác nhận tạo tài khoản',
}) {
  const isLocalhost =
    typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);

  return (
    <div className="p-4 bg-gradient-to-br from-blue-50/90 via-sky-50/70 to-white border border-blue-200 rounded-2xl space-y-3 animate-fadeIn">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-black text-[#005BE0] flex items-center gap-2">
          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-[#0068FF] text-white text-[10px] font-black">
            Zalo
          </span>
          {title}
        </span>
        {qrCountdown > 0 && (
          <span className="text-[11px] font-bold text-blue-700 bg-white px-2.5 py-0.5 rounded-full border border-blue-200">
            Hết hạn sau {formatCountdown(qrCountdown)}
          </span>
        )}
      </div>

      {generatingQr ? (
        <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-blue-700 font-semibold">
          <Loader2 className="w-7 h-7 animate-spin text-[#0068FF]" />
          <span>Đang tạo mã QR Zalo cho số {cleanPhone}...</span>
        </div>
      ) : zaloQr?.qrDataUrl ? (
        <div className="flex flex-col sm:flex-row items-center gap-5 bg-white p-4 rounded-2xl border border-blue-100 shadow-xs">
          <div className="relative p-2.5 bg-white rounded-2xl border-2 border-[#0068FF]/30 shadow-sm shrink-0">
            <img
              src={zaloQr.qrDataUrl}
              alt="Mã QR đăng nhập Zalo"
              className="w-40 h-40 object-contain"
            />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="px-2 py-0.5 rounded-lg bg-[#0068FF] text-white text-[10px] font-black shadow-md border-2 border-white">
                Zalo
              </span>
            </div>
          </div>

          <div className="space-y-2.5 text-xs flex-1">
            <div className="flex items-center gap-2 text-gray-800 font-bold">
              <Smartphone className="w-4 h-4 text-[#0068FF] shrink-0" />
              <span>Các bước xác thực nhanh (10 giây):</span>
            </div>
            <ol className="text-[11px] text-gray-600 space-y-1 list-decimal list-inside">
              <li>Mở ứng dụng <strong>Zalo</strong> trên điện thoại, chọn <strong>Quét QR</strong>.</li>
              <li>Quét mã QR bên cạnh và bấm <strong>{confirmStepText}</strong>.</li>
              <li>Website sẽ tự động đăng nhập tài khoản cho bạn!</li>
            </ol>

            <div className="flex items-center gap-2 pt-1 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0068FF]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Đang chờ quét mã QR trên Zalo...
              </span>
              <button
                type="button"
                onClick={onRefreshQr}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#005BE0] text-[11px] font-bold transition cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Tạo lại mã QR
              </button>
            </div>

            {isLocalhost && zaloQr.verifyUrl && (
              <a
                href={zaloQr.verifyUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-gray-500 hover:text-[#0068FF] underline"
              >
                <ExternalLink className="w-3 h-3" /> Mở trang xác nhận (chỉ hiện khi test localhost)
              </a>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between bg-white p-3.5 rounded-xl border border-blue-100 text-xs">
          <span className="text-gray-600">Bấm để tạo mã QR đăng nhập Zalo cho số <strong>{cleanPhone}</strong>.</span>
          <button
            type="button"
            onClick={onRefreshQr}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white font-bold cursor-pointer"
          >
            <QrCode className="w-4 h-4" /> Hiện mã QR Zalo
          </button>
        </div>
      )}

      {zaloQrError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {zaloQrError}
          </span>
          <button
            type="button"
            onClick={onRefreshQr}
            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}
    </div>
  );
}
