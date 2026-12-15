'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle2, AlertCircle, LogIn, Loader2, QrCode, RefreshCw, Smartphone, ExternalLink } from 'lucide-react';

function formatCountdown(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function DeliveryAddressForm({
  formData,
  setFormData,
  branches = [],
  currentUser,
  phoneExists,
  phoneCheckLoading,
  checkPhoneStatus,
  zaloQr,
  generatingQr,
  zaloQrError,
  qrCountdown,
  onRefreshQr,
  zaloCreatedAccount,
}) {
  const cleanPhone = formData.phone.trim().replace(/[\s\.\-]+/g, '');
  const isPhoneValid = /^(0|\+84)[0-9]{9}$/.test(cleanPhone);
  const isLocalhost =
    typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);

  return (
    <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
      <h3 className="font-extrabold text-base text-gray-900 flex items-center gap-2 border-b border-gray-100 pb-3">
        <span className="w-6 h-6 rounded-full bg-brand-600 text-white text-xs flex items-center justify-center font-bold">1</span>
        Thông Tin Nhận Hàng
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">
            Họ và tên người nhận <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            required
            placeholder="Ví dụ: Nguyễn Văn A"
            value={formData.receiver_name}
            onChange={(e) => setFormData({ ...formData, receiver_name: e.target.value })}
            className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 bg-gray-50/50"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-bold text-gray-700">
              Số điện thoại nhận hàng <span className="text-red-500">*</span>
            </label>
            {phoneCheckLoading && (
              <span className="text-[10px] text-gray-400 animate-pulse font-medium">Đang kiểm tra...</span>
            )}
          </div>
          <input
            type="tel"
            required
            disabled={Boolean(currentUser)}
            placeholder="Ví dụ: 0912345678"
            value={formData.phone}
            onChange={(e) => {
              setFormData({ ...formData, phone: e.target.value });
            }}
            onBlur={(e) => checkPhoneStatus(e.target.value)}
            className={`w-full text-xs px-3.5 py-2.5 rounded-xl border ${
              phoneExists
                ? 'border-amber-400 bg-amber-50 text-amber-950 font-bold'
                : currentUser
                  ? 'border-emerald-400 bg-emerald-50 text-emerald-950 font-bold'
                  : 'border-gray-200 bg-gray-50/50'
            } focus:outline-none focus:ring-2 focus:ring-brand-600`}
          />
        </div>
      </div>

      {/* TH1: Số điện thoại ĐÃ CÓ tài khoản -> Yêu cầu đăng nhập */}
      {!currentUser && phoneExists && (
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl space-y-2.5 animate-fadeIn">
          <div className="flex items-start gap-2.5 text-xs text-amber-900 font-bold">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span>Số điện thoại <strong>{formData.phone}</strong> đã có tài khoản trên hệ thống.</span>
              <p className="text-[11px] text-amber-800 font-normal mt-0.5">
                Để bảo vệ quyền lợi thành viên và theo dõi đơn hàng, quý khách vui lòng đăng nhập trước khi mua.
              </p>
            </div>
          </div>
          <Link
            href={`/dang-nhap?redirect=/dat-hang&phone=${encodeURIComponent(formData.phone.trim())}`}
            className="inline-flex items-center gap-2 px-4 py-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-extrabold shadow-sm transition"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Đăng nhập ngay để tiếp tục mua hàng</span>
          </Link>
        </div>
      )}

      {/* TH2: Khách hàng vừa tạo tài khoản tự động qua quét mã QR Zalo */}
      {zaloCreatedAccount && (
        <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-2xl space-y-2 animate-fadeIn">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-emerald-800 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Đã quét QR Zalo & Tạo tài khoản tự động thành công!
            </span>
            <span className="text-[10px] font-extrabold bg-white text-emerald-700 px-2 py-0.5 rounded-md border border-emerald-200">
              Đã đăng nhập
            </span>
          </div>
          <div className="bg-white/90 rounded-xl p-3 border border-emerald-200 grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-[11px] text-gray-500 block">Tài khoản (SĐT):</span>
              <strong className="font-mono text-gray-900">{zaloCreatedAccount.phone}</strong>
            </div>
            <div>
              <span className="text-[11px] text-gray-500 block">Mật khẩu mặc định:</span>
              <strong className="font-mono text-emerald-700">{zaloCreatedAccount.initial_password}</strong>
            </div>
          </div>
        </div>
      )}

      {/* TH3: Khách hàng mới (chưa có tài khoản) -> Hiện mã QR quét bằng app Zalo */}
      {!currentUser && !phoneExists && isPhoneValid && (
        <div className="p-4 bg-gradient-to-br from-blue-50/90 via-sky-50/70 to-white border border-blue-200 rounded-2xl space-y-3 animate-fadeIn">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-black text-[#005BE0] flex items-center gap-2">
              <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-md bg-[#0068FF] text-white text-[10px] font-black">
                Zalo
              </span>
              Quét mã QR Zalo để đăng nhập & tạo tài khoản tự động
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
                  <li>Quét mã QR bên cạnh và bấm <strong>Xác nhận tạo tài khoản</strong>.</li>
                  <li>Website sẽ tự động đăng nhập tài khoản mới cho bạn!</li>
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
      )}

      <div>
        <label className="block text-xs font-bold text-gray-700 mb-1">
          Địa chỉ giao hàng chi tiết <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          required
          placeholder="Số nhà, tên đường, phường/xã, quận/huyện..."
          value={formData.address}
          onChange={(e) => setFormData({ ...formData, address: e.target.value })}
          className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:border-brand-600 bg-gray-50/50"
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-gray-700 mb-1">
          Chọn chi nhánh phục vụ gần nhất
        </label>
        <select
          value={formData.branch_id}
          onChange={(e) => setFormData({ ...formData, branch_id: parseInt(e.target.value, 10) })}
          className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-600 bg-gray-50/50"
        >
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.branch_name} - {b.address}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-bold text-gray-700 mb-1">
          Ghi chú cho tài xế GreenSM (tùy chọn)
        </label>
        <textarea
          rows={2}
          placeholder="Ví dụ: Giao trước 11h trưa, gọi chuông cửa..."
          value={formData.note}
          onChange={(e) => setFormData({ ...formData, note: e.target.value })}
          className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-brand-600 bg-gray-50/50"
        />
      </div>
    </div>
  );
}
