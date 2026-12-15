'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import ProductFilterSection from '@/components/home/ProductFilterSection';
import ShopeeProductGrid from '@/components/home/ShopeeProductGrid';
import HomeSkeleton from '@/components/home/HomeSkeleton';
import { sortBannersByPosition } from '@/lib/banner-layout';

function HomeContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const currentSearch = searchParams.get('search') || '';
  const currentCategory = searchParams.get('category') || '';
  const currentSeason = searchParams.get('season') || '';
  const inStockFilter = searchParams.get('in_stock') === '1';
  const discountedFilter = searchParams.get('discounted') === '1';
  const minPriceParam = searchParams.get('min_price') || '';
  const maxPriceParam = searchParams.get('max_price') || '';

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [banners, setBanners] = useState([]);
  const [bannersLoaded, setBannersLoaded] = useState(false);
  const [activeBannerIdx, setActiveBannerIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState('newest');
  const [visibleCount, setVisibleCount] = useState(12);

  // Load Categories & Banners Metadata on mount (với localStorage Cache 0ms)
  useEffect(() => {
    try {
      const cachedBanners = localStorage.getItem('dodong4mua_home_banners');
      if (cachedBanners) {
        const parsed = JSON.parse(cachedBanners);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setBanners(parsed);
          setBannersLoaded(true);
        }
      }
    } catch (e) {}

    let isMounted = true;
    async function loadMeta() {
      try {
        const [catRes, banRes] = await Promise.all([
          fetch('/api/categories'),
          fetch('/api/banners')
        ]);
        const catData = await catRes.json();
        const banData = await banRes.json();
        if (isMounted) {
          if (catData.success && Array.isArray(catData.data)) setCategories(catData.data);
          if (banData.success && Array.isArray(banData.data)) {
            setBanners(banData.data);
            setBannersLoaded(true);
            try {
              localStorage.setItem('dodong4mua_home_banners', JSON.stringify(banData.data));
            } catch (e) {}
          }
        }
      } catch (err) {
        console.error('Failed to load metadata', err);
      }
    }
    loadMeta();
    return () => { isMounted = false; };
  }, []);

  // Load Products based on Filters & Sorting
  useEffect(() => {
    setVisibleCount(12);
    let isMounted = true;
    async function loadProducts() {
      setLoading(true);
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000);

        const params = new URLSearchParams();
        if (currentSearch) params.set('search', currentSearch);
        if (currentCategory) params.set('category', currentCategory);
        if (currentSeason) params.set('season', currentSeason);
        if (inStockFilter) params.set('in_stock', '1');
        if (discountedFilter) params.set('discounted', '1');
        if (minPriceParam) params.set('min_price', minPriceParam);
        if (maxPriceParam) params.set('max_price', maxPriceParam);
        if (sort) params.set('sort', sort);

        const res = await fetch(`/api/products?${params.toString()}`, { signal: controller.signal });
        clearTimeout(timeoutId);
        const data = await res.json();
        if (isMounted && data.success) {
          setProducts(data.data);
        }
      } catch (err) {
        console.error('Failed to fetch products', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    loadProducts();
    return () => { isMounted = false; };
  }, [currentSearch, currentCategory, currentSeason, inStockFilter, discountedFilter, minPriceParam, maxPriceParam, sort]);

  const updateFilters = (newParams) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(newParams).forEach(([key, value]) => {
      if (value !== null && value !== undefined && value !== '') {
        params.set(key, String(value));
      } else {
        params.delete(key);
      }
    });
    const queryString = params.toString();
    router.replace(queryString ? `/?${queryString}` : '/', { scroll: false });
  };

  const clearAllFilters = () => {
    setSort('newest');
    router.replace('/', { scroll: false });
  };

  const scrollToProducts = () => {
    const el = document.getElementById('product-section');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="space-y-8 pt-5 sm:pt-7 pb-20">
      {/* 1. Sản phẩm lên trên cùng & Banner nằm xen kẽ bên dưới */}
      <div id="product-section" className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Thanh tiêu đề rực rỡ 4 mùa */}
        <div className="rounded-3xl bg-gradient-to-r from-emerald-500 via-teal-500 via-amber-400 to-rose-500 p-[2px] shadow-md">
          <div className="bg-gradient-to-r from-emerald-50/95 via-amber-50/95 to-rose-50/95 backdrop-blur-sm rounded-[22px] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-amber-500 text-white shadow-sm text-base">
                🍓
              </span>
              <div>
                <h1 className="text-base sm:text-lg font-black tracking-tight bg-gradient-to-r from-emerald-700 via-orange-600 to-rose-600 bg-clip-text text-transparent">
                  Trái Cây Tươi Ngon 4 Mùa
                </h1>
                <p className="text-[11px] sm:text-xs font-semibold text-slate-600">
                  Xuân • Hạ • Thu • Đông — Thu hái tận vườn, bao ăn đổi trả 24h
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold">
              <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-700 border border-rose-200">🌸 Xuân</span>
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 border border-amber-200">☀️ Hạ</span>
              <span className="px-2.5 py-1 rounded-full bg-orange-100 text-orange-700 border border-orange-200">🍂 Thu</span>
              <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-700 border border-sky-200">❄️ Đông</span>
            </div>
          </div>
        </div>

        {/* 2. Bộ lọc danh mục & giá */}
        <ProductFilterSection
          categories={categories}
          currentCategory={currentCategory}
          currentSeason={currentSeason}
          currentSearch={currentSearch}
          inStockFilter={inStockFilter}
          discountedFilter={discountedFilter}
          minPriceParam={minPriceParam}
          maxPriceParam={maxPriceParam}
          sort={sort}
          onSortChange={setSort}
          onUpdateFilters={updateFilters}
          onClearAllFilters={clearAllFilters}
        />

        {/* 3. Lưới sản phẩm xen kẽ banner theo thứ tự */}
        <ShopeeProductGrid
          products={products}
          banners={sortBannersByPosition(banners)}
          bannersLoaded={bannersLoaded}
          loading={loading}
          visibleCount={visibleCount}
          onShowMore={() => setVisibleCount((prev) => prev + 12)}
          onClearFilters={clearAllFilters}
          onScrollToProducts={scrollToProducts}
        />
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}
