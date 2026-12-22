'use client';

import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Phone, ArrowLeft, AlertCircle, LogIn } from 'lucide-react';
import AuthBrandHeader from '@/components/auth/AuthBrandHeader';
import ZaloQrScannerBox from '@/components/auth/ZaloQrScannerBox';
import { saveAuthSession } from '@/lib/auth-session';

function ZaloLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectPath = searchParams.get('redirect') || '/';
  const isFromRegister = searchParams.get('from') === 'register';
  const qrMode = isFromRegister ? 'register' : 'login';

  const [phone, setPhone] = useState(searchParams.get('phone') || '');
  const [phoneExists, setPhoneExists] = useState(false);
  const [zaloQr, setZaloQr] = useState(null);
  const [generatingQr, setGeneratingQr] = useState(false);
  const [zaloQrError, setZaloQrError] = useState('');
  const [qrCountdown, setQrCountdown] = useState(0);
  const lastAttemptKeyRef = useRef('');

  const cleanPhone = phone.trim().replace(/[\s\.\-]+/g, '');
  const isPhoneValid = /^(0|\+84)[0-9]{9}$/.test(cleanPhone);

  // Đếm ngược hạn mã QR (5 phút)
  useEffect(() => {
    if (!zaloQr?.expiresAt) {
      setQrCountdown(0);
      return;
    }
    const updateTimer = () => {
      const remaining = Math.max(0, Math.floor((zaloQr.expiresAt - Date.now()) / 1000));
      setQrCountdown(remaining);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [zaloQr]);

  const generateZaloQr = useCallback(async (phoneInput) => {
    const targetPhone = (phoneInput !== undefined ? phoneInput : phone).trim().replace(/[\s\.\-]+/g, '');
    if (!/^(0|\+84)[0-9]{9}$/.test(targetPhone)) {
      setZaloQrError('Vui lòng nhập số điện thoại Việt Nam hợp lệ (10 chữ số, ví dụ: 0912345678).');
      return;
    }

    lastAttemptKeyRef.current = `${qrMode}:${targetPhone}`;
    setGeneratingQr(true);
    setPhoneExists(false);
    setZaloQrError('');
    try {
      const res = await fetch('/api/auth/zalo-qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: targetPhone,
          mode: qrMode,
        }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setPhoneExists(false);
        setZaloQr(data.data);
      } else if (data.exists) {
        setPhoneExists(true);
        setZaloQr(null);
        setZaloQrError(data.message || 'Tài khoản đã tồn tại trên hệ thống.');
      } else {
        setPhoneExists(false);
        setZaloQr(null);
        setZaloQrError(data.message || 'Không thể tạo mã QR Zalo. Vui lòng thử lại!');
      }
    } catch (err) {
      console.error('Generate Zalo QR login error:', err);
      setZaloQrError('Không thể kết nối máy chủ để tạo mã QR Zalo.');
    } finally {
      setGeneratingQr(false);
    }
  }, [phone, qrMode]);

  // Tự động kiểm tra / tạo mã QR ngay khi nhập đủ số điện thoại hợp lệ
  useEffect(() => {
    if (!isPhoneValid) {
      lastAttemptKeyRef.current = '';
      setPhoneExists(false);
      setZaloQr(null);
      setZaloQrError('');
      return;
    }
    const attemptKey = `${qrMode}:${cleanPhone}`;
    if (lastAttemptKeyRef.current === attemptKey) return;
    const timer = setTimeout(() => {
      generateZaloQr(cleanPhone);
    }, 350);
    return () => clearTimeout(timer);
  }, [cleanPhone, isPhoneValid, qrMode, generateZaloQr]);

  // Polling kiểm tra đã quét mã QR trên Zalo chưa
  useEffect(() => {
    if (!zaloQr?.token) return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/auth/zalo-qr?token=${encodeURIComponent(zaloQr.token)}`);
        const data = await res.json();
        if (!data.success) return;

        if (data.data?.status === 'CONFIRMED' && data.data?.user) {
          saveAuthSession(data.data.user);
          clearInterval(interval);
          if (data.data.user.isAdmin && (!redirectPath || redirectPath === '/')) {
            router.push('/admin');
          } else {
            router.push(redirectPath.startsWith('/') ? redirectPath : '/');
          }
        } else if (data.data?.status === 'EXPIRED') {
          setZaloQrError('Mã QR đã hết hạn. Vui lòng bấm "Tạo lại mã QR" để tiếp tục.');
          clearInterval(interval);
        }
      } catch (err) {
        console.warn('Polling Zalo login QR error:', err);
      }
    }, 1500);

    return () => clearInterval(interval);
  }, [zaloQr, router, redirectPath]);

  const handleSubmit = (e) => {
    e.preventDefault();
    generateZaloQr(phone);
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12 space-y-6">
      <AuthBrandHeader
        title={isFromRegister ? 'Đăng Ký Bằng Zalo' : 'Đăng Nhập Bằng Zalo'}
        subtitle="Nhập số điện thoại để hiện mã QR quét bằng ứng dụng Zalo"
      />

      <div className="bg-white p-6 rounded-3xl border border-blue-100 shadow-sm space-y-5">
        <form onSubmit={handleSubmit} noValidate className="space-y-2.5">
          <label className="block text-xs font-bold text-gray-700">
            Số điện thoại Zalo <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-[#0068FF] absolute left-3.5 top-3" />
            <input
              type="tel"
              required
              autoFocus
              placeholder="Nhập số điện thoại (VD: 0912345678)"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold focus:ring-2 focus:ring-[#0068FF] focus:outline-none bg-gray-50/60"
            />
          </div>
          <p className="text-[11px] text-gray-500">
            {isFromRegister
              ? 'Nhập đủ 10 số hợp lệ để tạo mã QR Zalo đăng ký tài khoản mới (nếu số điện thoại đã có tài khoản, hệ thống sẽ báo tài khoản đã tồn tại).'
              : 'Khi nhập đủ 10 số hợp lệ, mã QR Zalo sẽ tự động xuất hiện bên dưới để bạn quét đăng nhập (tự tạo tài khoản nếu bạn chưa từng đăng ký).'}
          </p>
        </form>

        {isPhoneValid && phoneExists ? (
          <div className="p-4 bg-amber-50 border border-amber-300 rounded-2xl space-y-3 animate-fadeIn">
            <div className="flex items-start gap-2.5 text-xs text-amber-900 font-bold">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span>Tài khoản đã tồn tại</span>
                <p className="text-[11px] text-amber-800 font-normal mt-0.5">
                  Số điện thoại <strong>{cleanPhone}</strong> đã có tài khoản trên hệ thống. Vui lòng đăng nhập thay vì đăng ký mới!
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href={`/dang-nhap-zalo?phone=${encodeURIComponent(cleanPhone)}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0068FF] hover:bg-[#0055D4] text-white text-xs font-extrabold shadow-xs transition"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Đăng nhập bằng Zalo ngay</span>
              </Link>
              <Link
                href={`/dang-nhap?phone=${encodeURIComponent(cleanPhone)}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold transition"
              >
                <span>Đăng nhập bằng mật khẩu</span>
              </Link>
            </div>
          </div>
        ) : isPhoneValid ? (
          <ZaloQrScannerBox
            cleanPhone={cleanPhone}
            zaloQr={zaloQr}
            generatingQr={generatingQr}
            zaloQrError={zaloQrError}
            qrCountdown={qrCountdown}
            onRefreshQr={() => generateZaloQr(cleanPhone)}
            title={
              zaloQr?.mode === 'login'
                ? 'Quét mã QR Zalo để đăng nhập ngay'
                : 'Quét mã QR Zalo để đăng nhập & tạo tài khoản tự động'
            }
            confirmStepText={
              zaloQr?.mode === 'login'
                ? 'Xác nhận đăng nhập qua Zalo'
                : 'Xác nhận tạo tài khoản'
            }
          />
        ) : zaloQrError ? (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{zaloQrError}</span>
          </div>
        ) : null}

        <div className="pt-2 border-t border-gray-100 text-center">
          <Link
            href={isFromRegister ? '/dang-ky' : '/dang-nhap'}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-brand-700 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>
              {isFromRegister ? 'Quay lại đăng ký bằng OTP' : 'Quay lại đăng nhập bằng mật khẩu'}
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ZaloLoginPage() {
  return (
    <Suspense fallback={<div className="text-center py-20 text-xs text-gray-400">Đang tải...</div>}>
      <ZaloLoginContent />
    </Suspense>
  );
}
