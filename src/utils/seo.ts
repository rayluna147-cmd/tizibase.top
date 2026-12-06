import { SITE_CONFIG } from '../data/site';

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function buildCanonical(pathname: string): string {
  const normalized = pathname.endsWith('/') || pathname.includes('.') ? pathname : `${pathname}/`;
  return new URL(normalized, SITE_CONFIG.domain).toString();
}

export function shouldAllowIndexing(pageNoindex?: boolean): boolean {
  if (pageNoindex) return false;
  // 本地开发与 Cloudflare Preview 默认 noindex；正式生产需在构建环境设置 PUBLIC_ALLOW_INDEXING=true
  return import.meta.env.PUBLIC_ALLOW_INDEXING === 'true';
}

export function buildOrganizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: `${SITE_CONFIG.enName}｜${SITE_CONFIG.name}`,
    alternateName: [SITE_CONFIG.enName, SITE_CONFIG.name],
    url: SITE_CONFIG.domain,
    logo: `${SITE_CONFIG.domain}/icons/logo-mark-dark.svg`,
    description: SITE_CONFIG.defaultDescription,
  };
}

export function buildWebsiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: `${SITE_CONFIG.enName}｜${SITE_CONFIG.name}`,
    url: SITE_CONFIG.domain,
    inLanguage: 'zh-CN',
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_CONFIG.domain}/search/?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildBreadcrumbSchema(items: BreadcrumbItem[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.label,
      ...(item.href ? { item: buildCanonical(item.href) } : {}),
    })),
  };
}

export function buildArticleSchema(opts: {
  type?: 'Article' | 'BlogPosting' | 'TechArticle';
  title: string;
  description: string;
  url: string;
  publishedAt: string;
  updatedAt: string;
  keywords?: string[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': opts.type ?? 'TechArticle',
    headline: opts.title,
    description: opts.description,
    mainEntityOfPage: opts.url,
    datePublished: opts.publishedAt,
    dateModified: opts.updatedAt,
    inLanguage: 'zh-CN',
    publisher: {
      '@type': 'Organization',
      name: `${SITE_CONFIG.enName}｜${SITE_CONFIG.name}`,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_CONFIG.domain}/icons/logo-mark-dark.svg`,
      },
    },
    ...(opts.keywords && opts.keywords.length > 0 ? { keywords: opts.keywords.join(', ') } : {}),
  };
}

export function buildFaqSchema(faqs: { q: string; a: string }[]) {
  if (!faqs || faqs.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };
}

export function buildItemListSchema(name: string, items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      url: buildCanonical(item.url),
    })),
  };
}

export function buildCollectionPageSchema(name: string, description: string, url: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name,
    description,
    url,
    inLanguage: 'zh-CN',
  };
}
