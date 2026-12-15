'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { useCart } from '@/components/CartContext';
import { getAuthSession, saveAuthSession } from '@/lib/auth-session';
import DeliveryAddressForm from '@/components/checkout/DeliveryAddressForm';
import PaymentMethodSelector from '@/components/checkout/PaymentMethodSelector';
import OrderSummaryCard from '@/components/checkout/OrderSummaryCard';

export default function CheckoutPage() {
  const router = useRouter();
  const { items, subtotal, clearCart, isLoaded } = useCart();

  const [branches, setBranches] = useState([]);
  const [formData, setFormData] = useState({
    receiver_name: '',
    phone: '',
    address: '',
    note: '',
    branch_id: 1,
    payment_method: 'COD',
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Current logged in user
  const [currentUser, setCurrentUser] = useState(null);

  // Phone existence & Zalo QR verification states
  const [phoneCheckLoading, setPhoneCheckLoading] = useState(false);
  const [phoneExists, setPhoneExists] = useState(false);
  const [zaloQr, setZaloQr] = useState(null); // { token, phone, verifyUrl, qrDataUrl, expiresAt }
  const [generatingQr, setGeneratingQr] = useState(false);
  const [zaloQrError, setZaloQrError] = useState('');
  const [qrCountdown, setQrCountdown] = useState(0);
  const [zaloCreatedAccount, setZaloCreatedAccount] = useState(null); // { phone, initial_password }

  const [orderSuccess, setOrderSuccess] = useState(false);

  // Đếm ngược hạn mã QR (5 phút)
  useEffect(() => {
    if (!zaloQr?.expiresAt || zaloCreatedAccount) {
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
  }, [zaloQr, zaloCreatedAccount]);

  // Load user from localStorage if logged in
  useEffect(() => {
    try {
      const u = getAuthSession();
      if (u) {
        setCurrentUser(u);
        setFormData((prev) => ({
          ...prev,
          receiver_name: u.full_name || '',
          phone: u.phone || '',
          address: u.address || ''
        }));
      } else {
        const draft = sessionStorage.getItem('dodong4mua_checkout_draft');
        if (draft) {
          const d = JSON.parse(draft);
          setFormData((prev) => ({
            ...prev,
            receiver_name: d.receiver_name || '',
            phone: d.phone || '',
            address: d.address || '',
            note: d.note || '',
            branch_id: d.branch_id || 1,
            payment_method: d.payment_method || 'COD',
          }));
        }
      }
    } catch (e) {
      console.error('Failed to parse user or draft', e);
    }
  }, []);

  // Lưu bản nháp
  useEffect(() => {
    try {
      if (formData.receiver_name || formData.phone || formData.address) {
        sessionStorage.setItem('dodong4mua_checkout_draft', JSON.stringify(formData));
      }
    } catch (e) {
      console.warn('Failed to save checkout draft', e);
    }
  }, [formData]);

  // Tạo phiên quét mã QR Zalo
  const generateZaloQr = useCallback(async (phoneInput, nameInput, addressInput) => {
    const cleanPhone = (phoneInput !== undefined ? phoneInput : formData.phone).trim().replace(/[\s\.\-]+/g, '');
    const phoneRegex = /^(0|\+84)[0-9]{9}$/;
    if (!phoneRegex.test(cleanPhone)) return;

    setGeneratingQr(true);
    setZaloQrError('');
    try {
      const res = await fetch('/api/auth/zalo-qr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          full_name: (nameInput !== undefined ? nameInput : formData.receiver_name).trim(),
          address: (addressInput !== undefined ? addressInput : formData.address).trim(),
        }),
      });
      const data = await res.json();
      if (data.success && data.data) {
        setZaloQr(data.data);
        setPhoneExists(false);
      } else if (data.exists) {
        setPhoneExists(true);
        setZaloQr(null);
        setErrorMsg(data.message);
      } else {
        setZaloQrError(data.message || 'Không thể tạo mã QR Zalo. Vui lòng thử lại!');
      }
    } catch (err) {
      console.error('Generate Zalo QR error:', err);
      setZaloQrError('Không thể kết nối máy chủ để tạo mã QR Zalo.');
    } finally {
      setGeneratingQr(false);
    }
  }, [formData.phone, formData.receiver_name, formData.address]);

  // Check phone existence (và tự động hiện mã QR Zalo nếu là khách mới)
  const checkPhoneStatus = useCallback(async (inputPhone) => {
    const raw = inputPhone !== undefined ? inputPhone : formData.phone;
    const cleanPhone = (raw || '').trim().replace(/[\s\.\-]+/g, '');
    const phoneRegex = /^(0|\+84)[0-9]{9}$/;
    if (!phoneRegex.test(cleanPhone)) return;

    if (currentUser && currentUser.phone === cleanPhone) {
      setPhoneExists(false);
      return;
    }

    setPhoneCheckLoading(true);
    setZaloQrError('');
    try {
      const res = await fetch(`/api/auth/check-phone?phone=${encodeURIComponent(cleanPhone)}`);
      const data = await res.json();
      if (data.exists) {
        setPhoneExists(true);
        setZaloQr(null);
        setErrorMsg('Số điện thoại này đã có tài khoản trên hệ thống. Vui lòng đăng nhập để tiếp tục đặt hàng!');
      } else {
        setPhoneExists(false);
        setErrorMsg('');
        if (!currentUser && (!zaloQr || zaloQr.phone !== cleanPhone)) {
          await generateZaloQr(cleanPhone, formData.receiver_name, formData.address);
        }
      }
    } catch (err) {
      console.error('Check phone error', err);
    } finally {
      setPhoneCheckLoading(false);
    }
  }, [currentUser, formData.phone, formData.receiver_name, formData.address, zaloQr, generateZaloQr]);

  // Tự động kiểm tra SĐT khi khách nhập đủ 10 số hợp lệ
  useEffect(() => {
    if (currentUser) return;
    const cleanPhone = formData.phone.trim().replace(/[\s\.\-]+/g, '');
    const phoneRegex = /^(0|\+84)[0-9]{9}$/;
    if (!phoneRegex.test(cleanPhone)) {
      setPhoneExists(false);
      setZaloQr(null);
      return;
    }
    const timer = setTimeout(() => {
      checkPhoneStatus(cleanPhone);
    }, 350);
    return () => clearTimeout(timer);
  }, [formData.phone, currentUser]);

  // Polling kiểm tra khách hàng đã quét mã QR trên app Zalo chưa
  useEffect(() => {
    if (!zaloQr?.token || currentUser || zaloCreatedAccount) return;

    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/auth/zalo-qr?token=${encodeURIComponent(zaloQr.token)}`);
        const data = await res.json();
        if (!data.success) return;

        if (data.data?.status === 'CONFIRMED' && data.data?.user) {
          saveAuthSession(data.data.user);
          setCurrentUser(data.data.user);
          setZaloCreatedAccount({
            phone: data.data.user.phone,
            initial_password: data.data.initial_password || '123456',
          });
          setFormData((prev) => ({
            ...prev,
            receiver_name: prev.receiver_name.trim() || data.data.user.full_name || '',
            phone: data.data.user.phone,
          }));
          setErrorMsg('');
          clearInterval(interval);
        } else if (data.data?.status === 'EXPIRED') {
          setZaloQrError('Mã QR đã hết hạn. Vui lòng bấm "Tạo lại mã QR" để tiếp tục.');
          clearInterval(interval);
        }
      } catch (err) {
        console.warn('Polling Zalo QR error:', err);
      }
    }, 1500);

    return () => clearInterval(interval);
  }, [zaloQr, currentUser, zaloCreatedAccount]);

  const shippingFee = 0;
  const totalAmount = subtotal + shippingFee;

  useEffect(() => {
    fetch('/api/branches')
      .then((res) => res.json())
      .then((d) => {
        if (d.success) setBranches(d.data);
      })
      .catch(console.error);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!items.length) {
      setErrorMsg('Giỏ hàng đang trống!');
      return;
    }

    if (!formData.receiver_name.trim() || !formData.phone.trim() || !formData.address.trim()) {
      setErrorMsg('Vui lòng điền họ tên, số điện thoại và địa chỉ nhận hàng.');
      return;
    }

    if (phoneExists) {
      setErrorMsg('Số điện thoại này đã có tài khoản trên hệ thống. Vui lòng đăng nhập để đặt hàng!');
      return;
    }

    if (!currentUser) {
      setErrorMsg('Quý khách là khách hàng mới. Vui lòng dùng ứng dụng Zalo quét mã QR để tạo tài khoản tự động trước khi đặt hàng!');
      return;
    }

    const cleanPhone = formData.phone.trim().replace(/[\s\.\-]+/g, '');
    const phoneRegex = /^(0|\+84)[0-9]{9}$/;
    if (!phoneRegex.test(cleanPhone)) {
      setErrorMsg('Số điện thoại không đúng định dạng (yêu cầu 10 chữ số).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          user_id: currentUser.id,
          note: formData.note.trim(),
          items: items.map((i) => ({ id: i.id, quantity: i.quantity })),
        }),
      });

      const data = await res.json();
      if (data.success) {
        setOrderSuccess(true);
        clearCart();
        try {
          sessionStorage.removeItem('dodong4mua_checkout_draft');
        } catch (err) {}

        const isNewAcc = Boolean(zaloCreatedAccount || data.data?.is_new_account);
        const pwdParam = encodeURIComponent(
          zaloCreatedAccount?.initial_password || data.data?.initial_password || '123456'
        );
        const querySuffix = isNewAcc ? `?new_account=1&pwd=${pwdParam}` : '';
        router.push(`/don-hang/${data.data.order_code}${querySuffix}`);
      } else {
        setErrorMsg(data.message || 'Có lỗi xảy ra khi tạo đơn hàng');
      }
    } catch (err) {
      console.error('Order submission error:', err);
      setErrorMsg('Không thể kết nối đến máy chủ. Vui lòng thử lại!');
    } finally {
      setSubmitting(false);
    }
  };

  if (orderSuccess) {
    return (
      <div className="max-w-lg mx-auto px-4 py-32 text-center space-y-4">
        <Loader2 className="w-10 h-10 animate-spin mx-auto text-brand-600" />
        <h2 className="text-base font-bold text-gray-800">Đặt hàng thành công!</h2>
        <p className="text-xs text-gray-400">Đang chuyển đến trang chi tiết và thanh toán đơn hàng...</p>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="max-w-lg mx-auto px-4 py-32 text-center space-y-4">
        <Loader2 className="w-10 h-10 animate-spin mx-auto text-brand-600" />
        <h2 className="text-base font-bold text-gray-800">Đang tải thông tin đơn hàng...</h2>
        <p className="text-xs text-gray-400">Vui lòng chờ trong giây lát</p>
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center space-y-4">
        <div className="text-5xl">🧺</div>
        <h2 className="text-xl font-bold text-gray-800">Giỏ hàng của bạn đang trống</h2>
        <p className="text-xs text-gray-500">Hãy thêm một vài loại trái cây tươi ngon trước khi đặt hàng nhé.</p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-600 text-white rounded-xl text-xs font-bold hover:bg-brand-700 transition"
        >
          <ArrowLeft className="w-4 h-4" /> Khám phá trái cây
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-xs text-gray-500">
        <Link href="/" className="hover:text-brand-600">Trang chủ</Link>
        <span>/</span>
        <span className="text-gray-900 font-bold">Đặt hàng & Thanh toán</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Form: Delivery & Payment Details */}
        <div className="lg:col-span-7 space-y-6">
          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            <DeliveryAddressForm
              formData={formData}
              setFormData={setFormData}
              branches={branches}
              currentUser={currentUser}
              phoneExists={phoneExists}
              phoneCheckLoading={phoneCheckLoading}
              checkPhoneStatus={checkPhoneStatus}
              zaloQr={zaloQr}
              generatingQr={generatingQr}
              zaloQrError={zaloQrError}
              qrCountdown={qrCountdown}
              onRefreshQr={() => generateZaloQr(formData.phone, formData.receiver_name, formData.address)}
              zaloCreatedAccount={zaloCreatedAccount}
            />

            <PaymentMethodSelector
              paymentMethod={formData.payment_method}
              onChange={(method) => setFormData({ ...formData, payment_method: method })}
            />

            {errorMsg && (
              <div className="bg-red-50 text-red-700 p-4 rounded-2xl border border-red-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-4 bg-brand-600 hover:bg-brand-700 text-white rounded-2xl font-black text-sm shadow-xl shadow-brand-600/30 transition transform active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <span>Đang xử lý đơn hàng...</span>
              ) : (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  <span>Xác Nhận Đặt Hàng ({totalAmount.toLocaleString('vi-VN')} đ)</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Right Summary */}
        <div className="lg:col-span-5">
          <OrderSummaryCard
            items={items}
            subtotal={subtotal}
            shippingFee={shippingFee}
            totalAmount={totalAmount}
          />
        </div>
      </div>
    </div>
  );
}
