'use client';

import React, { useState, useRef, useEffect, forwardRef, useImperativeHandle } from 'react';
import {
  Image as ImageIcon,
  X,
  RefreshCw,
  Upload,
  Edit3,
  Trash2,
  Eye,
  CheckCircle2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Move,
  AlertTriangle,
  Maximize2
} from 'lucide-react';
import { computeBannerCropGeometry } from '@/lib/banner-layout';

function loadBannerImageForCanvas(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    let isSameOrigin = src.startsWith('/') || src.startsWith('data:') || src.startsWith('blob:');
    if (!isSameOrigin && typeof window !== 'undefined') {
      try {
        const parsed = new URL(src, window.location.origin);
        isSameOrigin = parsed.origin === window.location.origin;
      } catch {
        isSameOrigin = false;
      }
    }
    if (!isSameOrigin) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => {
      reject(
        new Error(
          isSameOrigin
            ? 'Không thể đọc dữ liệu ảnh để cắt khung 4:1.'
            : 'Ảnh từ đường dẫn ngoài bị chặn CORS nên không thể cắt tự động. Vui lòng tải ảnh về máy rồi bấm "Tải ảnh từ máy tính".'
        )
      );
    };
    img.src = src;
  });
}

function canvasToBlobAsync(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Component Khung Xem Trước & Cắt Ảnh Banner Chuẩn 4:1 Sắc Nét
 */
const BannerAdjuster = forwardRef(function BannerAdjuster(
  {
    imageUrl,
    onImageChange,
    uploadingImage,
    handleFileUpload,
    uploadType = 'banner',
    isImageModified = true,
    onResetError,
  },
  ref
) {
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [naturalSize, setNaturalSize] = useState({ width: 0, height: 0 });
  const [cropBoxSize, setCropBoxSize] = useState({ width: 0, height: 0 });

  const frameRef = useRef(null);
  const cropBoxRef = useRef(null);
  const imgRef = useRef(null);

  // Reset căn chỉnh khi đổi URL ảnh mới
  useEffect(() => {
    setScale(1);
    setPosition({ x: 0, y: 0 });
    setNaturalSize({ width: 0, height: 0 });
    if (onResetError) onResetError();
  }, [imageUrl]);

  // Theo dõi kích thước chính xác của khung cắt 4:1
  useEffect(() => {
    const el = cropBoxRef.current;
    if (!el || !imageUrl) {
      setCropBoxSize({ width: 0, height: 0 });
      return;
    }

    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCropBoxSize({ width: rect.width, height: rect.height });
      }
    };

    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [imageUrl]);

  const geometry = computeBannerCropGeometry({
    frameWidth: cropBoxSize.width,
    frameHeight: cropBoxSize.height,
    naturalWidth: naturalSize.width,
    naturalHeight: naturalSize.height,
    scale,
    positionX: position.x,
    positionY: position.y,
  });

  const isAdjusted =
    Math.abs(scale - 1) > 0.005 ||
    Math.abs(position.x) > 0.5 ||
    Math.abs(position.y) > 0.5;

  const isRatioMismatch =
    naturalSize.width > 0 &&
    naturalSize.height > 0 &&
    Math.abs(naturalSize.width / naturalSize.height - 4) > 0.08;

  useImperativeHandle(
    ref,
    () => ({
      shouldCrop: () => {
        if (!imageUrl) return false;
        if (isAdjusted) return true;
        if (isImageModified && isRatioMismatch) return true;
        return false;
      },
      exportAndUploadCroppedBanner: async () => {
        if (!imageUrl) return imageUrl;

        const loadedImg = await loadBannerImageForCanvas(imageUrl);
        const natW = loadedImg.naturalWidth || naturalSize.width;
        const natH = loadedImg.naturalHeight || naturalSize.height;
        const rect = cropBoxRef.current?.getBoundingClientRect();
        const fw = rect?.width || cropBoxSize.width || 460;
        const fh = rect?.height || cropBoxSize.height || 115;

        const exportGeo = computeBannerCropGeometry({
          frameWidth: fw,
          frameHeight: fh,
          naturalWidth: natW,
          naturalHeight: natH,
          scale,
          positionX: position.x,
          positionY: position.y,
        });

        if (!exportGeo) {
          throw new Error('Không thể tính toán vùng cắt banner.');
        }

        const canvas = document.createElement('canvas');
        canvas.width = exportGeo.targetWidth;
        canvas.height = exportGeo.targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Trình duyệt không hỗ trợ xử lý ảnh Canvas.');
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        if (!exportGeo.coversFrame) {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 0, exportGeo.targetWidth, exportGeo.targetHeight);
        }

        ctx.drawImage(
          loadedImg,
          exportGeo.dxOut,
          exportGeo.dyOut,
          exportGeo.dwOut,
          exportGeo.dhOut
        );

        const MAX_UPLOAD_BYTES = 4.6 * 1024 * 1024;
        let mimeType = 'image/png';
        let ext = 'png';
        let blob = await canvasToBlobAsync(canvas, 'image/png');

        if (!blob || blob.size > MAX_UPLOAD_BYTES) {
          const webpHi = await canvasToBlobAsync(canvas, 'image/webp', 0.95);
          if (webpHi && webpHi.size <= MAX_UPLOAD_BYTES) {
            blob = webpHi;
            mimeType = 'image/webp';
            ext = 'webp';
          } else {
            const webpMid = await canvasToBlobAsync(canvas, 'image/webp', 0.9);
            if (webpMid && webpMid.size <= MAX_UPLOAD_BYTES) {
              blob = webpMid;
              mimeType = 'image/webp';
              ext = 'webp';
            } else {
              blob = await canvasToBlobAsync(canvas, 'image/jpeg', 0.94);
              mimeType = 'image/jpeg';
              ext = 'jpg';
            }
          }
        }

        if (!blob) {
          throw new Error('Không thể xuất ảnh banner đã cắt.');
        }

        const formData = new FormData();
        formData.append('file', blob, `banner-4x1-${Date.now()}.${ext}`);

        const uploadRes = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });
        const uploadData = await uploadRes.json();
        if (!uploadData?.success || !uploadData?.url) {
          throw new Error(uploadData?.message || 'Lỗi khi tải ảnh banner đã cắt lên máy chủ.');
        }

        return uploadData.url;
      },
    }),
    [imageUrl, isAdjusted, isImageModified, isRatioMismatch, naturalSize, cropBoxSize, scale, position]
  );

  // Mouse Pan Handlers
  const handleMouseDown = (e) => {
    if (!imageUrl) return;
    e.preventDefault();
    setIsDragging(true);
    setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    setPosition({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y
    });
  };

  const handleMouseUp = () => {
    if (isDragging) setIsDragging(false);
  };

  // Touch Pan Handlers (Mobile)
  const handleTouchStart = (e) => {
    if (!imageUrl || e.touches.length !== 1) return;
    setIsDragging(true);
    const touch = e.touches[0];
    setDragStart({ x: touch.clientX - position.x, y: touch.clientY - position.y });
  };

  const handleTouchMove = (e) => {
    if (!isDragging || e.touches.length !== 1) return;
    const touch = e.touches[0];
    setPosition({
      x: touch.clientX - dragStart.x,
      y: touch.clientY - dragStart.y
    });
  };

  const croppedW = geometry ? Math.round(geometry.croppedNaturalWidth) : 0;
  const croppedH = geometry ? Math.round(geometry.croppedNaturalHeight) : 0;
  const isLowRes = geometry && geometry.coversFrame && croppedW > 0 && croppedW < 1200;

  return (
    <div className="space-y-2.5">
      {/* Tiêu đề & Nhãn cố định chuẩn 4:1 */}
      <div className="flex items-center justify-between gap-2">
        <label className="font-bold text-slate-700 flex items-center gap-1.5 text-xs">
          <Eye className="w-3.5 h-3.5 text-emerald-600" />
          <span>Khung cắt & xem trước banner (Tỷ lệ 4:1) *</span>
        </label>
        <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 font-bold text-[11px] border border-emerald-100 shrink-0">
          {geometry && croppedW > 0 ? `${croppedW} × ${croppedH} px` : 'Tỷ lệ 4:1 (Chuẩn Trang Chủ)'}
        </span>
      </div>

      {/* Khung căn chỉnh hình ảnh trực quan (Cắt chính xác vùng bên trong khung sáng 4:1 khi lưu) */}
      <div
        ref={frameRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleMouseUp}
        className="relative w-full h-72 bg-slate-950 rounded-2xl overflow-hidden flex items-center justify-center select-none cursor-grab active:cursor-grabbing border border-slate-800"
      >
        {uploadingImage ? (
          <div className="flex flex-col items-center gap-2 text-white">
            <RefreshCw className="w-6 h-6 animate-spin text-emerald-400" />
            <span className="font-bold text-xs">Đang tải ảnh từ máy tính lên...</span>
          </div>
        ) : imageUrl ? (
          <>
            <img
              ref={imgRef}
              src={imageUrl}
              alt="Bản xem trước banner"
              onLoad={(e) => {
                const nw = e.currentTarget.naturalWidth || 0;
                const nh = e.currentTarget.naturalHeight || 0;
                if (nw > 0 && nh > 0) {
                  setNaturalSize({ width: nw, height: nh });
                }
              }}
              style={
                geometry
                  ? {
                      width: `${geometry.baseWidth}px`,
                      height: `${geometry.baseHeight}px`,
                      transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
                      transformOrigin: 'center center',
                      transition: isDragging ? 'none' : 'transform 0.08s ease-out',
                    }
                  : {
                      maxHeight: '88%',
                      maxWidth: '88%',
                      objectFit: 'contain',
                      opacity: 0,
                    }
              }
              className="shrink-0 max-w-none max-h-none pointer-events-none select-none"
              draggable={false}
            />

            {/* Khung ranh giới Banner tỷ lệ 4:1 */}
            <div
              ref={cropBoxRef}
              className={`w-[90%] aspect-[4/1] pointer-events-none rounded-xl border-2 ${
                geometry && !geometry.coversFrame ? 'border-amber-400' : 'border-emerald-400'
              } shadow-[0_0_0_9999px_rgba(2,6,23,0.78)] absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center`}
            >
              <div className="w-3 h-3 border-t border-l border-emerald-300/40 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
            </div>

            {/* Gợi ý kéo chuột căn chỉnh */}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-slate-900/90 backdrop-blur-md text-white text-[11px] font-medium flex items-center gap-1.5 shadow-lg border border-slate-700 pointer-events-none whitespace-nowrap z-10">
              <Move className="w-3 h-3 text-emerald-400" />
              <span>Kéo & phóng to để cắt bỏ viền thừa ngoài khung sáng</span>
            </div>

            {/* Nút xóa ảnh để chọn lại */}
            <button
              type="button"
              onClick={() => onImageChange('')}
              onMouseDown={(e) => e.stopPropagation()}
              className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-black/60 hover:bg-rose-600/90 text-white backdrop-blur-md transition cursor-pointer z-10"
              title="Xóa ảnh để chọn lại"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </>
        ) : (
          <div className="text-center p-4 text-slate-400">
            <ImageIcon className="w-8 h-8 mx-auto mb-1 text-slate-500/80" />
            <p className="font-bold text-xs text-slate-300">
              Khung xem trước banner (Tỷ lệ 4:1)
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5">
              Tải ảnh lên hoặc dán link URL bên dưới để cắt & căn chỉnh trong khung banner
            </p>
          </div>
        )}
      </div>

      {/* THANH CĂN CHỈNH ZOOM VÀ ĐẶT LẠI */}
      {imageUrl && (
        <div className="space-y-2">
          <div className="flex items-center gap-2.5 px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-xl">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.1).toFixed(2))))}
              className="w-8 h-8 rounded-full bg-white hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 transition cursor-pointer shrink-0 shadow-xs"
              title="Thu nhỏ"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <input
              type="range"
              min="0.5"
              max="4"
              step="0.02"
              value={scale}
              onChange={(e) => setScale(parseFloat(e.target.value))}
              className="flex-1 accent-emerald-600 h-2 bg-slate-200 rounded-lg cursor-pointer"
            />

            <span className="text-[11px] font-bold text-slate-600 w-11 text-center shrink-0 tabular-nums">
              {Math.round(scale * 100)}%
            </span>

            <button
              type="button"
              onClick={() => setScale((s) => Math.min(4, Number((s + 0.1).toFixed(2))))}
              className="w-8 h-8 rounded-full bg-white hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 transition cursor-pointer shrink-0 shadow-xs"
              title="Phóng to"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setScale(1);
                setPosition({ x: 0, y: 0 });
              }}
              className="px-3 py-1.5 text-xs rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold transition cursor-pointer flex items-center gap-1.5 shrink-0 shadow-xs"
              title="Đặt lại vừa khít khung 4:1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Vừa khung 4:1</span>
            </button>
          </div>

          {/* Cảnh báo độ phủ khung & độ sắc nét */}
          {geometry && !geometry.coversFrame ? (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
              <div className="flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Ảnh chưa phủ kín khung 4:1 nên sẽ bị hở viền tối. Hãy tăng Phóng to hoặc bấm Vừa khung 4:1.</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setScale(1);
                  setPosition({ x: 0, y: 0 });
                }}
                className="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold shrink-0 cursor-pointer flex items-center gap-1"
              >
                <Maximize2 className="w-3 h-3" />
                <span>Phủ kín</span>
              </button>
            </div>
          ) : isLowRes ? (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>
                Vùng cắt hiện có độ phân giải thấp ({croppedW}×{croppedH} px). Khuyến nghị dùng ảnh rộng &ge; 1600px để banner thật sắc nét.
              </span>
            </div>
          ) : geometry ? (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50/80 border border-emerald-200/80 text-emerald-800 text-[11px] font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                {isAdjusted || (isImageModified && isRatioMismatch)
                  ? `Sẽ cắt chính xác vùng trong khung sáng (${exportWidthPreview(geometry)} px, chuẩn 4:1 sắc nét) khi lưu.`
                  : `Ảnh chuẩn khung 4:1 (${croppedW}×${croppedH} px) — giữ nguyên độ nét gốc.`}
              </span>
            </div>
          ) : null}
        </div>
      )}

      {/* Khối tải ảnh & nhập URL */}
      <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2">
        <div className="flex items-center gap-2">
          <label className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition cursor-pointer inline-flex items-center gap-1.5 shadow-sm text-xs shrink-0">
            <Upload className="w-3.5 h-3.5" />
            <span>Tải ảnh từ máy tính</span>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={(e) => handleFileUpload(e, uploadType)}
              className="hidden"
              disabled={uploadingImage}
            />
          </label>
          <span className="text-[11px] text-slate-500 font-medium truncate">
            JPG, PNG, WEBP &le; 5 MB (Nên dùng ảnh rộng &ge; 1600px)
          </span>
        </div>

        <div className="flex items-center gap-2 pt-1 border-t border-slate-200/60">
          <span className="text-[11px] text-slate-500 font-bold shrink-0">Hoặc dán URL:</span>
          <input
            type="text"
            placeholder="https://... hoặc /uploads/..."
            value={imageUrl || ''}
            onChange={(e) => onImageChange(e.target.value)}
            className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white font-mono focus:outline-none focus:border-brand-500"
          />
        </div>
      </div>
    </div>
  );
});

