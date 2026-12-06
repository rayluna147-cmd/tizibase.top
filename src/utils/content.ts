import { getCollection } from 'astro:content';

export interface UnifiedArticleSummary {
  title: string;
  description: string;
  category: string;
  section: string;
  href: string;
  publishedAt: string;
  updatedAt: string;
  readingTime?: string;
  featured: boolean;
  keywords: string[];
}

export async function getAllPublishedEntries(): Promise<UnifiedArticleSummary[]> {
  const [articles, guides, reviews, knowledge, troubleshooting] = await Promise.all([
    getCollection('articles', ({ data }) => !data.draft),
    getCollection('guides', ({ data }) => !data.draft),
    getCollection('reviews', ({ data }) => !data.draft),
    getCollection('knowledge', ({ data }) => !data.draft),
    getCollection('troubleshooting', ({ data }) => !data.draft),
  ]);

  const mapEntry = (
    collection: 'articles' | 'guides' | 'reviews' | 'knowledge' | 'troubleshooting',
    entry: { slug: string; data: (typeof articles)[number]['data'] }
  ): UnifiedArticleSummary => {
    const href = entry.data.slugOverride
      ? entry.data.slugOverride
      : `/${collection}/${entry.slug}/`;
    return {
      title: entry.data.title,
      description: entry.data.description,
      category: entry.data.category,
      section: entry.data.section,
      href: href.endsWith('/') ? href : `${href}/`,
      publishedAt: entry.data.publishedAt,
      updatedAt: entry.data.updatedAt,
      readingTime: entry.data.readingTime,
      featured: entry.data.featured,
      keywords: entry.data.keywords,
    };
  };

  return [
    ...articles.map((e) => mapEntry('articles', e)),
    ...guides.map((e) => mapEntry('guides', e)),
    ...reviews.map((e) => mapEntry('reviews', e)),
    ...knowledge.map((e) => mapEntry('knowledge', e)),
    ...troubleshooting.map((e) => mapEntry('troubleshooting', e)),
  ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
