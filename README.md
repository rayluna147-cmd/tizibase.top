# TIZI BASE｜梯子基地（tizibase.top）

**中文网络知识、机场推荐、跨境线路技术、代理协议与全平台客户端百科博客。**

- **正式域名**：`https://tizibase.top`
- **技术栈**：Astro 5 + TypeScript + MDX + Content Collections + Pagefind + Sitemap + RSS
- **视觉体系**：Professional Technical Editorial（严格四色：`#F7F7F5` / `#242522` / `#DEDED8` / `#8B7866`）
- **部署目标**：GitHub + Cloudflare Pages

---

## 1. 环境安装

确保本机已安装 Node.js 20+ 与 npm 10+：

```bash
node -v
npm -v
npm install
```

## 2. 本地运行（开发模式）

```bash
npm run dev
```

默认运行在 `http://localhost:4321`（本地开发模式默认输出 `noindex, nofollow`，防止测试站点被误收录）。

## 3. 项目构建（含 Pagefind 全站检索索引）

```bash
npm run build
```

构建产物输出至 `dist/`，并自动生成 `dist/pagefind/` 中文静态检索索引。

## 4. 本地预览（验证生产构建与 Pagefind 搜索）

```bash
npm run preview
```

执行类型检查与全站自动化 SEO / 品牌结构验收：

```bash
npm run check
npm run audit:all
```

---

## 5. 品牌数据库配置与无限扩展说明

品牌档案集中存放在 `src/data/brands/records/*.json`：

- 当前已预置 `slot-01.json` 至 `slot-06.json` 六个首批待配置名额（`verificationStatus: "draft"`，自动 `noindex` 且排除出 Sitemap）。
- **激活首批品牌**：将真实官方名称、套餐、月付/年付、流量、线路、协议、推广链接与来源记录填入对应 JSON，重命名 `slug` 并将 `verificationStatus` 改为 `verified` 或 `partial`。
- **无限新增品牌**：直接在 `src/data/brands/records/` 下新建 JSON 文件，构建后自动进入首页精选（受 `SITE_CONFIG.featuredBrandLimit` 控制）、全部品牌筛选器、横向对比工具与独立品牌详情页，无需修改任何模板代码。

---

## 6. GitHub 仓库上传（需用户手动授权执行）

```bash
git init
git branch -M main
git add .
git commit -m "feat: initialize TIZI BASE (tizibase.top) Astro blog"
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

---

## 7. Cloudflare Pages 连接配置

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**。
2. 选择对应的 GitHub 仓库，填写以下构建配置：
   - **Framework preset**：`Astro`
   - **Production branch**：`main`
   - **Build command**：`npm run build`
   - **Build output directory**：`dist`
3. **环境变量（关键索引控制）**：
   - **Production 环境**：添加 `PUBLIC_ALLOW_INDEXING=true`（允许正式域名被 Bing 与 Google 收录）。
   - **Preview 环境**：不设置或设为 `PUBLIC_ALLOW_INDEXING=false`（保持 `noindex, nofollow` 防止预览域名重复收录）。

---

## 8. 自定义域名绑定与 HTTPS

1. 在 Cloudflare Pages 项目内点击 **Custom domains** → **Set up a custom domain**。
2. 输入 `tizibase.top`（及可选 `www.tizibase.top` 并配置 301 跳转至根域名）。
3. 若域名 DNS 托管在 Cloudflare，系统将自动创建 CNAME 并签发通用 SSL/TLS 证书；建议在 Cloudflare SSL/TLS 中开启 **Full (strict)** 与 **Always Use HTTPS**。

---

## 9. Google Search Console (GSC) 验证与 Sitemap 提交

1. 访问 [Google Search Console](https://search.google.com/search-console)，选择 **网域（Domain）** 添加 `tizibase.top`。
2. 在 Cloudflare DNS 添加 Google 提供的 TXT 验证记录并完成验证。
3. 在左侧 **站点地图（Sitemaps）** 提交：
   - `https://tizibase.top/sitemap-index.xml`

---

## 10. Bing Webmaster Tools 验证与 Sitemap 提交

1. 访问 [Bing Webmaster Tools](https://www.bing.com/webmasters)，可通过 GSC 一键导入或添加 DNS TXT / CNAME 验证 `tizibase.top`。
2. 提交站点地图：`https://tizibase.top/sitemap-index.xml`。

---

## 11. IndexNow 配置与主动通知

> 注意：IndexNow 仅表示向 Bing/Yandex 等支持引擎主动通知页面更新，不代表页面已完成收录。

1. 生成一个 32 位十六进制随机字符串作为密钥（例如 `a1b2c3...`）。
2. 在 `public/<你的密钥>.txt` 创建纯文本文件，文件内容即为 `<你的密钥>`。
3. 部署上线并确认 `https://tizibase.top/<你的密钥>.txt` 可公开访问。
4. 本地或 CI 执行：

```bash
INDEXNOW_KEY=<你的密钥> npm run indexnow
```

可先运行 `npm run indexnow -- --dry-run` 预演检查提交列表。
