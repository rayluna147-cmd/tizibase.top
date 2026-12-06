import type { BrandRecord } from './schema';
import { SITE_CONFIG } from '../site';

const rawModules = import.meta.glob<{ default: BrandRecord }>('./records/*.json', {
  eager: true,
});

const allBrandsList: BrandRecord[] = Object.values(rawModules)
  .map((mod) => mod.default)
  .sort((a, b) => a.commercialPriority - b.commercialPriority);

export function getAllBrands(): BrandRecord[] {
  return allBrandsList;
}

export function getVerifiedBrands(): BrandRecord[] {
  return allBrandsList.filter((b) => b.verificationStatus !== 'draft');
}

export function getFeaturedBrands(limit = SITE_CONFIG.featuredBrandLimit): BrandRecord[] {
  const explicitlyFeatured = allBrandsList.filter((b) => b.featuredOnHome !== false);
  return explicitlyFeatured.slice(0, limit);
}

export function getBrandBySlug(slug: string): BrandRecord | undefined {
  return allBrandsList.find((b) => b.slug === slug);
}

export function getBrandStats() {
  const total = allBrandsList.length;
  const verified = allBrandsList.filter((b) => b.verificationStatus === 'verified').length;
  const partial = allBrandsList.filter((b) => b.verificationStatus === 'partial').length;
  const draft = allBrandsList.filter((b) => b.verificationStatus === 'draft').length;
  return { total, verified, partial, draft };
}

export function formatPrice(price: number | null, suffix = '/月'): string {
  if (price === null || Number.isNaN(price)) return '待配置（以官方实价为准）';
  return `¥${price}${suffix}`;
}

export function getVerificationLabel(status: BrandRecord['verificationStatus']): string {
  switch (status) {
    case 'verified':
      return '已核验';
    case 'partial':
      return '部分待核实';
    case 'draft':
      return '待配置草稿';
  }
}
