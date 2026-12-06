import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';

const SITE_URL = 'https://tizibase.top';

export default defineConfig({
  site: SITE_URL,
  trailingSlash: 'always',
  build: {
    format: 'directory',
  },
  integrations: [
    mdx(),
    sitemap({
      filter: (page) => {
        // 排除草稿品牌占位页、搜索结果页、404页等不应被收录的页面
        const excludedPatterns = [
          '/brands/slot-',
          '/search/',
          '/404',
        ];
        return !excludedPatterns.some((pattern) => page.includes(pattern));
      },
      changefreq: 'weekly',
      priority: 0.7,
      lastmod: new Date(),
    }),
  ],
  markdown: {
    shikiConfig: {
      theme: 'github-light',
      wrap: true,
    },
  },
});
