#!/usr/bin/env node
/**
 * Bing / IndexNow URL 主动提交通知脚本
 * 注意：IndexNow 仅表示向搜索引擎提交更新通知，不等于页面已完成收录。
 *
 * 使用方法：
 * 1. 在 public/<YOUR_INDEXNOW_KEY>.txt 放置与文件名同值的纯文本密钥文件
 * 2. 设置环境变量 INDEXNOW_KEY=<YOUR_INDEXNOW_KEY>
 * 3. 执行：npm run indexnow
 */
import fs from 'node:fs';
import path from 'node:path';

const SITE_URL = (process.env.SITE_URL || 'https://tizibase.top').replace(/\/$/, '');

function discoverLocalKey() {
  const pubDir = path.resolve(process.cwd(), 'public');
  if (!fs.existsSync(pubDir)) return '';
  const match = fs.readdirSync(pubDir).find((f) => /^[a-f0-9]{32}\.txt$/i.test(f));
  return match ? match.replace(/\.txt$/i, '') : '';
}

const INDEXNOW_KEY = process.env.INDEXNOW_KEY || discoverLocalKey();
const DRY_RUN = process.argv.includes('--dry-run') || !INDEXNOW_KEY;

function collectSitemapUrls(distDir) {
  const urls = [];
  if (!fs.existsSync(distDir)) return urls;
  const files = fs.readdirSync(distDir).filter((f) => f.startsWith('sitemap-') && f.endsWith('.xml') && f !== 'sitemap-index.xml');
  for (const file of files) {
    const xml = fs.readFileSync(path.join(distDir, file), 'utf-8');
    const matches = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)];
    for (const m of matches) {
      if (m[1]) urls.push(m[1].trim());
    }
  }
  return Array.from(new Set(urls));
}

async function main() {
  const distDir = path.resolve(process.cwd(), 'dist');
  const urlList = collectSitemapUrls(distDir);

  if (urlList.length === 0) {
    console.error('[IndexNow] 未在 dist/ 找到 sitemap URL，请先运行 npm run build。');
    process.exit(1);
  }

  const host = new URL(SITE_URL).host;
  const payload = {
    host,
    key: INDEXNOW_KEY || '<PENDING_INDEXNOW_KEY>',
    keyLocation: `${SITE_URL}/${INDEXNOW_KEY || '<PENDING_INDEXNOW_KEY>'}.txt`,
    urlList,
  };

  if (DRY_RUN) {
    console.log('[IndexNow] Dry-run 模式（未配置 INDEXNOW_KEY 或指定了 --dry-run）。');
    console.log(`[IndexNow] 准备提交 ${urlList.length} 条正式 URL 至 https://api.indexnow.org/indexnow`);
    console.log('[IndexNow] 前 5 条示例：', urlList.slice(0, 5));
    return;
  }

  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(payload),
  });

  console.log(`[IndexNow] 提交完成：HTTP ${res.status} (${res.statusText})，共 ${urlList.length} 条 URL。`);
  if (!res.ok) {
    console.error(await res.text());
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[IndexNow] 执行失败：', err);
  process.exit(1);
});
