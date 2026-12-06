# TIZI BASE｜梯子基地 — Site DNA & 技术架构文档

- **正式域名**：`https://tizibase.top`
- **中文品牌**：梯子基地
- **英文品牌**：TIZI BASE
- **英文定位**：Network Knowledge & Airport Guide
- **视觉定位**：Professional Technical Editorial（专业科技媒体与技术知识出版物）
- **核心架构**：Astro 5 + TypeScript + MDX + Astro Content Collections + Pagefind + Sitemap + RSS

---

## 1. 三大内容体系（互相连接、边界清晰）

1. **搜索流量体系**：机场推荐、梯子推荐、排行榜、横向对比、性价比、便宜、稳定、选购指南。
2. **专业知识体系**：中转 / BGP / 直连 / IPLC / IEPL 线路原理，原生 / 家宽 / 住宅 / 静态 IP 知识，SS / SSR / V2Ray / Trojan / sing-box 协议与客户端百科，Windows / Mac / Android / iOS / Linux 教程与故障诊断。
3. **商业转化体系**：无限扩展的机场品牌数据库（首批 6 个待配置名额，无真实资料前保持草稿状态，不编造品牌、价格与测速），与客观评测及方法论严格分离。

---

## 2. 视觉设计系统（严格四色原则）

| Token | 色值 | 用途 |
|---|---|---|
| `--color-bg` | `#F7F7F5` | 全站主背景（纸张质感暖灰白） |
| `--color-ink` | `#242522` | 主文字、深色标识、高对比标题 |
| `--color-border` | `#DEDED8` | 细线边框、模块分割线、表格网格 |
| `--color-accent` | `#8B7866` | 少量强调：链接、当前导航、标签、重点提示 |

- 派生中性微阶仅限于上述四色的透明度/亮度微调（如 `#EFEFEA` 表头底色、`#5A5B56` 次要正文、`#73746E` 元信息），禁止蓝紫渐变、荧光绿、大面积高饱和色块、玻璃拟态与装饰性满屏 SVG。
- 排版风格：出版物级留白、水平与垂直细分割线、清晰字号阶梯（Display → H1 → H2 → H3 → H4 → Body → Caption → Metadata）、不滥用圆角卡片。

---

## 3. 布局与阅读体验

- **全站最大宽度**：`1200px`
- **文章正文阅读宽度**：`740px - 780px`
- **桌面端长文结构**：左侧/主栏正文 + 右侧粘性文章目录（TOC）与元信息栏
- **移动端**：单栏布局 + 抽屉导航 + 折叠目录
- **动效规范**：仅在首页主标题与微交互中使用克制渐显，完整支持 `prefers-reduced-motion`。

---

## 4. 导航与信息架构

一级导航固定 6 项 + 右侧独立搜索入口：
1. 首页 `/`
2. 机场推荐 `/airport/`
3. 品牌档案 `/brands/`
4. 线路与协议 `/routes/`
5. 客户端教程 `/clients/`
6. 网络知识 `/knowledge/`

---

## 5. SEO / GEO / AEO 与索引策略

- **页面级元数据**：唯一 Title、独立 Description、唯一 H1、Canonical URL、面包屑、发布与更新时间。
- **结构化数据**：`Organization`、`WebSite`、`BreadcrumbList`、`Article` / `TechArticle`、`ItemList`、`CollectionPage`、`FAQPage`（仅在页面实际包含问答对时输出）。
- **环境索引控制**：通过 `PUBLIC_ALLOW_INDEXING` 控制，本地开发与 Cloudflare Preview 默认输出 `noindex, nofollow`，仅正式生产环境开启索引；草稿品牌页（`verificationStatus === 'draft'`）始终 `noindex` 且排除出 Sitemap。
- **双引擎提交**：支持 Google Search Console Sitemap 与 Bing Webmaster Tools / IndexNow（`scripts/indexnow/submit-indexnow.mjs`）。
