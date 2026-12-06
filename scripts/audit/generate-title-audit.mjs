#!/usr/bin/env node
/**
 * 从 dist/ 真实静态 HTML 导出全站 SEO 标题与元数据审计表 -> docs/seo/title-audit.csv
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');
const OUT_CSV = path.join(ROOT, 'docs', 'seo', 'title-audit.csv');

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

function fileToRoute(file) {
  const rel = '/' + path.relative(DIST, file).replace(/\\/g, '/');
  if (rel === '/index.html') return '/';
  if (rel.endsWith('/index.html')) return rel.slice(0, -'index.html'.length);
  return rel;
}

function decodeHtml(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function inferPrimaryKeyword(route, h1) {
  const map = {
    '/': '机场推荐',
    '/airport/': '机场推荐专题',
    '/airport/recommend/': '2026机场推荐',
    '/airport/ranking/': '机场排行榜',
    '/airport/compare/': '机场对比',
    '/airport/value/': '性价比机场',
    '/airport/cheap/': '便宜机场',
    '/airport/stable/': '稳定机场',
    '/airport/selection-guide/': '机场怎么选',
    '/ladder/recommend/': '梯子推荐',
    '/brands/': '机场品牌档案',
    '/clients/': '代理客户端',
    '/clients/clash/': 'Clash机场',
    '/clients/clash-verge/': 'Clash Verge Rev',
    '/clients/clash-meta/': 'Clash Meta Mihomo',
    '/clients/clash-for-windows/': 'Clash for Windows',
    '/clients/shadowrocket/': '小火箭机场',
    '/clients/quantumult-x/': 'Quantumult X机场',
    '/clients/stash/': 'Stash机场',
    '/clients/v2rayn/': 'V2RayN机场',
    '/clients/v2rayng/': 'v2rayNG机场',
    '/clients/sing-box/': 'sing-box客户端',
    '/routes/': '机场线路技术',
    '/routes/relay/': '中转机场',
    '/routes/bgp/': 'BGP机场',
    '/routes/direct/': '直连机场',
    '/routes/iplc/': 'IPLC机场',
    '/routes/iepl/': 'IEPL机场',
    '/ip/native/': '原生IP机场',
    '/ip/home/': '家宽IP机场',
    '/ip/residential/': '住宅IP机场',
    '/ip/static/': '静态IP机场',
    '/protocol/ss/': 'SS协议',
    '/protocol/ssr/': 'SSR协议',
    '/protocol/v2ray/': 'V2Ray协议',
    '/protocol/trojan/': 'Trojan协议',
    '/protocol/sing-box/': 'sing-box机场',
    '/protocol/compare/': '机场协议区别',
    '/platform/windows/': 'Windows机场',
    '/platform/mac/': 'Mac机场',
    '/platform/android/': '安卓机场',
    '/platform/ios/': 'iOS机场客户端',
    '/platform/linux/': 'Linux机场',
    '/reviews/': '机场评测',
    '/knowledge/': '网络知识库',
    '/troubleshooting/': '客户端连接失败',
    '/faq/': '机场常见问题',
    '/search/': '站内搜索',
  };
  return map[route] || h1.split(/[：｜—\s]/)[0] || route;
}

function main() {
  const htmlFiles = walkHtml(DIST).sort((a, b) => fileToRoute(a).localeCompare(fileToRoute(b)));
  const seenTitles = new Set();
  const rows = [['URL', 'HTML Title', 'H1', 'Meta Description', 'Canonical', 'Primary Keyword', 'Status']];
  let failCount = 0;

  for (const file of htmlFiles) {
    const route = fileToRoute(file);
    const html = fs.readFileSync(file, 'utf-8');

    const title = decodeHtml((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '');
    const h1Matches = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)];
    const h1 = h1Matches.length === 1 ? decodeHtml(h1Matches[0][1]) : `H1_COUNT=${h1Matches.length}`;
    const desc = decodeHtml((html.match(/<meta\s+name="description"\s+content="([^"]*)"/i) || [])[1] || '');
    const canonical = (html.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i) || [])[1] || '';
    const ogTitle = decodeHtml((html.match(/<meta\s+property="og:title"\s+content="([^"]*)"/i) || [])[1] || '');
    const ogImage = (html.match(/<meta\s+property="og:image"\s+content="([^"]*)"/i) || [])[1] || '';

    const problems = [];
    if (!title) problems.push('missing_title');
    if (seenTitles.has(title)) problems.push('duplicate_title');
    seenTitles.add(title);
    if (h1Matches.length !== 1) problems.push('invalid_h1_count');
    if (!desc && !route.includes('404')) problems.push('missing_description');
    if (!canonical.startsWith('https://tizibase.top')) problems.push('invalid_canonical');
    if (!ogTitle || ogTitle !== title) problems.push('og_title_mismatch');
    if (!ogImage) problems.push('missing_og_image');

    const status = problems.length === 0 ? 'PASS' : `FAIL:${problems.join('|')}`;
    if (problems.length > 0) failCount++;

    rows.push([
      `https://tizibase.top${route}`,
      title,
      h1,
      desc,
      canonical,
      inferPrimaryKeyword(route, h1),
      status,
    ]);
  }

  fs.mkdirSync(path.dirname(OUT_CSV), { recursive: true });
  fs.writeFileSync(OUT_CSV, '\uFEFF' + rows.map((r) => r.map(csvEscape).join(',')).join('\n') + '\n', 'utf-8');

  // 打印首页精确校验结果
  const homeHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf-8');
  console.log('=== 首页静态 HTML SEO 精确核验 ===');
  console.log('HTML <title>:', (homeHtml.match(/<title>([\s\S]*?)<\/title>/i) || [])[1]);
  console.log('唯一 <h1>   :', decodeHtml((homeHtml.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || ''));
  console.log('Description :', (homeHtml.match(/<meta\s+name="description"\s+content="([^"]*)"/i) || [])[1]);
  console.log('Canonical   :', (homeHtml.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i) || [])[1]);
  console.log('og:title    :', (homeHtml.match(/<meta\s+property="og:title"\s+content="([^"]*)"/i) || [])[1]);
  console.log('og:image    :', (homeHtml.match(/<meta\s+property="og:image"\s+content="([^"]*)"/i) || [])[1]);
  console.log('Favicon     :', (homeHtml.match(/<link\s+rel="icon"[^>]*href="([^"]*)"/i) || [])[1]);
  console.log(`已生成 docs/seo/title-audit.csv（共 ${htmlFiles.length} 页，PASS=${htmlFiles.length - failCount}，FAIL=${failCount}）`);

  if (failCount > 0) process.exit(1);
}

main();
