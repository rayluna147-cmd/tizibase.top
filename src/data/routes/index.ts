export interface RouteEntity {
  slug: string;
  name: string;
  enName: string;
  pathDiagram: string;
  crossesGFW: string;
  peakPerformance: string;
  costTier: string;
  directAnswer: string;
  technicalPrinciple: string;
  pros: string[];
  cons: string[];
  bestFor: string;
  pitfalls: string[];
  lastUpdated: string;
}

export interface IpEntity {
  slug: string;
  name: string;
  enName: string;
  asnType: string;
  unlockAbility: string;
  riskControlLevel: string;
  costTier: string;
  directAnswer: string;
  technicalPrinciple: string;
  pros: string[];
  cons: string[];
  bestFor: string;
  airportReality: string;
  lastUpdated: string;
}

export const ROUTES_DB: RouteEntity[] = [
  {
    slug: 'relay',
    name: '中转机场（公网隧道中转）',
    enName: 'Public Tunnel Relay',
    pathDiagram: '用户本地宽带 → 国内中转入口服务器 → 加密隧道（经公网出口） → 海外落地服务器 → 目标网站',
    crossesGFW: '经由国内中转机至海外落地机之间过公网出口',
    peakPerformance: '良好至优秀（取决于国内入口质量与海外线路带宽余量）',
    costTier: '中等（主流性价比区间）',
    directAnswer: '中转机场通过在境内机房部署入口服务器，先就近承接用户流量，再经加密隧道转发至海外落地节点。它有效缓解了家庭宽带直连海外的跨网丢包与单 IP 易封问题，是目前平衡价格与稳定性的主流技术路线。',
    technicalPrinciple: '相比普通直连，机房级服务器在国际出口优先级和路由优化上明显优于民用家宽；同时海外落地 IP 不直接暴露给终端用户，降低了落地机被批量封锁的概率。',
    pros: ['相比直连大幅降低丢包率与连接失败率', '价格明显低于纯 IEPL/IPLC 专线', '海外落地选择灵活，便于搭配流媒体与 AI 解锁节点'],
    cons: ['中转至海外段仍经过公网，晚高峰或特殊时期可能出现波动', '单线入口对跨运营商（如移动连电信入口）体验不均'],
    bestFor: '日常检索、4K 流媒体观看、AI 工具使用与追求稳定性价比的大多数用户。',
    pitfalls: ['警惕超售严重的廉价中转，晚高峰带宽打满后体验同样会断崖式下跌', '注意区分单线中转与多线 BGP 中转'],
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'bgp',
    name: 'BGP 机场（多线 BGP 中转与三网优化）',
    enName: 'Multi-homed BGP Relay',
    pathDiagram: '电信 / 联通 / 移动用户 → 国内多线 BGP 智能选路入口 → 优化链路 → 海外落地服务器',
    crossesGFW: '公网隧道或结合运营商优化链路（如 CN2 GIA / AS9929 / CMIN2）',
    peakPerformance: '优秀（自动匹配本地运营商最优路径，减少跨网绕路）',
    costTier: '中偏高（当前综合性价比最优档位）',
    directAnswer: 'BGP 机场是中转机场的进阶形态，通过边界网关协议（BGP）将电信、联通、移动等多条骨干网融合到同一入口 IP。无论用户使用哪家宽带，系统都会自动分配低延迟路径，显著改善跨网卡顿。',
    technicalPrinciple: 'BGP（Border Gateway Protocol）负责在不同自治系统（AS）之间交换路由信息。多线 BGP 机房可在某条运营商链路拥塞或故障时快速切换路由，实现“三网就近接入 + 冗余容灾”。',
    pros: ['电信、联通、移动用户均能获得均衡低延迟', '具备多线路故障自动切换与容灾能力', '综合体验与月付价格平衡度最佳'],
    cons: ['入口带宽成本高于单线中转，低价超售款容易在晚高峰降速', '极端敏感时期抗干扰能力仍略逊于纯物理专线'],
    bestFor: '家庭多运营商切换、手机 5G + 家庭宽带混用、需要全天候稳定体验的主力用户。',
    pitfalls: ['部分商家仅接入“伪 BGP”或单线穿透，建议优先按月试用并在 20:30-23:00 实测本地运营商表现'],
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'direct',
    name: '直连机场（普通直连与优化直连）',
    enName: 'Direct Connection',
    pathDiagram: '用户本地宽带 → 直接穿越公网国际出口 → 海外服务器 → 目标网站',
    crossesGFW: '全程直接过公网国际出口',
    peakPerformance: '波动较大（普通 163/4837 直连晚高峰易丢包；CN2 GIA/CMIN2 优化直连表现较好但成本高）',
    costTier: '最低（普通直连）至中等（三网优化直连）',
    directAnswer: '直连机场不经过国内中转服务器，终端设备直接连接海外节点。普通直连成本极低，但晚高峰极易遭遇国际出口拥塞、高丢包与 IP 阻断，通常仅适合作为低预算应急备用；若采用 CN2 GIA、AS9929 或 CMIN2 优化回程直连，则稳定性会明显提升。',
    technicalPrinciple: '数据从本地 ISP 直接发往海外机房。由于省去了国内中转带宽费，运营成本最低，但对加密伪装协议（如 VLESS Reality、Hysteria2）依赖度极高。',
    pros: ['价格门槛最低，适合作为容灾备用梯子', '部分搭配 Hysteria2 的直连节点在突发下载速度上表现亮眼', '三网优化直连（CN2 GIA/9929/CMIN2）延迟低且架构简单'],
    cons: ['普通直连在晚高峰 20:00-23:30 经常卡顿、断流甚至彻底失联', '节点 IP 易受阻断，需要频繁更换或更新订阅'],
    bestFor: '预算极有限的轻度检索用户，或作为主力专线之外的第二备用方案。',
    pitfalls: ['不要指望几元/月的纯直连机场在晚高峰稳定看 4K 或进行视频会议'],
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'iplc',
    name: 'IPLC 国际私有专线',
    enName: 'International Private Leased Circuit',
    pathDiagram: '用户本地宽带 → 国内合规专线入口 → 物理级点对点国际内网电路 → 海外落地节点',
    crossesGFW: '不经过公网国际防火墙审查（走端到端私有内网电路）',
    peakPerformance: '极佳（低延迟、极低抖动、几乎不丢包）',
    costTier: '高（带宽单价最昂贵）',
    directAnswer: 'IPLC（国际私有租用线路）是点对点的物理/电路级跨境专线，数据包在运营商私有内网中直达海外，不经过公网国际出口审查。因此它具备极低延迟、极高晚高峰稳定性与极强抗干扰能力，但带宽成本昂贵，套餐定价通常较高或限制流量。',
    technicalPrinciple: '基于 SDH/OTN 等底层电路技术建立端到端独占带宽通道，路径固定（例如深港、沪日、京德），物理距离决定传输延迟下限。',
    pros: ['晚高峰与敏感时期均能保持极高可用率', '物理级最短路径，延迟与抖动极低', '无需复杂混淆协议，SS 等轻量协议即可跑满效率'],
    cons: ['带宽成本高昂，月付售价贵或流量额度较小', '市面存在大量以普通中转冒充 IPLC 的虚假宣传'],
    bestFor: '跨国远程办公、实时视频会议、低延迟联机游戏与对网络连续性有硬性要求的用户。',
    pitfalls: ['极低价却宣称“全节点不限流量 IPLC”的套餐基本不符合基础带宽成本逻辑，务必谨慎甄别'],
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'iepl',
    name: 'IEPL 国际以太网专线',
    enName: 'International Ethernet Private Line',
    pathDiagram: '用户本地宽带 → 国内多线入口 → 基于以太网 VLAN 的跨境内网专线 → 海外落地节点',
    crossesGFW: '不经过公网国际防火墙审查（走跨境以太网私有专线）',
    peakPerformance: '极佳（与 IPLC 接近，晚高峰与特殊时期表现稳健）',
    costTier: '中高至高（略低于传统纯 IPLC，是当前高端机场主力）',
    directAnswer: 'IEPL（国际以太网专线）是 IPLC 在以太网架构上的演进版本，同样走内网专线传输、不经过公网出口审查。由于支持更灵活的 VLAN 带宽划分与弹性扩容，IEPL 成本略低于传统电路级 IPLC，是目前绝大多数中高端专线机场实际采用的核心技术。',
    technicalPrinciple: '在 MPLS/以太网底层上提供二层透明点对点或多点专线连接，兼顾了私有内网的高稳定性与现代数据中心的高带宽扩展性。',
    pros: ['同样具备不过公网出口、晚高峰稳健、低丢包的核心优势', '带宽扩展更灵活，综合性价比高于传统纯 IPLC', '是目前高端商业机场最成熟可靠的专线方案'],
    cons: ['价格仍高于普通 BGP 公网中转', '若单一专线运营商光缆维护，缺少多入口备份的机场仍会短暂中断'],
    bestFor: '追求长期极致稳定、重度 AI/开发者工作流、流媒体 4K/8K 与跨境商务办公用户。',
    pitfalls: ['注意核查专线节点是否附带高流量倍率（如 2x/3x），计算真实每 GB 成本'],
    lastUpdated: '2026-12-05',
  },
];

