#!/usr/bin/env node
/**
 * TIZI BASE｜梯子基地 自动化工程、内容、品牌数据库与 SEO 验收脚本
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const BRAND_DIR = path.join(ROOT, 'src', 'data', 'brands', 'records');
const KW_CSV = path.join(ROOT, 'docs', 'seo', 'keyword-research.csv');

function walkHtml(dir) {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'pagefind' || entry.name === '_astro') continue;
      out = out.concat(walkHtml(full));
    } else if (entry.name.endsWith('.html')) {
      out.push(full);
    }
  }
  return out;
}

function main() {
  if (!fs.existsSync(DIST)) {
    console.error('dist/ 不存在，请先执行 npm run build');
    process.exit(1);
  }

  const htmlFiles = walkHtml(DIST);
  const titles = new Map();
  const issues = [];
  let jsonLdPages = 0;
  let canonicalPages = 0;
  let noindexPages = 0;

  for (const file of htmlFiles) {
    const rel = '/' + path.relative(DIST, file).replace(/\\/g, '/').replace(/index\.html$/, '');
    const html = fs.readFileSync(file, 'utf-8');

    const titleMatch = html.match(/<title>(.*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : '';
    if (!title) issues.push(`缺少 <title>: ${rel}`);
    else {
      if (titles.has(title)) issues.push(`重复 <title> "${title}": ${rel} 与 ${titles.get(title)}`);
      titles.set(title, rel);
    }

    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
    if (!descMatch || !descMatch[1].trim()) {
      if (!rel.includes('404')) issues.push(`缺少 Meta Description: ${rel}`);
    }

    const h1Matches = html.match(/<h1[\s>]/gi) || [];
    if (h1Matches.length !== 1) {
      issues.push(`H1 数量不为 1 (实际 ${h1Matches.length}): ${rel}`);
    }

    if (/<link\s+rel="canonical"\s+href="https:\/\/tizibase\.top/i.test(html)) canonicalPages++;
    else issues.push(`缺少正确 Canonical: ${rel}`);

    if (/application\/ld\+json/i.test(html)) jsonLdPages++;
    if (/name="robots"\s+content="noindex/i.test(html)) noindexPages++;

    // 检查图片 ALT
    const imgTags = html.match(/<img\b[^>]*>/gi) || [];
    for (const img of imgTags) {
      if (!/\balt="/i.test(img)) issues.push(`图片缺少 alt 属性: ${rel}`);
    }
  }

  // 校验品牌数据库
  const brandFiles = fs.readdirSync(BRAND_DIR).filter((f) => f.endsWith('.json'));
  const requiredBrandKeys = [
    'brandId', 'brandName', 'slug', 'aliases', 'description', 'brandPosition',
    'commercialPriority', 'plans', 'monthlyPrice', 'annualPrice', 'traffic',
    'trafficCycle', 'routes', 'protocols', 'nodeRegions', 'platforms',
    'ipTypes', 'streamingSupport', 'aiCompatibility', 'performance',
    'affiliateUrl', 'officialWebsite', 'sourceRecords', 'verificationStatus', 'lastUpdated',
  ];
  let brandDraftCount = 0;
  for (const bf of brandFiles) {
    const data = JSON.parse(fs.readFileSync(path.join(BRAND_DIR, bf), 'utf-8'));
    for (const k of requiredBrandKeys) {
      if (!(k in data)) issues.push(`品牌 ${bf} 缺少字段 ${k}`);
    }
    if (data.verificationStatus === 'draft') brandDraftCount++;
  }

  // 校验关键词 CSV
  const kwLines = fs.readFileSync(KW_CSV, 'utf-8').trim().split(/\r?\n/);
  const kwCount = kwLines.length - 1;

  // 校验 Sitemap / Robots / RSS / Pagefind
  const hasSitemap = fs.existsSync(path.join(DIST, 'sitemap-index.xml'));
  const hasRobots = fs.existsSync(path.join(DIST, 'robots.txt'));
  const hasRss = fs.existsSync(path.join(DIST, 'rss.xml'));
  const hasPagefind = fs.existsSync(path.join(DIST, 'pagefind', 'pagefind-ui.js'));

  if (!hasSitemap) issues.push('缺少 sitemap-index.xml');
  if (!hasRobots) issues.push('缺少 robots.txt');
  if (!hasRss) issues.push('缺少 rss.xml');
  if (!hasPagefind) issues.push('缺少 pagefind 索引文件');

  // 检查 Sitemap 是否误收草稿品牌页
  if (hasSitemap) {
    const smFiles = fs.readdirSync(DIST).filter((f) => f.startsWith('sitemap-') && f.endsWith('.xml') && f !== 'sitemap-index.xml');
    for (const sm of smFiles) {
      const content = fs.readFileSync(path.join(DIST, sm), 'utf-8');
      if (content.includes('/brands/slot-')) {
        issues.push(`Sitemap 误收录了草稿品牌占位页: ${sm}`);
      }
      if (content.includes('/search/')) {
        issues.push(`Sitemap 误收录了搜索页: ${sm}`);
      }
    }
  }

  console.log('=== TIZI BASE 站点验收汇总 ===');
  console.log(`生成 HTML 页面总数: ${htmlFiles.length}`);
  console.log(`唯一 Title 页面数: ${titles.size}`);
  console.log(`含 Canonical 页面数: ${canonicalPages}`);
  console.log(`含 JSON-LD 页面数: ${jsonLdPages}`);
  console.log(`当前构建 noindex 页面数: ${noindexPages}（本地默认安全 noindex）`);
  console.log(`品牌数据库条目: ${brandFiles.length}（草稿待配置: ${brandDraftCount}）`);
  console.log(`关键词研究条目: ${kwCount}`);
  console.log(`关键产物: Sitemap=${hasSitemap}, Robots=${hasRobots}, RSS=${hasRss}, Pagefind=${hasPagefind}`);

  if (issues.length > 0) {
    console.error(`\n发现 ${issues.length} 个问题:`);
    for (const issue of issues) console.error(' - ' + issue);
    process.exit(1);
  } else {
    console.log('\n全部工程、品牌结构与 SEO 检查项通过 (0 errors)。');
  }
}

main();