function exportWidthPreview(geo) {
  return `${geo.targetWidth}×${geo.targetHeight}`;
}

export default function BannerModals({
  showAddBannerModal,
  setShowAddBannerModal,
  handleCreateBanner,
  newBanner,
  setNewBanner,
  handleFileUpload,
  uploadingImage,
  editingBanner,
  setEditingBanner,
  handleUpdateBanner,
  deletingBanner,
  setDeletingBanner,
  handleConfirmDeleteBanner,
  totalBanners = 0
}) {
  const addAdjusterRef = useRef(null);
  const editAdjusterRef = useRef(null);
  const [submittingCrop, setSubmittingCrop] = useState(false);
  const [cropError, setCropError] = useState('');
  const [initialEditImageUrl, setInitialEditImageUrl] = useState('');

  useEffect(() => {
    setInitialEditImageUrl(editingBanner?.image_url || '');
    setCropError('');
  }, [editingBanner?.id]);

  useEffect(() => {
    if (!showAddBannerModal) setCropError('');
  }, [showAddBannerModal]);

  const onSubmitCreate = async (e) => {
    e.preventDefault();
    setCropError('');

    if (!newBanner.title?.trim() || !newBanner.image_url?.trim()) {
      return handleCreateBanner(e);
    }

    if (addAdjusterRef.current?.shouldCrop()) {
      setSubmittingCrop(true);
      try {
        const previousUrl = newBanner.image_url;
        const croppedUrl = await addAdjusterRef.current.exportAndUploadCroppedBanner();
        if (croppedUrl && croppedUrl !== previousUrl) {
          setNewBanner((prev) => ({ ...prev, image_url: croppedUrl }));
          if (previousUrl && previousUrl.startsWith('/uploads/')) {
            fetch(`/api/upload?url=${encodeURIComponent(previousUrl)}`, { method: 'DELETE' }).catch(() => {});
          }
        }
        await handleCreateBanner(e, croppedUrl);
      } catch (err) {
        setCropError(err.message || 'Lỗi khi cắt ảnh banner');
      } finally {
        setSubmittingCrop(false);
      }
      return;
    }

    return handleCreateBanner(e);
  };

  const onSubmitUpdate = async (e) => {
    e.preventDefault();
    setCropError('');

    if (!editingBanner?.title?.trim() || !editingBanner?.image_url?.trim()) {
      return handleUpdateBanner(e);
    }

    if (editAdjusterRef.current?.shouldCrop()) {
      setSubmittingCrop(true);
      try {
        const previousTemp = editingBanner.tempUploaded;
        const previousUrl = editingBanner.image_url;
        const croppedUrl = await editAdjusterRef.current.exportAndUploadCroppedBanner();
        if (croppedUrl && croppedUrl !== previousUrl) {
          setEditingBanner((prev) => (prev ? { ...prev, image_url: croppedUrl, tempUploaded: croppedUrl } : prev));
          if (previousTemp && previousTemp.startsWith('/uploads/') && previousTemp === previousUrl) {
            fetch(`/api/upload?url=${encodeURIComponent(previousTemp)}`, { method: 'DELETE' }).catch(() => {});
          }
        }
        await handleUpdateBanner(e, croppedUrl);
      } catch (err) {
        setCropError(err.message || 'Lỗi khi cắt ảnh banner');
      } finally {
        setSubmittingCrop(false);
      }
      return;
    }

    return handleUpdateBanner(e);
  };

  const isBusy = uploadingImage || submittingCrop;

  return (
    <>
      {/* 1. MODAL THÊM BANNER MỚI (FR-042) */}
      {showAddBannerModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-heading font-black text-lg text-slate-900 flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-emerald-600" />
                <span>Thêm Banner Trang Chủ</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAddBannerModal(false)}
                disabled={isBusy}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={onSubmitCreate} noValidate className="space-y-4 text-xs">
              {/* Tiêu đề banner */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tiêu đề banner *</label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Mùa Cam Sành Mọng Nước - Giảm Giá 20%"
                  value={newBanner.title}
                  onChange={(e) => setNewBanner({ ...newBanner, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-medium focus:outline-none focus:border-brand-500 text-xs"
                />
              </div>

              {/* KHUNG CĂN CHỈNH & CẮT BANNER CHUẨN 4:1 */}
              <BannerAdjuster
                ref={addAdjusterRef}
                imageUrl={newBanner.image_url}
                onImageChange={(url) => setNewBanner({ ...newBanner, image_url: url })}
                uploadingImage={uploadingImage}
                handleFileUpload={handleFileUpload}
                uploadType="banner"
                isImageModified={true}
                onResetError={() => setCropError('')}
              />

              {cropError && (
                <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{cropError}</span>
                </div>
              )}

              {/* Đường dẫn khi click vào banner */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Đường dẫn liên kết khi bấm vào banner</label>
                <input
                  type="text"
                  placeholder="Ví dụ: / hoặc /san-pham/1"
                  value={newBanner.link_url}
                  onChange={(e) => setNewBanner({ ...newBanner, link_url: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-medium focus:outline-none focus:border-brand-500 font-mono text-xs"
                />
              </div>

              {/* Thứ tự hiển thị */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Vị trí hiển thị (1 = xen kẽ đầu tiên, 2 = vị trí thứ 2...)</label>
                <input
                  type="number"
                  min={1}
                  value={newBanner.display_order}
                  onChange={(e) => setNewBanner({ ...newBanner, display_order: parseInt(e.target.value, 10) || 1 })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-medium focus:outline-none focus:border-brand-500 text-xs"
                />
              </div>

              {/* Nút hành động */}
              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddBannerModal(false)}
                  disabled={isBusy}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl font-bold text-slate-600 transition cursor-pointer disabled:opacity-50"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-5 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white rounded-xl font-bold transition shadow-md shadow-brand-600/20 cursor-pointer flex items-center gap-1.5"
                >
                  {submittingCrop ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang cắt & lưu...</span>
                    </>
                  ) : (
                    <span>Thêm Banner</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. MODAL CHỈNH SỬA BANNER (FR-042) */}
      {editingBanner && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-heading font-black text-lg text-slate-900 flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-blue-600" />
                <span>Chỉnh Sửa Banner</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditingBanner(null)}
                disabled={isBusy}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={onSubmitUpdate} noValidate className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tiêu đề banner *</label>
                <input
                  type="text"
                  required
                  placeholder="Tiêu đề banner"
                  value={editingBanner.title}
                  onChange={(e) => setEditingBanner({ ...editingBanner, title: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-medium focus:outline-none focus:border-brand-500 text-xs"
                />
              </div>

              {/* KHUNG CĂN CHỈNH & CẮT BANNER CHUẨN 4:1 */}
              <BannerAdjuster
                ref={editAdjusterRef}
                imageUrl={editingBanner.image_url}
                onImageChange={(url) => setEditingBanner({ ...editingBanner, image_url: url })}
                uploadingImage={uploadingImage}
                handleFileUpload={handleFileUpload}
                uploadType="edit_banner"
                isImageModified={editingBanner.image_url !== initialEditImageUrl}
                onResetError={() => setCropError('')}
              />

              {cropError && (
                <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{cropError}</span>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Đường dẫn liên kết khi bấm vào banner</label>
                <input
                  type="text"
                  placeholder="Ví dụ: / hoặc /san-pham/1"
                  value={editingBanner.link_url || ''}
                  onChange={(e) => setEditingBanner({ ...editingBanner, link_url: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-medium focus:outline-none focus:border-brand-500 font-mono text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Vị trí hiển thị</label>
                  {totalBanners > 0 ? (
                    <select
                      value={editingBanner.display_order || 1}
                      onChange={(e) => setEditingBanner({ ...editingBanner, display_order: parseInt(e.target.value, 10) || 1 })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold text-indigo-700 bg-white focus:outline-none focus:border-brand-500 text-xs cursor-pointer"
                    >
                      {Array.from({ length: totalBanners }, (_, idx) => (
                        <option key={idx + 1} value={idx + 1}>
                          Vị trí #{idx + 1}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="number"
                      min={1}
                      value={editingBanner.display_order}
                      onChange={(e) => setEditingBanner({ ...editingBanner, display_order: parseInt(e.target.value, 10) || 1 })}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-medium focus:outline-none focus:border-brand-500 text-xs"
                    />
                  )}
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Trạng thái hiển thị</label>
                  <select
                    value={editingBanner.status}
                    onChange={(e) => setEditingBanner({ ...editingBanner, status: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-medium bg-white focus:outline-none focus:border-brand-500 text-xs"
                  >
                    <option value={1}>Đang hiển thị</option>
                    <option value={0}>Đang tạm ẩn</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingBanner(null)}
                  disabled={isBusy}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl font-bold text-slate-600 transition cursor-pointer disabled:opacity-50"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl font-bold transition shadow-md shadow-blue-600/20 cursor-pointer flex items-center gap-1.5"
                >
                  {submittingCrop ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang cắt & lưu...</span>
                    </>
                  ) : (
                    <span>Lưu Thay Đổi</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. MODAL XÁC NHẬN XÓA BANNER (FR-042) */}
      {deletingBanner && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-heading font-black text-base text-slate-900">Xóa Banner Quảng Cáo</h3>
                <p className="text-xs text-slate-500">Mã #{deletingBanner.id}</p>
              </div>
            </div>

            <div className="aspect-[4/1] rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 shadow-sm">
              <img src={deletingBanner.image_url} alt={deletingBanner.title} className="w-full h-full object-cover" />
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Bạn có chắc chắn muốn xóa vĩnh viễn banner <strong className="text-slate-900 font-bold">{deletingBanner.title}</strong>? Banner này sẽ bị gỡ bỏ khỏi toàn bộ trang chủ và không thể khôi phục lại.
            </p>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setDeletingBanner(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl font-bold text-slate-600 transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteBanner}
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold transition shadow-md shadow-rose-600/20 cursor-pointer"
              >
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
