export interface NavItem {
  label: string;
  href: string;
  description?: string;
  children?: { label: string; href: string; note?: string }[];
}

export const SITE_CONFIG = {
  name: '梯子基地',
  enName: 'TIZI BASE',
  tagline: 'Network Knowledge & Airport Guide',
  domain: 'https://tizibase.top',
  locale: 'zh-CN',
  defaultTitle: '机场推荐｜2026稳定机场、性价比机场与选择指南 - 梯子基地',
  defaultDescription:
    '2026机场推荐指南，整理梯子基地 6 家机场品牌评测、套餐价格、中转/BGP/IEPL/IPLC线路类型、流量规则与客户端兼容信息，涵盖 Clash、小火箭、Windows、Mac、Android 及 Linux 客户端，帮助用户了解稳定机场与性价比机场的选择标准与使用场景。',
  defaultOgImage: '/images/og-cover.svg',
  featuredBrandLimit: 6,
  editorialEmail: 'editorial@tizibase.top',
  lastUpdated: '2026-12-05',
} as const;

export const PRIMARY_NAV: NavItem[] = [
  {
    label: '首页',
    href: '/',
  },
  {
    label: '机场推荐',
    href: '/airport/',
    children: [
      { label: '机场推荐总览', href: '/airport/recommend/' },
      { label: '梯子推荐指南', href: '/ladder/recommend/' },
      { label: '机场排名与排行榜', href: '/airport/ranking/' },
      { label: '机场横向对比', href: '/airport/compare/' },
      { label: '性价比机场', href: '/airport/value/' },
      { label: '便宜机场与避坑', href: '/airport/cheap/' },
      { label: '晚高峰稳定机场', href: '/airport/stable/' },
      { label: '机场选择指南', href: '/airport/selection-guide/' },
      { label: '深度评测专栏', href: '/reviews/' },
    ],
  },
  {
    label: '品牌档案',
    href: '/brands/',
    children: [
      { label: '全部品牌档案', href: '/brands/' },
      { label: '品牌横向对比', href: '/airport/compare/' },
      { label: '品牌评测方法', href: '/about/testing-methodology/' },
      { label: '商业推广披露', href: '/about/affiliate-disclosure/' },
    ],
  },
  {
    label: '线路与协议',
    href: '/routes/',
    children: [
      { label: '中转机场与中转线路', href: '/routes/relay/' },
      { label: 'BGP机场与三网优化', href: '/routes/bgp/' },
      { label: '直连机场与直连线路', href: '/routes/direct/' },
      { label: 'IPLC 国际私有专线', href: '/routes/iplc/' },
      { label: 'IEPL 国际以太网专线', href: '/routes/iepl/' },
      { label: '原生 IP 专题', href: '/ip/native/' },
      { label: '家宽 IP 专题', href: '/ip/home/' },
      { label: '住宅 IP 专题', href: '/ip/residential/' },
      { label: '静态 IP 专题', href: '/ip/static/' },
      { label: 'SS (Shadowsocks) 协议', href: '/protocol/ss/' },
      { label: 'SSR (ShadowsocksR) 协议', href: '/protocol/ssr/' },
      { label: 'V2Ray (VMess / VLESS)', href: '/protocol/v2ray/' },
      { label: 'Trojan 协议', href: '/protocol/trojan/' },
      { label: 'sing-box 内核平台', href: '/protocol/sing-box/' },
      { label: '代理协议横向对比', href: '/protocol/compare/' },
    ],
  },
  {
    label: '客户端教程',
    href: '/clients/',
    children: [
      { label: '全部客户端百科', href: '/clients/' },
      { label: 'Clash 生态总览', href: '/clients/clash/' },
      { label: 'Clash Verge Rev', href: '/clients/clash-verge/' },
      { label: 'Clash Meta (Mihomo)', href: '/clients/clash-meta/' },
      { label: 'Clash for Windows（已停更）', href: '/clients/clash-for-windows/' },
      { label: 'Shadowrocket（小火箭）', href: '/clients/shadowrocket/' },
      { label: 'Quantumult X', href: '/clients/quantumult-x/' },
      { label: 'Stash', href: '/clients/stash/' },
      { label: 'v2rayN', href: '/clients/v2rayn/' },
      { label: 'v2rayNG', href: '/clients/v2rayng/' },
      { label: 'sing-box 客户端', href: '/clients/sing-box/' },
    ],
  },
  {
    label: '网络知识',
    href: '/knowledge/',
    children: [
      { label: 'Windows 客户端教程', href: '/platform/windows/' },
      { label: 'Mac (macOS) 教程', href: '/platform/mac/' },
      { label: 'Android（安卓）教程', href: '/platform/android/' },
      { label: 'iOS / iPhone 教程', href: '/platform/ios/' },
      { label: 'Linux 客户端教程', href: '/platform/linux/' },
      { label: '订阅与知识库', href: '/knowledge/' },
      { label: '实用指南中心', href: '/guides/' },
      { label: '故障排查中心', href: '/troubleshooting/' },
      { label: '新手常见问题 FAQ', href: '/faq/' },
      { label: '网络工具与实验室', href: '/lab/' },
    ],
  },
];

export const FOOTER_LINKS = {
  about: [
    { label: '关于本站', href: '/about/' },
    { label: '编辑原则', href: '/about/editorial-policy/' },
    { label: '评测方法与测速标准', href: '/about/testing-methodology/' },
    { label: '商业推广披露', href: '/about/affiliate-disclosure/' },
  ],
  topics: [
    { label: '机场推荐总览', href: '/airport/recommend/' },
    { label: '梯子推荐指南', href: '/ladder/recommend/' },
    { label: '机场品牌档案库', href: '/brands/' },
    { label: '线路与 IP 技术', href: '/routes/' },
    { label: '代理协议百科', href: '/protocol/compare/' },
    { label: '全平台客户端库', href: '/clients/' },
  ],
  resources: [
    { label: '全站检索', href: '/search/' },
    { label: '故障诊断中心', href: '/troubleshooting/' },
    { label: '新手常见问题', href: '/faq/' },
    { label: '网站地图 (XML)', href: '/sitemap-index.xml' },
    { label: 'RSS 订阅', href: '/rss.xml' },
  ],
};

export const HERO_HOT_KEYWORDS = [
  { label: '机场推荐', href: '/airport/recommend/' },
  { label: '梯子推荐', href: '/ladder/recommend/' },
  { label: '性价比机场', href: '/airport/value/' },
  { label: 'BGP中转', href: '/routes/bgp/' },
  { label: 'IEPL专线', href: '/routes/iepl/' },
  { label: '原生IP与家宽', href: '/ip/native/' },
  { label: 'Clash Verge Rev', href: '/clients/clash-verge/' },
  { label: '小火箭 Shadowrocket', href: '/clients/shadowrocket/' },
  { label: 'sing-box', href: '/clients/sing-box/' },
  { label: 'AI访问与流媒体', href: '/knowledge/ai-access-guide/' },
];