export const IPS_DB: IpEntity[] = [
  {
    slug: 'native',
    name: '原生 IP（Native IP）',
    enName: 'Native / Local IP',
    asnType: '通常仍属机房（Datacenter）段，但 IP 注册归属地与服务器物理机房所在国家/地区一致',
    unlockAbility: '优秀（主流流媒体 Netflix、Disney+、YouTube 地区识别准确）',
    riskControlLevel: '中等（优于广播 IP，但严苛电商/金融风控仍可识别其机房属性）',
    costTier: '中等（中高端机场常见配置）',
    directAnswer: '原生 IP 是指 IP 地址在区域互联网注册机构（如 ARIN、APNIC、RIPE）的注册国家与服务器实际所在的物理机房国家完全一致的 IP；与之相对的是“广播 IP”（例如将美国 IP 广播到香港机房使用）。原生 IP 在流媒体解锁与地区识别上明显优于广播 IP。',
    technicalPrinciple: '判断是否为原生 IP 的核心在于 WHOIS 注册国家与机房地理位置是否一致，以及目标平台 GeoIP 数据库是否将其判定为本地有效段。',
    pros: ['高概率解锁当地 Netflix 非自制剧、Disney+、Abema 等流媒体', '机房带宽充裕，兼顾高速下载与较低延迟', '相比家宽/住宅 IP 成本可控，主流机场可规模化部署'],
    cons: ['本质多数仍为数据中心（IDC）IP，面对跨境电商、高敏感账号注册时仍可能触发风控', '商业机场为多人共享 IP，若同节点用户滥用仍会被连带限流'],
    bestFor: '流媒体追剧、常规 ChatGPT/Gemini 访问、跨区内容浏览。',
    airportReality: '优质机场通常会明确标注“原生节点”或通过 DNS 解锁辅助实现流媒体兼容，选购前需留意是否为共享 IP。',
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'home',
    name: '家宽 IP（家庭宽带 / ISP IP）',
    enName: 'Home Broadband / ISP IP',
    asnType: '由当地民用宽带运营商（ISP，如 Comcast、AT&T、NTT、中华电信）分配给家庭用户的地址段',
    unlockAbility: '极佳（几乎被所有流媒体、AI 与风控系统视为真实本土家庭用户）',
    riskControlLevel: '极低（平台信任度最高）',
    costTier: '高（资源稀缺、上行带宽有限）',
    directAnswer: '家宽 IP（家庭宽带 IP）是由海外本地电信运营商直接分配给普通家庭用户的宽带 IP，在中文语境下通常与“住宅 IP”指代同一类高纯净度资源。它极难触发 AI、TikTok 或跨境电商风控，但受限于民用宽带成本，传统按流量计费的便宜机场极少提供真正的独享家宽。',
    technicalPrinciple: '目标风控系统通过查询 ASN（自治系统编号）与 IP 类型库（如 IPInfo、MaxMind）识别该 IP 归属 ISP 而非 Hosting/Datacenter，从而赋予更高的信任权重。',
    pros: ['对 Claude、ChatGPT、TikTok、PayPal、亚马逊等高风控平台兼容性极佳', '极少出现反复 Cloudflare 人机验证或无故封号'],
    cons: ['真实家宽带宽较小、价格昂贵，不适合大流量刷 4K 视频', '商业机场即便宣称“家宽落地”，多为共享带宽或双 ISP 机房段，需理性辨别'],
    bestFor: '跨境电商运营、TikTok 账号维护、重度 Claude/OpenAI 防风控办公。',
    airportReality: '传统机场以大带宽共享机房 IP 为主；若需真独享静态家宽，通常需要单独采购专业 ISP/住宅代理或前置链式代理（机场中转 + 独享家宽落地）。',
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'residential',
    name: '住宅 IP（Residential IP）',
    enName: 'Residential Proxy IP',
    asnType: '真实家庭宽带设备或 ISP 住宅地址池（分为动态轮换住宅与静态住宅/双 ISP）',
    unlockAbility: '极佳（与家宽 IP 同源，纯净度取决于是否独享）',
    riskControlLevel: '极低（独享静态住宅最低；共享动态池存在历史污染风险）',
    costTier: '高（按 GB 高价计费或按单个静态 IP 月付）',
    directAnswer: '住宅 IP 即英文 Residential IP 的直译，与“家宽 IP”核心属性一致，均代表由电信运营商分配给民用住宅的网络地址。在实际业务中，住宅 IP 进一步分为“动态住宅（定期/按请求切换 IP）”与“静态住宅（固定不变的 ISP IP）”。',
    technicalPrinciple: '通过真实 ISP 归属认证绕过数据中心 IP 黑名单。在风控评分体系（如 IPQS、Scamalytics）中，未受滥用的独享住宅 IP 风险分显著低于机房段。',
    pros: ['高度模拟真实海外本土居民网络环境', '支持按国家甚至城市粒度精准定位'],
    cons: ['按流量计费极其昂贵，完全不适合日常看视频与大文件下载', '劣质廉价动态住宅池可能混杂大量被滥用的黑名单 IP'],
    bestFor: '海外社媒矩阵、跨境电商店铺隔离、海外问卷/金融与 AI 高风控场景。',
    airportReality: '日常上网选择普通机场即可；涉及强风控业务时，常见高阶用法是“机场作为前置加速链路 + 独立购买的静态住宅 Socks5 作为最终落地”。',
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'static',
    name: '静态 IP（Static IP）',
    enName: 'Static / Dedicated IP',
    asnType: '可为静态机房 IP 或静态住宅 IP，核心特征在于“IP 地址长期固定不变”',
    unlockAbility: '取决于 IP 本身是机房段还是住宅段',
    riskControlLevel: '低至中（因不频繁跳变，显著减少异地登录风控）',
    costTier: '中至高（独享静态 IP 通常按个/月单独计费）',
    directAnswer: '静态 IP 指每次连接都保持完全一致、不会随重连或节点轮换而变化的固定 IP 地址。它解决了跨境店铺、企业白名单、远程开发及 AI 账号因频繁切换地区和 IP 引发的异常登录风控问题。',
    technicalPrinciple: '静态（Static）与动态（Dynamic）描述的是“IP 变更周期”，而原生/住宅描述的是“IP 归属属性”，两者属于正交维度，可组合成“静态机房 IP”或“静态住宅 IP”。',
    pros: ['网络身份稳定，避免频繁异地登录触发二次验证或封禁', '便于配置企业防火墙、数据库或服务器 IP 白名单'],
    cons: ['如果固定 IP 不幸被目标平台拉黑，无法像普通机场那样一键换节点，只能申请更换 IP', '独享静态 IP 成本明显高于共享机场节点'],
    bestFor: '亚马逊/独立站店铺管理、固定企业白名单办公、长期稳定养号。',
    airportReality: '绝大多数机场节点为“多用户共享固定入口/落地”，若需“单人独享静态 IP”，需向具备专线独享业务的服务商或住宅代理商单独定制。',
    lastUpdated: '2026-12-05',
  },
];

export function getRouteBySlug(slug: string): RouteEntity | undefined {
  return ROUTES_DB.find((r) => r.slug === slug);
}

export function getIpBySlug(slug: string): IpEntity | undefined {
  return IPS_DB.find((i) => i.slug === slug);
}
