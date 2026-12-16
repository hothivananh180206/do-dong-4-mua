'use client';

import React from 'react';
import Link from 'next/link';
import { PackageOpen, ChevronDown, Sparkles, ChevronRight } from 'lucide-react';
import ProductCard from '@/components/ProductCard';
import { buildInterspersedProductSections } from '@/lib/banner-layout';

const BANNER_FRAME_GRADIENTS = [
  'from-emerald-400 via-amber-400 to-rose-500',
  'from-sky-400 via-fuchsia-500 to-orange-400',
  'from-rose-400 via-orange-400 to-lime-400',
  'from-violet-500 via-pink-500 to-amber-400',
];

function InterspersedBannerCard({ banner, index = 0 }) {
  if (!banner) return null;
  const rawLink = banner.link_url && banner.link_url.trim() ? banner.link_url.trim() : '#product-section';
  const isInternal = rawLink.startsWith('/') || rawLink.startsWith('#');
  const frameGradient = BANNER_FRAME_GRADIENTS[index % BANNER_FRAME_GRADIENTS.length];

  const cardInner = (
    <div className={`p-[3px] rounded-2xl sm:rounded-3xl bg-gradient-to-r ${frameGradient} shadow-md hover:shadow-xl transition-all duration-300 group`}>
      <div className="relative w-full aspect-[2.4/1] sm:aspect-[3/1] md:aspect-[3.5/1] lg:aspect-[4/1] rounded-[13px] sm:rounded-[21px] overflow-hidden bg-slate-900">
        <img
          src={banner.image_url}
          alt={banner.title || `Banner ${index + 1}`}
          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
          loading="lazy"
        />
        {banner.title && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 via-black/20 to-transparent px-4 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between gap-2 opacity-90 group-hover:opacity-100 transition-opacity">
            <span className="text-white font-extrabold text-xs sm:text-sm drop-shadow line-clamp-1">
              {banner.title}
            </span>
            <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 text-emerald-800 text-[10px] sm:text-xs font-black shadow-xs">
              <span>Xem ngay</span>
              <ChevronRight className="w-3 h-3" />
            </span>
          </div>
        )}
      </div>
    </div>
  );

  if (isInternal) {
    return (
      <Link href={rawLink} className="block cursor-pointer">
        {cardInner}
      </Link>
    );
  }
  return (
    <a href={rawLink} target="_blank" rel="noopener noreferrer" className="block cursor-pointer">
      {cardInner}
    </a>
  );
}

function FallbackPromoBanner({ onScrollToProducts }) {
  return (
    <div className="p-[3px] rounded-2xl sm:rounded-3xl bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 shadow-lg">
      <div
        onClick={onScrollToProducts}
        className="relative w-full aspect-[2.4/1] sm:aspect-[3/1] md:aspect-[3.5/1] lg:aspect-[4/1] rounded-[13px] sm:rounded-[21px] overflow-hidden cursor-pointer bg-gradient-to-r from-emerald-600 via-teal-500 to-orange-500 text-white flex items-center px-6 sm:px-12 lg:px-16"
      >
        <div className="max-w-xl space-y-2 sm:space-y-3 z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/20 text-yellow-200 text-xs font-bold backdrop-blur-sm">
            <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
            <span>Đổ Đống 4 Mùa • Tươi Ngon Tận Vườn</span>
          </div>
          <h2 className="text-xl sm:text-3xl font-black tracking-tight leading-tight drop-shadow">
            Trái Cây Đặc Sản 4 Mùa — Giao Siêu Tốc Trong Ngày
          </h2>
          <p className="text-xs sm:text-sm text-white/90 font-medium line-clamp-2 max-w-lg">
            Cam sành Tiền Giang, sầu riêng Ri6, xoài cát Hòa Lộc thu hái tận vườn. Bao ăn từng quả, đổi trả miễn phí!
          </p>
        </div>
        <div className="absolute right-6 sm:right-16 top-1/2 -translate-y-1/2 text-6xl sm:text-8xl select-none opacity-30 pointer-events-none">
          🍉🍊🥑🍓
        </div>
      </div>
    </div>
  );
}

