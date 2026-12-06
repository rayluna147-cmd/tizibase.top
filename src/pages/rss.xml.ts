import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { SITE_CONFIG } from '../data/site';
import { getAllPublishedEntries } from '../utils/content';

export async function GET(context: APIContext) {
  const entries = await getAllPublishedEntries();
  return rss({
    title: `${SITE_CONFIG.enName}｜${SITE_CONFIG.name}`,
    description: SITE_CONFIG.defaultDescription,
    site: context.site ?? SITE_CONFIG.domain,
    items: entries.map((entry) => ({
      title: entry.title,
      description: entry.description,
      pubDate: new Date(entry.updatedAt),
      link: entry.href,
    })),
    customData: '<language>zh-cn</language>',
  });
}
