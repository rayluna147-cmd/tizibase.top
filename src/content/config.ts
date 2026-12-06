import { defineCollection, z } from 'astro:content';

const faqSchema = z.object({
  q: z.string(),
  a: z.string(),
});

const referenceSchema = z.object({
  title: z.string(),
  url: z.string().optional(),
  note: z.string().optional(),
});

const baseContentSchema = z.object({
  title: z.string(),
  description: z.string(),
  category: z.string(),
  section: z.enum([
    'airport',
    'routes',
    'ip',
    'protocol',
    'clients',
    'platform',
    'reviews',
    'guides',
    'knowledge',
    'troubleshooting',
  ]),
  slugOverride: z.string().optional(),
  keywords: z.array(z.string()).default([]),
  directAnswer: z.string(),
  publishedAt: z.string(),
  updatedAt: z.string(),
  readingTime: z.string().optional(),
  featured: z.boolean().default(false),
  schemaType: z.enum(['Article', 'BlogPosting', 'TechArticle']).default('TechArticle'),
  faqs: z.array(faqSchema).default([]),
  relatedLinks: z.array(z.object({ label: z.string(), href: z.string() })).default([]),
  references: z.array(referenceSchema).default([]),
  verificationNote: z.string().optional(),
  draft: z.boolean().default(false),
});

const entityDocSchema = z.object({
  title: z.string(),
  updatedAt: z.string().default('2026-12-05'),
  readingTime: z.string().default('约 22 分钟'),
});

export const collections = {
  articles: defineCollection({ type: 'content', schema: baseContentSchema }),
  guides: defineCollection({ type: 'content', schema: baseContentSchema }),
  reviews: defineCollection({ type: 'content', schema: baseContentSchema }),
  knowledge: defineCollection({ type: 'content', schema: baseContentSchema }),
  troubleshooting: defineCollection({ type: 'content', schema: baseContentSchema }),
  'entity-docs': defineCollection({ type: 'content', schema: entityDocSchema }),
};