export default function ShopeeProductGrid({
  products = [],
  banners = [],
  bannersLoaded = false,
  loading = false,
  visibleCount = 12,
  onShowMore,
  onClearFilters,
  onScrollToProducts
}) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 py-6">
        {[...Array(12)].map((_, i) => (
          <div key={i} className="bg-white rounded-3xl p-5 border border-gray-100 animate-pulse space-y-4">
            <div className="aspect-square bg-gray-100 rounded-2xl" />
            <div className="h-5 bg-gray-100 rounded-xl w-3/4" />
            <div className="h-5 bg-gray-100 rounded-xl w-1/2" />
          </div>
        ))}
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="space-y-8">
        <div className="bg-white rounded-3xl p-12 text-center border border-emerald-100 max-w-lg mx-auto space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-full bg-gradient-to-br from-emerald-100 to-amber-100 text-brand-600 flex items-center justify-center mx-auto">
            <PackageOpen className="w-8 h-8" />
          </div>
          <h3 className="font-extrabold text-gray-900 text-xl font-heading">Không tìm thấy sản phẩm phù hợp</h3>
          <p className="text-gray-500 font-medium text-xs leading-relaxed">
            Hãy thử tìm kiếm với từ khóa khác hoặc chuyển sang danh mục mùa vụ khác nhé!
          </p>
          <button
            type="button"
            onClick={onClearFilters}
            className="mt-2 btn-primary cursor-pointer text-xs"
          >
            Xem lại tất cả sản phẩm
          </button>
        </div>

        {banners.length > 0 && (
          <div className="space-y-6">
            {banners.map((bn, idx) => (
              <InterspersedBannerCard key={bn.id || idx} banner={bn} index={idx} />
            ))}
          </div>
        )}
      </div>
    );
  }

  const visibleProducts = products.slice(0, visibleCount);
  const { sections, trailingBanners } = buildInterspersedProductSections(visibleProducts, banners, 4);

  return (
    <div className="space-y-8">
      {sections.map((section) => (
        <React.Fragment key={section.index}>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {section.products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>

          {section.banner && (
            <div className="py-1">
              <InterspersedBannerCard banner={section.banner} index={section.index} />
            </div>
          )}

          {section.index === 0 && bannersLoaded && banners.length === 0 && (
            <div className="py-1">
              <FallbackPromoBanner onScrollToProducts={onScrollToProducts} />
            </div>
          )}
        </React.Fragment>
      ))}

      {trailingBanners.length > 0 && (
        <div className="space-y-6 pt-1">
          {trailingBanners.map((bn, idx) => (
            <InterspersedBannerCard
              key={bn.id || `trailing-${idx}`}
              banner={bn}
              index={sections.length + idx}
            />
          ))}
        </div>
      )}

      {/* Shopee-style Xem them button */}
      {products.length > visibleCount && (
        <div className="flex flex-col items-center justify-center pt-4 pb-2 space-y-2">
          <button
            type="button"
            onClick={onShowMore}
            className="px-10 py-3.5 bg-gradient-to-r from-emerald-500 via-teal-500 to-orange-500 hover:from-emerald-600 hover:via-teal-600 hover:to-orange-600 text-white font-extrabold text-sm rounded-2xl transition-all shadow-md hover:shadow-xl cursor-pointer flex items-center gap-2 group active:scale-95"
          >
            <span>Xem Thêm Sản Phẩm</span>
            <ChevronDown className="w-4 h-4 text-white group-hover:translate-y-0.5 transition-transform" />
          </button>
          <p className="text-xs text-emerald-100 font-semibold">
            Đang hiển thị {Math.min(visibleCount, products.length)} trên tổng số {products.length} sản phẩm
          </p>
        </div>
      )}
    </div>
  );
}

