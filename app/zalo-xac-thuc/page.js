'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, AlertCircle, Loader2, ShieldCheck, Smartphone, Lock, User, ArrowLeft } from 'lucide-react';

function ZaloVerifyContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';

  const [loading, setLoading] = useState(true);
  const [sessionInfo, setSessionInfo] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedData, setConfirmedData] = useState(null);

  useEffect(() => {
    if (!token) {
      setErrorMsg('Thiếu mã xác thực QR. Vui lòng quét lại mã QR trên trang đặt hàng.');
      setLoading(false);
      return;
    }

    let isMounted = true;
    async function loadSession() {
      try {
        const res = await fetch(`/api/auth/zalo-qr?token=${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!isMounted) return;
        if (!data.success) {
          setErrorMsg(data.message || 'Mã QR không hợp lệ hoặc đã hết hạn.');
        } else {
          setSessionInfo(data.data);
          setFullName(data.data.full_name || '');
          if (data.data.status === 'CONFIRMED' && data.data.user) {
            setConfirmedData({
              user: data.data.user,
              initial_password: data.data.initial_password || null,
            });
          } else if (data.data.status === 'EXPIRED') {
            setErrorMsg('Mã QR đã hết hạn (quá 5 phút). Vui lòng bấm tạo lại mã QR mới trên màn hình đặt hàng.');
          }
        }
      } catch (err) {
        if (isMounted) setErrorMsg('Không thể kết nối đến máy chủ. Vui lòng thử lại!');
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadSession();
    return () => {
      isMounted = false;
    };
  }, [token]);

  const handleConfirm = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (password.trim() && password.trim().length < 6) {
      setErrorMsg('Mật khẩu phải có tối thiểu 6 ký tự (hoặc để trống để dùng mặc định 123456).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/zalo-qr/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          full_name: fullName.trim(),
          password: password.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setConfirmedData(data.data);
      } else {
        setErrorMsg(data.message || 'Xác thực không thành công. Vui lòng thử lại!');
      }
    } catch (err) {
      setErrorMsg('Lỗi kết nối máy chủ. Vui lòng thử lại!');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center space-y-3">
        <Loader2 className="w-10 h-10 animate-spin text-[#0068FF]" />
        <p className="text-sm font-bold text-gray-700">Đang kiểm tra mã QR Zalo...</p>
      </div>
    );
  }

  return (
    <div className="min-h-[75vh] flex items-center justify-center px-4 py-8 bg-gradient-to-b from-blue-50/70 to-white">
      <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-blue-100 overflow-hidden">
        {/* Header mang nhận diện Zalo x Đổ Đống 4 Mùa */}
        <div className="bg-[#0068FF] text-white p-6 text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-white text-[#0068FF] font-black text-xl flex items-center justify-center shadow-md">
            Zalo
          </div>
          <h1 className="text-lg font-black">Xác Thực Tài Khoản Qua Zalo</h1>
          <p className="text-xs text-blue-100">
            Cửa hàng trái cây <strong>Đổ Đống 4 Mùa</strong> yêu cầu xác nhận tạo tài khoản đặt hàng
          </p>
        </div>

        <div className="p-6 space-y-5">
          {confirmedData ? (
            <div className="text-center space-y-4 py-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-black text-emerald-800">
                  {confirmedData.initial_password ? 'Tạo Tài Khoản Thành Công!' : 'Đăng Nhập Zalo Thành Công!'}
                </h2>
                <p className="text-xs text-gray-600 leading-relaxed">
                  Trình duyệt trên máy tính của bạn đã tự động đăng nhập. Bạn có thể đóng cửa sổ này để tiếp tục mua sắm.
                </p>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-left space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-gray-500">Họ tên:</span>
                  <strong className="text-gray-900">{confirmedData.user?.full_name}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Số điện thoại đăng nhập:</span>
                  <strong className="font-mono text-emerald-800">{confirmedData.user?.phone}</strong>
                </div>
                {confirmedData.initial_password && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Mật khẩu tài khoản:</span>
                    <strong className="font-mono text-emerald-800">{confirmedData.initial_password}</strong>
                  </div>
                )}
              </div>

              <Link
                href={confirmedData.user?.isAdmin ? '/admin' : '/'}
                className="inline-flex items-center justify-center gap-2 w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-black transition"
              >
                <ArrowLeft className="w-4 h-4" />{' '}
                {confirmedData.user?.isAdmin ? 'Vào Cổng Quản Trị' : 'Về trang chủ Đổ Đống 4 Mùa'}
              </Link>
            </div>
          ) : errorMsg && !sessionInfo ? (
            <div className="text-center space-y-4 py-4">
              <div className="w-14 h-14 mx-auto rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
                <AlertCircle className="w-8 h-8" />
              </div>
              <p className="text-sm font-bold text-rose-700">{errorMsg}</p>
              <Link
                href="/dat-hang"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gray-900 text-white text-xs font-bold"
              >
                Quay lại trang đặt hàng
              </Link>
            </div>
          ) : (
            <form onSubmit={handleConfirm} className="space-y-4">
              <div className="bg-blue-50/80 border border-blue-200 rounded-2xl p-4 space-y-2 text-xs">
                <div className="flex items-center gap-2 text-[#0068FF] font-black">
                  <Smartphone className="w-4 h-4" />
                  <span>Thông tin liên kết với Zalo</span>
                </div>
                <div className="flex justify-between items-center pt-1">
                  <span className="text-gray-500">Số điện thoại:</span>
                  <strong className="font-mono text-sm text-gray-900">{sessionInfo?.phone}</strong>
                </div>
              </div>

              {sessionInfo?.mode !== 'login' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-[#0068FF]" />
                      Tên hiển thị tài khoản
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Nhập họ tên của bạn"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#0068FF] bg-gray-50"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-bold text-gray-700 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#0068FF]" />
                        Đặt mật khẩu (tùy chọn)
                      </label>
                      <span className="text-[10px] text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md font-semibold">
                        Mặc định: 123456
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        placeholder="Tối thiểu 6 ký tự hoặc để trống"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full text-xs px-3.5 py-2.5 pr-14 rounded-xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-[#0068FF] bg-gray-50"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-500 cursor-pointer"
                      >
                        {showPassword ? 'Ẩn' : 'Hiện'}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || sessionInfo?.status === 'EXPIRED'}
                className="w-full py-3.5 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] disabled:bg-gray-300 text-white font-black text-xs shadow-lg shadow-blue-500/25 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{sessionInfo?.mode === 'login' ? 'Đang đăng nhập...' : 'Đang tạo tài khoản...'}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {sessionInfo?.mode === 'login'
                        ? 'Xác nhận đăng nhập qua Zalo'
                        : 'Xác nhận Zalo & Tạo tài khoản tự động'}
                    </span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ZaloVerifyPage() {
  return (
    <Suspense fallback={
      <div className="min-h-[70vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-[#0068FF]" />
      </div>
    }>
      <ZaloVerifyContent />
    </Suspense>
  );
}
