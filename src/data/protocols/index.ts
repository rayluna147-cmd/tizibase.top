export interface ProtocolEntity {
  slug: string;
  name: string;
  fullName: string;
  entityType: '传输协议' | '协议族' | '通用代理平台';
  status: '主流活跃' | '历史淘汰（不推荐）' | '现代演进';
  encryptionModel: string;
  antiDetection: string;
  performanceOverhead: string;
  typicalUseCase: string;
  directAnswer: string;
  pros: string[];
  cons: string[];
  airportUsage: string;
  clientSupport: string[];
  lastUpdated: string;
}

export const PROTOCOLS_DB: ProtocolEntity[] = [
  {
    slug: 'ss',
    name: 'SS 协议',
    fullName: 'Shadowsocks / Shadowsocks-2022',
    entityType: '传输协议',
    status: '主流活跃',
    encryptionModel: 'AEAD 对称加密（如 AES-256-GCM、ChaCha20-Poly1305）及新一代 SS-2022',
    antiDetection: '直连公网易被特征识别；配合 IEPL/IPLC 专线或国内隧道中转时无需担心过墙特征',
    performanceOverhead: '极低（CPU 占用小、手机端省电、吞吐量高）',
    typicalUseCase: 'IEPL / IPLC 专线机场与 BGP 中转机场的主力底层协议',
    directAnswer: 'Shadowsocks（SS）是轻量、低延迟的经典代理协议。在专线（IEPL/IPLC）与优质隧道中转机场中，由于不直接裸连过墙，SS 凭借极低的加密开销和高吞吐效率依然是商业机场最常用的协议之一。',
    pros: ['加密开销极低、延迟表现优异', '移动端续航友好、软路由吞吐高', '全平台客户端几乎 100% 兼容'],
    cons: ['无伪装裸连公网极易遭到封锁', '旧版无 AEAD 加密已被淘汰，需认准 AEAD 或 SS-2022'],
    airportUsage: '绝大多数中高端 BGP 中转与 IEPL/IPLC 专线机场将其作为核心协议使用。',
    clientSupport: ['Clash Verge Rev', 'Mihomo', 'Shadowrocket', 'Stash', 'v2rayN', 'v2rayNG', 'sing-box'],
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'ssr',
    name: 'SSR 协议',
    fullName: 'ShadowsocksR',
    entityType: '传输协议',
    status: '历史淘汰（不推荐）',
    encryptionModel: '基于早期 SS 扩展的自定义协议插件（Protocol）与混淆插件（Obfs）',
    antiDetection: '历史上曾用于对抗早期 QoS 与流量识别，现已被现代检测体系充分识别',
    performanceOverhead: '较低，但存在老旧加密套件安全隐患',
    typicalUseCase: '仅少量历史老机场为兼容旧设备保留，新采购与自建均不推荐',
    directAnswer: 'ShadowsocksR（SSR）是早期针对 Shadowsocks 的二次开发分支，原作者多年前已停止维护。当前主流现代客户端正逐步弱化对 SSR 的支持，且其安全与抗封锁能力均已落后，建议优先迁移至 SS-AEAD、Trojan 或 VLESS/VMess。',
    pros: ['在早期网络环境中曾具备一定历史价值'],
    cons: ['项目已长期停止维护，无安全更新', '主流现代内核（如 sing-box）逐步弃用', '安全强度与抗阻断能力落后于现代协议'],
    airportUsage: '新建机场已基本不再采用 SSR，仅极少数老牌服务为兼容老旧客户端保留。',
    clientSupport: ['Shadowrocket（兼容）', '部分旧版客户端（现代新内核支持度下降）'],
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'v2ray',
    name: 'V2Ray 协议',
    fullName: 'Project V（VMess / VLESS / XTLS-Reality）',
    entityType: '协议族',
    status: '主流活跃',
    encryptionModel: 'VMess 依赖系统时间同步的动态 ID 认证；VLESS 轻量化无冗余加密，常搭配 TLS 或 Reality',
    antiDetection: '强（配合 WebSocket+TLS、gRPC 或 XTLS-Reality 伪装成常规 HTTPS 流量）',
    performanceOverhead: '中等（VMess 略高；VLESS + Reality 在 Xray 下性能显著改善）',
    typicalUseCase: '直连机场、中转机场及对伪装能力有较高要求的自建节点',
    directAnswer: '“V2Ray 协议”在中文语境中通常指 Project V 及其衍生 Xray 生态下的 VMess 与 VLESS 协议。VMess 强依赖本机时间精度（误差需在 90 秒内），而新一代 VLESS + Reality 无需自备域名即可复用真实大站 TLS 特征，是当前直连抗阻断的主流方案。',
    pros: ['传输层组合灵活（TCP/WS/gRPC/Reality）', 'VLESS + Reality 抗封锁能力突出', '支持多路复用与精细化路由'],
    cons: ['VMess 对系统时钟同步极为敏感', '多层封装（如 WS+TLS）在弱网下会增加握手延迟', '术语易与客户端名称混淆'],
    airportUsage: '广泛应用于中转机场与直连优化机场，尤其是需要绕过复杂审查或复用 CDN 的场景。',
    clientSupport: ['v2rayN', 'v2rayNG', 'Clash Verge Rev (Mihomo)', 'Shadowrocket', 'Stash', 'sing-box'],
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'trojan',
    name: 'Trojan 协议',
    fullName: 'Trojan / Trojan-Go',
    entityType: '传输协议',
    status: '主流活跃',
    encryptionModel: '直接复用了标准 HTTPS 的 TLS 1.2 / 1.3 加密通道，通过明文哈希密码鉴权',
    antiDetection: '较强（443 端口标准 HTTPS 流量，非授权请求自动回落至真实网页）',
    performanceOverhead: '较低（避免双重加密，握手后传输效率接近原生 HTTPS）',
    typicalUseCase: '商业机场主力协议之一，适合对兼容性与稳定度要求均衡的场景',
    directAnswer: 'Trojan 的核心思路不是发明新加密，而是“完全伪装成标准 HTTPS 网站”。它将代理流量直接承载于标准 TLS 通道上，未通过鉴权的探测会被透明回落到正常网站，因此兼顾了传输效率与隐蔽性。',
    pros: ['避免二次加密，吞吐与延迟表现均衡', '客户端生态极其成熟，全平台开箱即用', '在商业中转/专线机场中稳定性高'],
    cons: ['服务端必须配置真实域名与有效 TLS 证书', '直连公网时需注意 TLS 指纹与端口特征维护'],
    airportUsage: '与 Shadowsocks 并列为当前商业机场部署率最高的稳定协议之一。',
    clientSupport: ['Clash Verge Rev', 'Shadowrocket', 'Quantumult X', 'Stash', 'v2rayN', 'v2rayNG', 'sing-box'],
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'sing-box',
    name: 'sing-box（含 Hysteria2 / TUIC）',
    fullName: 'sing-box Universal Proxy Platform',
    entityType: '通用代理平台',
    status: '现代演进',
    encryptionModel: '非单一协议，而是统一支持 SS-2022、VLESS Reality、Trojan 及基于 QUIC/UDP 的 Hysteria2 / TUIC',
    antiDetection: '取决于所选底层协议（如 Reality / ShadowTLS / QUIC 伪装）',
    performanceOverhead: '极低（Go 语言重构，内存占用和并发处理表现优秀）',
    typicalUseCase: '支持新一代机场 sing-box 订阅、高丢包直连环境（Hysteria2）及跨平台统一配置',
    directAnswer: 'sing-box 本身不是一种加密协议，而是新一代全平台通用代理内核与标准配置生态。随着越来越多机场引入 Hysteria2、TUIC 等基于 UDP/QUIC 的高速抗丢包协议，支持 sing-box 订阅正成为现代机场的重要标志。',
    pros: ['一站式兼容传统与前沿全部主流协议', '原生支持 Hysteria2/TUIC，显著改善弱网高丢包速度', '配置结构清晰，性能与内存控制极佳'],
    cons: ['JSON 配置对纯新手不如 Clash GUI 直观', 'UDP 协议（如 Hy2）在部分运营商晚高峰可能遭遇 UDP QoS 限速'],
    airportUsage: '新兴与技术向机场已广泛提供原生 sing-box 订阅格式，作为 Clash 之外的第二大标准。',
    clientSupport: ['sing-box (SFI/SFA/SFM/CLI)', 'v2rayN（可选内核）', 'Clash Verge Rev（Mihomo 同等支持 Hy2/TUIC）', 'Shadowrocket'],
    lastUpdated: '2026-12-05',
  },
];

export function getProtocolBySlug(slug: string): ProtocolEntity | undefined {
  return PROTOCOLS_DB.find((p) => p.slug === slug);
}
