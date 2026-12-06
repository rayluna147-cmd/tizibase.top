export interface ClientEntity {
  slug: string;
  name: string;
  aliases: string[];
  category: 'GUI客户端' | '核心内核' | '生态总览' | '历史归档';
  positioning: string;
  officialUrl: string;
  officialUrlNote: string;
  maintenanceStatus: '活跃维护' | '商业稳定维护' | '已永久停更（历史归档）' | '社区演进生态';
  platforms: ('Windows' | 'Mac' | 'Android' | 'iOS' | 'Linux')[];
  pricing: string;
  coreFeatures: string[];
  protocols: string[];
  configMethod: string;
  subscriptionCompatibility: string;
  installSteps: string[];
  usageSteps: string[];
  troubleshooting: { issue: string; solution: string }[];
  faqs: { q: string; a: string }[];
  alternatives: { name: string; slug: string; reason: string }[];
  summary: string;
  lastUpdated: string;
}

export const CLIENTS_DB: ClientEntity[] = [
  {
    slug: 'clash',
    name: 'Clash（生态总览）',
    aliases: ['Clash 规则体系', 'Clash YAML 生态'],
    category: '生态总览',
    positioning: '以规则分流（Rule-based）和 YAML 配置著称的代理生态体系。原版开源内核已于 2023 年 11 月停止维护并删库，当前由 Mihomo（原 Clash.Meta）及 Clash Verge Rev、Stash 等延续。',
    officialUrl: 'https://github.com/MetaCubeX/mihomo',
    officialUrlNote: '原版 Dreamacro/clash 已删库，当前主流活跃继承内核为 MetaCubeX/mihomo',
    maintenanceStatus: '社区演进生态',
    platforms: ['Windows', 'Mac', 'Android', 'iOS', 'Linux'],
    pricing: '开源内核免费，各端 GUI 免费或付费不等',
    coreFeatures: [
      '基于 YAML 的声明式代理与分流配置规范',
      '支持 Rule（规则）、Global（全局）、Direct（直连）三大模式',
      '支持策略组（URL-Test、Fallback、Select、Load-Balance）',
      'Fake-IP 与 Redir-Host DNS 解析体系',
    ],
    protocols: ['Shadowsocks', 'VMess', 'VLESS（需 Mihomo 内核）', 'Trojan', 'Hysteria2（需 Mihomo 内核）', 'TUIC'],
    configMethod: '订阅链接导入（自动拉取 YAML）或本地编辑 YAML 配置文件',
    subscriptionCompatibility: '绝大多数商业机场原生提供 Clash 订阅链接；新协议节点需使用 Mihomo 内核客户端解析。',
    installSteps: [
      '先明确自身设备系统：Windows/Mac/Linux 建议选择 Clash Verge Rev；iOS 可选 Stash 或 Shadowrocket；Android 可选 Clash Meta for Android。',
      '切勿从搜索引擎广告位或第三方不明下载站获取所谓“Clash 官网版”，避免捆绑木马。',
      '仅从对应开源项目的 GitHub Releases 或官方 App Store 下载。',
    ],
    usageSteps: [
      '从机场后台复制 Clash 专用订阅链接。',
      '在客户端的“订阅 / Profiles”中粘贴链接并拉取配置。',
      '选择“规则模式（Rule）”并开启系统代理或 TUN 虚拟网卡模式。',
    ],
    troubleshooting: [
      { issue: '旧版 Clash 客户端导入机场订阅报错', solution: '机场节点可能已升级至 VLESS Reality 或 Hysteria2，旧版原核无法解析，请迁移至内置 Mihomo 内核的 Clash Verge Rev。' },
      { issue: '开启代理后国内网站变慢', solution: '检查是否误切为“全局模式（Global）”，日常使用应保持“规则模式（Rule）”。' },
    ],
    faqs: [
      { q: '原版 Clash 停更后还能继续用 Clash 订阅吗？', a: '可以。Clash YAML 订阅格式已成为行业事实标准，只需更换为内置 Mihomo（原 Clash.Meta）内核的活跃客户端即可继续使用。' },
      { q: 'Clash、Clash Meta、Clash Verge 是同一个软件吗？', a: '不是。Clash Meta（现称 Mihomo）是底层命令行内核，Clash Verge Rev 是调用该内核的跨平台图形界面客户端。' },
    ],
    alternatives: [
      { name: 'Clash Verge Rev', slug: 'clash-verge', reason: '桌面端当前最主流的 Mihomo 图形客户端' },
      { name: 'sing-box', slug: 'sing-box', reason: '新一代跨平台通用代理平台' },
    ],
    summary: '厘清原版 Clash 删库后的生态演进、YAML 订阅标准与各平台活跃继承客户端。',
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'clash-verge',
    name: 'Clash Verge Rev',
    aliases: ['Clash Verge', 'Clash Verge Windows/Mac/Linux'],
    category: 'GUI客户端',
    positioning: '基于 Tauri（Rust）构建的跨平台现代化桌面代理客户端，原生内置并紧跟 Mihomo（原 Clash.Meta）内核，是 Clash for Windows 停更后的主力替代方案。',
    officialUrl: 'https://github.com/clash-verge-rev/clash-verge-rev',
    officialUrlNote: '官方 GitHub 开源仓库，下载前请核对 Releases 签名与发布者',
    maintenanceStatus: '活跃维护',
    platforms: ['Windows', 'Mac', 'Linux'],
    pricing: '开源免费（GPL-3.0）',
    coreFeatures: [
      'Rust + Tauri 架构，相比旧 Electron 客户端内存占用更低',
      '内置最新 Mihomo（Clash.Meta）内核，支持 VLESS/Hysteria2/TUIC',
      '支持系统代理与 TUN 虚拟网卡模式（Windows 支持服务模式）',
      '支持配置覆写（Merge / Script）与定时自动更新订阅',
    ],
    protocols: ['Shadowsocks', 'SS-2022', 'VMess', 'VLESS Reality', 'Trojan', 'Hysteria2', 'TUIC', 'WireGuard'],
    configMethod: '订阅 URL 导入、本地 YAML 导入、全局扩展脚本/覆写配置',
    subscriptionCompatibility: '原生兼容标准 Clash 及 Clash.Meta / Mihomo YAML 订阅。',
    installSteps: [
      '访问官方 GitHub Releases 页面，根据系统下载对应安装包（Windows 选 x64-setup.exe；Mac 区分 Apple Silicon arm64 与 Intel x64；Linux 可选 .deb/.rpm/AppImage）。',
      'macOS 首次打开若提示“已损坏”，需核验来源后在终端移除隔离属性或在隐私与安全性中放行。',
      'Windows 若需使用 TUN 模式，需在设置中安装并启用“服务模式（Service Mode）”。',
    ],
    usageSteps: [
      '打开“订阅（Profiles）”页，粘贴机场提供的 Clash 订阅地址并点击导入。',
      '选中导入后的配置文件使其高亮生效，进入“代理（Proxies）”选择节点或自动测速组。',
      '在“设置（Settings）”中开启“系统代理”；若需接管终端、AI IDE 或游戏流量，请开启“TUN 模式”。',
    ],
    troubleshooting: [
      { issue: 'Windows 开启 TUN 模式无反应或自动关闭', solution: '检查是否已安装“服务模式（Service Mode）”，并确保没有与其它 VPN/虚拟网卡驱动冲突。' },
      { issue: '订阅拉取提示 timeout 或证书错误', solution: '确认本地系统时间准确，必要时在导入选项中尝试勾选使用代理拉取或检查订阅域名是否被本地 DNS 污染。' },
    ],
    faqs: [
      { q: 'Clash Verge 和 Clash Verge Rev 有什么区别？', a: '原版 Clash Verge 仓库曾于 2023 年底归档，Clash Verge Rev 是社区接力维护的延续版本，目前持续高频迭代并默认搭载 Mihomo 内核。' },
      { q: 'Clash Verge Rev 支持手机端吗？', a: '不支持。它专注于 Windows、macOS、Linux 桌面端；手机端可对应选择 Shadowrocket / Stash（iOS）或 v2rayNG / Clash Meta for Android（Android）。' },
    ],
    alternatives: [
      { name: 'v2rayN', slug: 'v2rayn', reason: '支持 Xray 与 sing-box 双核的经典桌面客户端' },
      { name: 'Stash', slug: 'stash', reason: '苹果生态原生兼容 Clash 配置的商业客户端' },
    ],
    summary: '当前 Windows / macOS / Linux 桌面端最活跃的 Clash 生态图形客户端，内置 Mihomo 内核。',
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'clash-meta',
    name: 'Clash Meta（Mihomo 内核）',
    aliases: ['Mihomo', 'Clash.Meta', 'MetaCubeX'],
    category: '核心内核',
    positioning: '由 MetaCubeX 团队维护的开源代理核心引擎（命令行内核），原名 Clash.Meta，现正式更名为 Mihomo。它本身不含图形界面，是众多现代 Clash 客户端的底层发动机。',
    officialUrl: 'https://github.com/MetaCubeX/mihomo',
    officialUrlNote: 'MetaCubeX 官方核心仓库',
    maintenanceStatus: '活跃维护',
    platforms: ['Windows', 'Mac', 'Android', 'Linux'],
    pricing: '开源免费（GPL-3.0）',
    coreFeatures: [
      '补齐原版 Clash 缺失的现代协议栈（VLESS、Reality、Hysteria2、TUIC、SS-2022）',
      '支持 Geosite / GeoIP 规则集与 Rule-Providers 远程规则热更新',
      '支持 Sniffer 域名嗅探、Fake-IP 优化与 TUN 透明代理',
      '适合作为软路由（OpenWrt）、Linux 服务器守护进程或桌面 GUI 后端核心',
    ],
    protocols: ['Shadowsocks', 'SS-2022', 'VMess', 'VLESS + Reality', 'Trojan', 'Hysteria / Hysteria2', 'TUIC', 'WireGuard', 'AnyTLS'],
    configMethod: '标准 YAML 配置文件（config.yaml）+ RESTful API 面板控制（如 Metacubexd / Yacd）',
    subscriptionCompatibility: '完全兼容原版 Clash 订阅并向下扩展新协议字段，是当前商业机场最常适配的核心规范之一。',
    installSteps: [
      '普通桌面用户无需单独下载 Mihomo 二进制文件，直接安装内置 Mihomo 的 Clash Verge Rev 即可。',
      'Linux 服务器或软路由用户可从 MetaCubeX/mihomo Releases 下载对应 CPU 架构（amd64/arm64）的二进制文件。',
      '赋予执行权限并通过 systemd 配置为后台常驻服务。',
    ],
    usageSteps: [
      '将机场订阅保存为 config.yaml 并校验语法。',
      '通过 `mihomo -d /etc/mihomo` 启动内核进程。',
      '在浏览器打开 Web 控制台（external-controller）进行节点切换与连接监控。',
    ],
    troubleshooting: [
      { issue: 'YAML 字段在旧内核报错但在 Mihomo 正常', solution: '确认 GUI 客户端内核设置已切换至 Mihomo（Clash.Meta）而非历史残留的原版内核。' },
      { issue: 'Linux 端内存占用偏高', solution: '启用 Geodata 按需加载或切换至轻量级 MRS 二进制规则集（rule-set）。' },
    ],
    faqs: [
      { q: '为什么机场后台写的“Clash Meta 订阅”和“Mihomo 订阅”是一回事？', a: '因为 Clash.Meta 在 2023 年底更名为 Mihomo，两者指向同一套 MetaCubeX 内核规范。' },
      { q: '新手需要直接下载 Mihomo 吗？', a: '不需要。新手直接下载 Clash Verge Rev（桌面）或 Clash Meta for Android（安卓）即可获得完整的图形界面与内置 Mihomo 内核。' },
    ],
    alternatives: [
      { name: 'sing-box', slug: 'sing-box', reason: '另一大活跃的 Go 语言通用代理核心平台' },
      { name: 'Clash Verge Rev', slug: 'clash-verge', reason: '面向桌面用户的 Mihomo 图形前端' },
    ],
    summary: 'MetaCubeX 维护的现代代理内核引擎（原 Clash.Meta），支撑 Hysteria2、VLESS Reality 等新一代协议。',
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'clash-for-windows',
    name: 'Clash for Windows（已停更）',
    aliases: ['CFW', 'Clash for Windows'],
    category: '历史归档',
    positioning: '曾是 Windows 平台最普及的 Electron 架构 Clash 图形客户端，原作者已于 2023 年 11 月宣布永久停止维护并删除官方 GitHub 仓库。本页面仅作历史资料归档与安全迁移指南。',
    officialUrl: 'https://github.com/clash-verge-rev/clash-verge-rev',
    officialUrlNote: '原仓库 Fndroid/clash_for_windows_pkg 已永久删除，此处指向官方推荐的活跃替代方案 Clash Verge Rev',
    maintenanceStatus: '已永久停更（历史归档）',
    platforms: ['Windows', 'Mac', 'Linux'],
    pricing: '历史免费闭源软件（已停止分发）',
    coreFeatures: [
      '曾提供易用的 Windows 图形界面、TAP/TUN 模式与 Parsers 配置覆写',
      '当前已无官方下载渠道、无安全补丁、无新协议更新',
      '网络上流传的所谓“CFW 2025/2026 新版”多为篡改包或仿冒钓鱼站，存在严重安全风险',
    ],
    protocols: ['仅支持历史原版内核协议（SS / VMess / Trojan 等），原生不支持现代 VLESS Reality / Hysteria2'],
    configMethod: '历史 Clash YAML 订阅（已不建议继续在新环境部署）',
    subscriptionCompatibility: '随着商业机场普遍启用 Hysteria2、SS-2022 与 VLESS Reality，旧版 CFW 经常出现解析失败或缺失节点。',
    installSteps: [
      '请勿再从任何第三方网盘或搜索引擎下载站安装 Clash for Windows。',
      '若本机仍有旧版 CFW，建议先关闭“系统代理”和“开机自启”，再执行卸载。',
      '迁移至开源活跃维护的 Clash Verge Rev 或 v2rayN。',
    ],
    usageSteps: [
      '从原 CFW 的 Profiles 目录或机场后台找回原始订阅链接。',
      '在 Clash Verge Rev 中重新导入订阅链接即可完成平滑迁移。',
      '若此前编写过自定义 Parsers，可按 Mihomo 语法迁移至全局扩展覆写配置。',
    ],
    troubleshooting: [
      { issue: '卸载 CFW 后电脑无法上网', solution: '卸载前未关闭系统代理导致 Windows 残留 127.0.0.1:7890 代理设置，进入“系统设置 -> 网络和 Internet -> 代理”手动关闭即可恢复。' },
      { issue: '旧版 CFW 导入新机场订阅后节点为空', solution: '原版内核无法解析机场下发的新协议节点，更换为 Clash Verge Rev 即可解决。' },
    ],
    faqs: [
      { q: '我电脑里以前装的 Clash for Windows 还能继续用吗？', a: '虽然在旧协议订阅下短期可能仍能运行，但因长期缺乏安全漏洞修复且无法支持新协议，强烈建议尽快迁移到 Clash Verge Rev。' },
      { q: '搜索引擎排在前面的“Clash for Windows 官网”可信吗？', a: '不可信。原作者已彻底删库停更，目前所有标榜“CFW 官网”或“中文官方最新汉化版”的站点均非官方渠道，切勿下载。' },
    ],
    alternatives: [
      { name: 'Clash Verge Rev', slug: 'clash-verge', reason: '体验最接近 CFW 且内置最新 Mihomo 内核的开源平替' },
      { name: 'v2rayN', slug: 'v2rayn', reason: '轻量稳定的 Windows 老牌开源代理客户端' },
    ],
    summary: '明确记录 Clash for Windows 于 2023 年 11 月永久停更删库的现状，并提供安全卸载与迁移路径。',
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'shadowrocket',
    name: 'Shadowrocket（小火箭）',
    aliases: ['小火箭', 'Shadowrocket iOS'],
    category: 'GUI客户端',
    positioning: 'iOS 与 iPadOS 平台普及度最高的轻量级商业代理客户端，协议支持全面、上手门槛低、资源占用克制，需通过非中国大陆区 App Store 付费购买。',
    officialUrl: 'https://apps.apple.com/us/app/shadowrocket/id932747118',
    officialUrlNote: '苹果美区 App Store 官方商店页（开发者 Shadow Launch Technology Limited）',
    maintenanceStatus: '商业稳定维护',
    platforms: ['iOS', 'Mac'],
    pricing: '付费买断（App Store 约 $2.99，具体以商店实价为准）',
    coreFeatures: [
      '支持近乎全部主流与前沿代理协议（SS、VMess、VLESS、Trojan、Hysteria2、TUIC、WireGuard）',
      '支持订阅链接自动更新、二维码扫码导入与机场一键导入',
      '内置“配置（分流）”、“代理（全局）”、“直连”切换与基础去广告模块',
      '可在 Apple Silicon（M 系列）Mac 上直接运行 iOS 版本',
    ],
    protocols: ['Shadowsocks', 'SS-2022', 'VMess', 'VLESS Reality', 'Trojan', 'Hysteria2', 'TUIC', 'WireGuard'],
    configMethod: '订阅 URL、节点 URI、二维码扫描、远程分流配置（.conf）',
    subscriptionCompatibility: '几乎 100% 的商业机场均原生提供通用/小火箭订阅链接。',
    installSteps: [
      '准备一个安全可靠的非中国大陆区 Apple ID（如美区、港区），避免在手机“设置 -> iCloud”登录陌生共享账号，仅在 App Store 商店内登录下载。',
      '在 App Store 搜索“Shadowrocket”，认准开发者与正版图标付费购买下载。',
      '首次开启连接时，在 iOS 弹窗中点击“允许”以添加 VPN 配置并验证面容/密码。',
    ],
    usageSteps: [
      '点击右上角“+”，类型选择“Subscribe（订阅）”，粘贴机场订阅地址并保存。',
      '在“全局路由”中选择“配置（Config）”以启用国内直连、海外代理分流。',
      '点击“连通性测试”选择延迟低且稳定的节点，打开顶部总开关。',
    ],
    troubleshooting: [
      { issue: '小火箭测速有数值但 Safari 打不开海外网页', solution: '检查“全局路由”是否误选为“直连”，或前往“设置 -> 订阅 -> 打开时更新”刷新失效节点。' },
      { issue: '下载到同名盗版软件', solution: '国区 App Store 不存在正版 Shadowrocket，任何国区同名应用均为仿冒，请核对官方商店 ID 932747118。' },
    ],
    faqs: [
      { q: '为什么大家常把小火箭机场和 Shadowrocket 机场混在一起搜？', a: '“小火箭”是 Shadowrocket 图标的中文俗称，两者指同一款 iOS 客户端。机场本身不绑定单一软件，支持通用订阅的机场基本都支持小火箭。' },
      { q: '买一次 Shadowrocket 可以在多台苹果设备上用吗？', a: '只要使用同一购买账号在 App Store 登录，即可在自己的 iPhone、iPad 与 M 系列 Mac 上下载使用。' },
    ],
    alternatives: [
      { name: 'Stash', slug: 'stash', reason: '原生兼容 Clash YAML 规则的 iOS/macOS 客户端' },
      { name: 'Quantumult X', slug: 'quantumult-x', reason: '适合深度脚本、MITM 与精细分流的进阶工具' },
    ],
    summary: 'iOS 平台最经典、协议兼容性最广的轻量付费代理客户端，适合绝大多数苹果手机用户。',
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'quantumult-x',
    name: 'Quantumult X（圈X）',
    aliases: ['圈X', 'QX', 'QuantumultX'],
    category: 'GUI客户端',
    positioning: '面向进阶与极客用户的苹果生态网络调试与代理工具，以高度自由的分流策略、HTTP 重写（Rewrite）、MITM 流量分析及 JavaScript 脚本扩展能力闻名。',
    officialUrl: 'https://apps.apple.com/us/app/quantumult-x/id1443988620',
    officialUrlNote: '苹果外区 App Store 官方商店页（开发者 Cross Utility）',
    maintenanceStatus: '商业稳定维护',
    platforms: ['iOS', 'Mac'],
    pricing: '付费买断（App Store 约 $7.99，具体以商店实价为准）',
    coreFeatures: [
      '强大的分流规则与策略组可视化管理',
      '支持 HTTP/HTTPS Rewrite（重写）、MITM 解密与去广告脚本',
      '支持定时任务（Task）与自定义 JavaScript 网络脚本',
      '精致的原生 iOS 界面与精细流量统计',
    ],
    protocols: ['Shadowsocks', 'VMess', 'Trojan', 'HTTP/SOCKS5（部分前沿协议支持进度慢于 sing-box / 小火箭）'],
    configMethod: '独立 INI 风格配置文件（分流/重写/节点订阅分块管理）',
    subscriptionCompatibility: '主流机场大多支持 Quantumult X 订阅格式，但部分仅提供 Hysteria2 / VLESS Reality 的新机场需核对当前版本兼容性。',
    installSteps: [
      '使用外区 Apple ID 在 App Store 购买并下载正版 Quantumult X。',
      '在右下角风车图标进入设置，准备机场提供的 Quantumult X 专用订阅链接。',
      '如需使用重写去广告功能，需按需导入可信社区规则集并谨慎管理 MITM 证书。',
    ],
    usageSteps: [
      '进入“节点 -> 节点资源”，添加机场的 QX 订阅并更新。',
      '在“分流 -> 分流引用”中配置国内直连与流媒体/AI 策略组。',
      '返回主界面，长按右下角图标切换至“分流模式”后开启右上角开关。',
    ],
    troubleshooting: [
      { issue: '导入机场订阅后部分节点不显示', solution: '检查机场是否下发了 QX 暂不支持的协议类型，或在机场后台选择 Quantumult X 专用订阅入口。' },
      { issue: '开启 MITM 后部分金融类 App 报错', solution: 'MITM 证书不应拦截银行或高敏感应用域名，请仅对明确白名单主机名开启解密。' },
    ],
    faqs: [
      { q: '新手应该选 Shadowrocket 还是 Quantumult X？', a: '如果只是日常稳定访问网页、流媒体与 AI，Shadowrocket 门槛更低、协议更新更快；若需要精细重写、抓包调试与脚本扩展，再考虑 Quantumult X。' },
    ],
    alternatives: [
      { name: 'Shadowrocket（小火箭）', slug: 'shadowrocket', reason: '更轻便、新协议跟进更快的 iOS 主力' },
      { name: 'Stash', slug: 'stash', reason: '无缝同步桌面端 Clash YAML 配置' },
    ],
    summary: '主打分流策略、HTTP 重写与脚本扩展能力的进阶 iOS/macOS 网络代理工具。',
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'stash',
    name: 'Stash',
    aliases: ['Stash iOS', 'Stash Mac', '苹果端 Clash'],
    category: 'GUI客户端',
    positioning: '深度兼容 Clash Premium / Mihomo 规则体系的苹果全生态商业客户端，支持 iOS、iPadOS、macOS 与 tvOS（Apple TV），适合希望桌面与手机共用同一套 Clash 规则的用户。',
    officialUrl: 'https://stash.wiki/',
    officialUrlNote: 'Stash 官方文档站（App Store 商店需外区购买）',
    maintenanceStatus: '商业稳定维护',
    platforms: ['iOS', 'Mac'],
    pricing: '付费买断（iOS 与 macOS 版本按商店说明分开或独立计费）',
    coreFeatures: [
      '原生解析 Clash YAML 配置文件，无缝复用机场 Clash 订阅',
      '支持覆写（Override）机制，无需手动修改远程订阅文件即可叠加自定义规则',
      '支持 Apple TV（tvOS）代理部署，方便客厅大屏流媒体环境',
      '提供清晰的实时流量看板、DNS 查询日志与延迟测速',
    ],
    protocols: ['Shadowsocks', 'SS-2022', 'VMess', 'VLESS', 'Trojan', 'Hysteria2', 'TUIC', 'WireGuard'],
    configMethod: '直接导入机场 Clash YAML 订阅 + 自定义覆写（Override）',
    subscriptionCompatibility: '与 Clash 订阅高度兼容，对多端统一体验非常友好。',
    installSteps: [
      '使用非国区 Apple ID 在 App Store 购买并下载 Stash。',
      '打开应用并授予系统 VPN 网络扩展权限。',
    ],
    usageSteps: [
      '在“配置文件”中点击“从 URL 下载”，粘贴机场的 Clash 订阅链接。',
      '点击配置文件名称激活，并在“策略组”中选择所需地区或自动测速组。',
      '开启主界面启动开关，默认按“规则模式”运行。',
    ],
    troubleshooting: [
      { issue: '导入通用 Base64 订阅提示格式无效', solution: 'Stash 需要的是 Clash YAML 格式订阅，请从机场后台复制“Clash 订阅链接”而非通用 V2Ray 订阅。' },
    ],
    faqs: [
      { q: 'Stash 和 Shadowrocket 如何抉择？', a: '如果你电脑端使用 Clash Verge Rev 且熟悉 Clash YAML 与覆写规则，Stash 能实现最一致的多端体验；若偏好最简配置与最低购买成本，可选 Shadowrocket。' },
    ],
    alternatives: [
      { name: 'Shadowrocket（小火箭）', slug: 'shadowrocket', reason: '价格更低、通用订阅兼容性极佳' },
      { name: 'Clash Verge Rev', slug: 'clash-verge', reason: '开源免费的 macOS 桌面端 Clash 客户端' },
    ],
    summary: '原生兼容 Clash YAML 规则与覆写体系的 iOS / macOS / Apple TV 商业客户端。',
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'v2rayn',
    name: 'v2rayN',
    aliases: ['V2RayN', '2dust v2rayN'],
    category: 'GUI客户端',
    positioning: '由开发者 2dust 维护的经典开源代理图形客户端，长期作为 Windows 端最稳定的 V2Ray/Xray 前端，新版本已扩展支持 Linux 与 macOS，并可灵活切换 Xray-core 与 sing-box 双内核。',
    officialUrl: 'https://github.com/2dust/v2rayN',
    officialUrlNote: '开发者 2dust 官方 GitHub 仓库',
    maintenanceStatus: '活跃维护',
    platforms: ['Windows', 'Mac', 'Linux'],
    pricing: '开源免费（GPL-3.0）',
    coreFeatures: [
      '支持 Xray-core、sing-box 等多内核自由切换与独立升级',
      '对 VLESS + XTLS-Reality、VMess、Trojan、Hysteria2 支持极佳',
      '内置路由规则集管理、真连接延迟测速与批量测速',
      '支持系统代理与 TUN 虚拟网卡模式（需管理员权限）',
    ],
    protocols: ['VMess', 'VLESS + Reality', 'Shadowsocks', 'Trojan', 'Hysteria2', 'TUIC', 'WireGuard'],
    configMethod: '订阅分组管理、剪贴板批量导入节点 URI、自定义路由规则',
    subscriptionCompatibility: '原生支持通用 Base64/V2Ray 订阅与主流机场订阅，也支持部分 Clash/sing-box 订阅解析。',
    installSteps: [
      '从 GitHub `2dust/v2rayN` Releases 下载对应平台包含核心的完整压缩包（如 `v2rayN-windows-64-SelfContained.zip`）。',
      '解压至无中文路径的目录，运行主程序。',
    ],
    usageSteps: [
      '点击顶部“订阅分组 -> 订阅分组设置 -> 添加”，填入别名与机场订阅链接。',
      '点击“订阅分组 -> 更新全部订阅（不通过代理 / 通过代理）”。',
      '选中节点按 Enter 设为活动服务器，底部状态栏将系统代理设为“自动配置系统代理”，路由选“绕过大陆”。',
    ],
    troubleshooting: [
      { issue: 'Windows 启动报错缺少 .NET 运行时', solution: '下载带 `SelfContained` 后缀的独立版压缩包，或安装对应版本的 .NET Desktop Runtime。' },
      { issue: '开启 TUN 模式后断网', solution: '请以管理员身份运行 v2rayN，并确保核心已切换至支持 TUN 的 sing-box 或新版配置。' },
    ],
    faqs: [
      { q: 'v2rayN 和 Clash Verge Rev 该选哪一个？', a: '如果你主要使用机场的 Clash YAML 订阅并习惯策略组分流，优先选 Clash Verge Rev；如果你常用 VLESS Reality 自建节点、通用订阅或偏好极致轻量的单表管理，v2rayN 是极佳选择。' },
    ],
    alternatives: [
      { name: 'Clash Verge Rev', slug: 'clash-verge', reason: '对机场 Clash 策略组支持最直观的桌面客户端' },
      { name: 'sing-box', slug: 'sing-box', reason: '面向开发者与轻量化脚本场景的底层通用平台' },
    ],
    summary: '由 2dust 维护的经典开源桌面客户端，支持 Xray 与 sing-box 多内核与完整现代协议栈。',
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'v2rayng',
    name: 'v2rayNG',
    aliases: ['V2RayNG', '2dust v2rayNG', '安卓 v2ray'],
    category: 'GUI客户端',
    positioning: '同样由 2dust 维护的 Android 端经典开源代理客户端，界面简洁、省电稳定、无广告，支持 Xray-core 全协议栈及分应用代理，是安卓平台最稳健的开源主力之一。',
    officialUrl: 'https://github.com/2dust/v2rayNG',
    officialUrlNote: '开发者 2dust 官方 GitHub 仓库与 Google Play 官方页',
    maintenanceStatus: '活跃维护',
    platforms: ['Android'],
    pricing: '开源免费（GPL-3.0）',
    coreFeatures: [
      '轻量开源、后台功耗控制优秀，适配主流 Android 与鸿蒙设备',
      '完整支持 VLESS Reality、VMess、Trojan、Shadowsocks、Hysteria2 等协议',
      '支持精细的“分应用代理”（白名单/绕过模式）',
      '支持一键真连接测速与绕过局域网及中国大陆地址',
    ],
    protocols: ['VMess', 'VLESS + Reality', 'Shadowsocks', 'Trojan', 'Hysteria2', 'WireGuard'],
    configMethod: '订阅分组 URL、二维码扫描、剪贴板节点导入',
    subscriptionCompatibility: '兼容通用 V2Ray / Base64 订阅与主流机场订阅；若机场仅提供 Clash YAML，建议使用机场提供的通用订阅入口。',
    installSteps: [
      '前往 GitHub `2dust/v2rayNG` Releases，现代安卓手机通常下载 `arm64-v8a` 版本 APK（不确定架构可选 `universal` 通用包）。',
      '安装完成后，建议在手机系统的“电池优化”中将其设为“无限制”并允许后台锁定，避免国产 ROM 杀后台。',
    ],
    usageSteps: [
      '打开左上角菜单进入“订阅分组设置”，点击右上角“+”添加机场订阅链接。',
      '返回主界面，点击右上角三点菜单选择“更新订阅”。',
      '在设置中将预定义规则设为“绕过局域网及大陆地址”，选择可用节点后点击右下角启动按钮。',
    ],
    troubleshooting: [
      { issue: '锁屏几分钟后代理自动断开', solution: '属于国产安卓 ROM 激进省电机制导致，请在系统电池管理中关闭省电优化并开启“允许后台高耗电”与“自启动”。' },
      { issue: '部分国内 App 变慢或无法定位', solution: '在 v2rayNG 设置中启用“分应用代理”并勾选“绕过模式”，将国内高频 App 或网银 App 排除在代理之外。' },
    ],
    faqs: [
      { q: '安卓端下载哪个 APK 版本？', a: '2019 年之后发布的主流安卓手机基本都是 64 位 ARM 架构，下载文件名含 `arm64-v8a` 的版本体积更小、运行效率最高。' },
    ],
    alternatives: [
      { name: 'sing-box', slug: 'sing-box', reason: '原生支持 sing-box JSON 订阅与多协议的安卓新一代工具' },
      { name: 'Clash Meta（Mihomo 内核）', slug: 'clash-meta', reason: '需要安卓端直接使用 Clash YAML 策略组时可选 Clash Meta for Android' },
    ],
    summary: '安卓端最经典、省电且开源免费的 Xray 协议栈客户端，适合追求稳定的 Android 用户。',
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'sing-box',
    name: 'sing-box',
    aliases: ['SagerNet sing-box', 'SFI / SFA / SFM'],
    category: '核心内核',
    positioning: '由 SagerNet 团队开发的下一代通用代理平台（Universal Proxy Platform），采用 Go 语言编写，既可作为高性能 CLI/服务器内核运行，也提供官方 iOS、Android 与 macOS 图形客户端。',
    officialUrl: 'https://github.com/SagerNet/sing-box',
    officialUrlNote: 'SagerNet 官方 GitHub 仓库与官方文档站 sing-box.sagernet.org',
    maintenanceStatus: '活跃维护',
    platforms: ['Windows', 'Mac', 'Android', 'iOS', 'Linux'],
    pricing: '开源免费（GPL-3.0）',
    coreFeatures: [
      '统一、高性能、低内存占用的现代化多协议核心架构',
      '第一时间原生支持 Hysteria2、TUIC、ShadowTLS、VLESS Reality 等新协议',
      '结构化 JSON 配置规范与高性能二进制 SRS 规则集（rule-set）',
      '官方提供 SFI（iOS）、SFA（Android）、SFM（macOS）与 Linux 守护进程',
    ],
    protocols: ['Shadowsocks', 'SS-2022', 'VMess', 'VLESS + Reality', 'Trojan', 'Hysteria / Hysteria2', 'TUIC', 'ShadowTLS', 'WireGuard'],
    configMethod: '结构化 JSON 配置文件（config.json）或远程 sing-box 订阅 URL',
    subscriptionCompatibility: '越来越多现代机场已原生提供 sing-box 订阅链接；若机场仅提供 Clash 订阅，需通过可靠后端转换或使用 Clash Verge Rev。',
    installSteps: [
      'Linux / 服务器用户可通过官方发行版包管理器或 Releases 二进制安装，并配合 systemd 运行。',
      'Android 用户可从 `SagerNet/sing-box` Releases 获取 SFA（sing-box for Android）APK。',
      'iOS / macOS 用户可通过外区 App Store 搜索官方免费的 sing-box VT。',
    ],
    usageSteps: [
      '从支持 sing-box 格式的机场获取远程配置链接，在 Profiles 中新建 Remote 配置并启用自动更新。',
      'Linux 端使用 `sing-box check -c config.json` 校验语法后，以 `sing-box run -c config.json` 启动。',
      '配合 TUN 入站实现系统级透明代理与终端流量接管。',
    ],
    troubleshooting: [
      { issue: '升级 sing-box 大版本后旧配置报错', solution: 'sing-box 迭代节奏快，部分旧字段（如 legacy geoip/geosite）已逐步迁移为 rule-set，请核对官方 Migration 文档或更新机场订阅。' },
    ],
    faqs: [
      { q: 'sing-box 是协议还是客户端？', a: 'sing-box 不是某一种加密协议，而是通用代理核心与客户端平台，它能统一驱动 Shadowsocks、VLESS、Trojan、Hysteria2 等多种协议。' },
    ],
    alternatives: [
      { name: 'Clash Meta（Mihomo 内核）', slug: 'clash-meta', reason: '如果手头机场全部只提供 Clash YAML 订阅，Mihomo 生态兼容性更直接' },
      { name: 'v2rayN', slug: 'v2rayn', reason: '在 Windows 桌面端通过图形界面轻松调用 sing-box 内核' },
    ],
    summary: 'SagerNet 打造的下一代全平台通用代理核心，性能强劲、新协议支持最快，正成为机场新标准。',
    lastUpdated: '2026-12-05',
  },
];

export function getClientBySlug(slug: string): ClientEntity | undefined {
  return CLIENTS_DB.find((c) => c.slug === slug);
}
