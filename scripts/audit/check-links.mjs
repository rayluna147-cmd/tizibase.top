#!/usr/bin/env node
/**
 * 全站内链、跨页跳转与文章内部锚点（#id）完整性检查脚本
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');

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

function extractIds(html) {
  const ids = new Set();
  const re = /\bid="([^"]+)"/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    ids.add(m[1]);
  }
  return ids;
}

function extractHrefs(html) {
  // 排除 <script> 与 <style> 标签内容，避免把 JS 模板字符串里的 <a> 误判为真实链接
  const cleaned = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  const hrefs = [];
  const re = /<a\b[^>]*\bhref="([^"]*)"[^>]*>/gi;
  let m;
  while ((m = re.exec(cleaned)) !== null) {
    hrefs.push(m[1]);
  }
  return hrefs;
}

function main() {
  if (!fs.existsSync(DIST)) {
    console.error('dist/ 不存在，请先运行 npm run build');
    process.exit(1);
  }

  const htmlFiles = walkHtml(DIST);
  const routeToHtml = new Map();
  const routeToIds = new Map();
  const inboundCount = new Map();

  for (const f of htmlFiles) {
    const route = fileToRoute(f);
    const html = fs.readFileSync(f, 'utf-8');
    routeToHtml.set(route, html);
    routeToIds.set(route, extractIds(html));
    inboundCount.set(route, 0);
  }

  // 读取静态公开文件（如 sitemap-index.xml, rss.xml, icons/* 等）
  const staticExists = (urlPath) => {
    const clean = urlPath.replace(/^\/+/, '');
    return fs.existsSync(path.join(DIST, clean));
  };

  let totalInternalLinks = 0;
  let totalAnchorLinks = 0;
  const brokenLinks = [];
  const brokenAnchors = [];
  const trailingSlashWarnings = [];
  const slotLeftovers = [];

  for (const [sourceRoute, html] of routeToHtml.entries()) {
    const hrefs = extractHrefs(html);
    for (const rawHref of hrefs) {
      if (!rawHref) continue;
      if (rawHref.startsWith('mailto:') || rawHref.startsWith('tel:') || rawHref.startsWith('javascript:')) continue;

      // 内部纯锚点 #xxx
      if (rawHref.startsWith('#')) {
        totalAnchorLinks++;
        const rawId = rawHref.slice(1);
        const id = decodeURIComponent(rawId);
        const ids = routeToIds.get(sourceRoute);
        if (!ids.has(id) && !ids.has(rawId)) {
          brokenAnchors.push({ source: sourceRoute, href: rawHref, reason: `当前页未找到 id="${id}"` });
        }
        continue;
      }

      // 外部链接检查（忽略非本站外链，但检测本站绝对 URL）
      let localHref = rawHref;
      if (/^https?:\/\//i.test(rawHref)) {
        if (rawHref.startsWith('https://tizibase.top')) {
          localHref = rawHref.slice('https://tizibase.top'.length) || '/';
        } else {
          continue;
        }
      }

      if (!localHref.startsWith('/')) continue;

      totalInternalLinks++;
      if (localHref.includes('/brands/slot-')) {
        slotLeftovers.push({ source: sourceRoute, href: localHref });
      }

      const [pathPartRaw, hashPart] = localHref.split('#');
      const [pathPart] = pathPartRaw.split('?');

      // 检查是否存在对应静态文件（如 /rss.xml, /sitemap-index.xml）
      if (pathPart.includes('.') && staticExists(pathPart)) {
        continue;
      }

      // 规范化 trailing slash 检查
      const normalized = pathPart.endsWith('/') ? pathPart : `${pathPart}/`;
      if (!pathPart.endsWith('/') && routeToHtml.has(normalized)) {
        trailingSlashWarnings.push({ source: sourceRoute, href: localHref, expected: normalized });
      }

      if (!routeToHtml.has(normalized)) {
        brokenLinks.push({ source: sourceRoute, href: localHref, reason: '目标页面不存在' });
        continue;
      }

      inboundCount.set(normalized, (inboundCount.get(normalized) || 0) + 1);

      // 跨页锚点检查
      if (hashPart) {
        totalAnchorLinks++;
        const id = decodeURIComponent(hashPart);
        const targetIds = routeToIds.get(normalized);
        if (!targetIds.has(id) && !targetIds.has(hashPart)) {
          brokenAnchors.push({ source: sourceRoute, href: localHref, reason: `目标页 ${normalized} 未找到 id="${id}"` });
        }
      }
    }
  }

  // 检查孤立页面（排除 404.html 和首页）
  const orphans = [];
  for (const [route, count] of inboundCount.entries()) {
    if (route === '/' || route === '/404.html') continue;
    if (count === 0) orphans.push(route);
  }

  console.log('=== TIZI BASE 全站内链与锚点跳转深度体检 ===');
  console.log(`扫描 HTML 页面数: ${htmlFiles.length}`);
  console.log(`站内路径链接总数: ${totalInternalLinks}`);
  console.log(`页内/跨页锚点跳转总数: ${totalAnchorLinks}`);
  console.log(`死链（404 内链）数: ${brokenLinks.length}`);
  console.log(`失效锚点（#id 缺失）数: ${brokenAnchors.length}`);
  console.log(`缺少尾部斜杠内链数: ${trailingSlashWarnings.length}`);
  console.log(`残留草稿 slot 链接数: ${slotLeftovers.length}`);
  console.log(`零入链孤立页面数: ${orphans.length}`);

  if (brokenLinks.length > 0) {
    console.log('\n[死链明细]');
    brokenLinks.slice(0, 50).forEach((b) => console.log(`  ${b.source}  -->  ${b.href} (${b.reason})`));
  }
  if (brokenAnchors.length > 0) {
    console.log('\n[失效锚点明细]');
    brokenAnchors.slice(0, 50).forEach((b) => console.log(`  ${b.source}  -->  ${b.href} (${b.reason})`));
  }
  if (trailingSlashWarnings.length > 0) {
    console.log('\n[缺少尾部斜杠明细]');
    trailingSlashWarnings.slice(0, 30).forEach((b) => console.log(`  ${b.source}  -->  ${b.href} (建议 ${b.expected})`));
  }
  if (slotLeftovers.length > 0) {
    console.log('\n[草稿 slot 残留明细]');
    slotLeftovers.forEach((b) => console.log(`  ${b.source}  -->  ${b.href}`));
  }
  if (orphans.length > 0) {
    console.log('\n[零入链孤立页]');
    orphans.forEach((o) => console.log(`  ${o}`));
  }

  if (brokenLinks.length > 0 || brokenAnchors.length > 0 || slotLeftovers.length > 0) {
    process.exit(1);
  }
}

main();
