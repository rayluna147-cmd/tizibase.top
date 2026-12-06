export interface PlatformEntity {
  slug: string;
  name: string;
  displayName: string;
  aliases: string[];
  recommendedClients: { name: string; slug: string; role: string; free: boolean }[];
  directAnswer: string;
  architectureNotes: string[];
  setupSteps: string[];
  commonPitfalls: { title: string; detail: string }[];
  faqs: { q: string; a: string }[];
  lastUpdated: string;
}

export const PLATFORMS_DB: PlatformEntity[] = [
  {
    slug: 'windows',
    name: 'Windows',
    displayName: 'Windows 机场客户端与配置教程',
    aliases: ['Win10', 'Win11', 'PC 电脑机场'],
    recommendedClients: [
      { name: 'Clash Verge Rev', slug: 'clash-verge', role: '桌面首选主力（内置 Mihomo 内核，替代已停更 CFW）', free: true },
      { name: 'v2rayN', slug: 'v2rayn', role: '经典轻量备选（支持 Xray / sing-box 双核）', free: true },
      { name: 'sing-box', slug: 'sing-box', role: '极客与脚本自动化命令行方案', free: true },
    ],
    directAnswer: 'Windows 10 / 11 用户当前首选开源免费的 Clash Verge Rev（基于 Tauri 与 Mihomo 内核）或经典老牌 v2rayN。此前流行的 Clash for Windows 已于 2023 年 11 月永久停更删库，请勿再从第三方网站下载安装。',
    architectureNotes: [
      '现代 Windows 电脑绝大多数为 64 位（x64 / amd64）；搭载骁龙芯片的 Windows 笔记本需选择 arm64 版本。',
      '系统代理（HTTP/SOCKS5）主要接管浏览器流量；若需让终端（PowerShell/Git）、AI IDE（Cursor/VS Code）或 UWP 应用走代理，请安装服务模式并开启 TUN 虚拟网卡模式。',
    ],
    setupSteps: [
      '从官方 GitHub Releases 下载 Clash Verge Rev（x64-setup.exe）或 v2rayN 完整包。',
      '打开客户端，从机场后台复制对应的 Clash 或通用订阅链接并导入。',
      '将出站模式保持在“规则模式（Rule / 绕过大陆）”，开启系统代理。',
      '如需全应用接管，在 Clash Verge Rev 设置中安装服务模式后开启 TUN 模式。',
    ],
    commonPitfalls: [
      { title: '卸载旧客户端前未关闭系统代理', detail: '会导致卸载后所有网页无法打开，需进入 Windows 设置 -> 网络和 Internet -> 代理 -> 关闭手动代理服务器。' },
      { title: '与安全软件或其它 VPN 驱动冲突', detail: '开启 TUN 模式时请关闭其它加速器或公司 VPN，防止路由表相互覆盖。' },
    ],
    faqs: [
      { q: 'Windows 开启系统代理后，为什么 Git 或命令行还是超时？', a: '因为命令行工具默认不自动继承 Windows 系统代理，解决方法是开启客户端 TUN 模式，或在终端设置 `HTTP_PROXY` / `HTTPS_PROXY` 环境变量。' },
    ],
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'mac',
    name: 'Mac',
    displayName: 'Mac (macOS) 机场客户端与配置教程',
    aliases: ['macOS', 'MacBook', 'Apple Silicon M系列'],
    recommendedClients: [
      { name: 'Clash Verge Rev', slug: 'clash-verge', role: '开源免费首选，原生适配 Apple Silicon 与 Intel', free: true },
      { name: 'Stash', slug: 'stash', role: '苹果生态原生体验、完美兼容 Clash YAML 覆写', free: false },
      { name: 'sing-box', slug: 'sing-box', role: '外区 App Store 官方 SFM 或 Homebrew CLI', free: true },
    ],
    directAnswer: 'macOS 用户免费首选开源的 Clash Verge Rev，付费原生体验可选 Stash 或在 M 系列 Mac 上直接运行 iOS 版 Shadowrocket。下载安装包时务必区分 Apple Silicon（aarch64 / arm64）与 Intel（x64）架构。',
    architectureNotes: [
      'M1 / M2 / M3 / M4 芯片 Mac 请下载 `aarch64` 或 `arm64` 安装包；旧款 Intel Mac 下载 `x64` 安装包。',
      'macOS Gatekeeper 对未通过苹果公证的开源软件会提示“已损坏，无法打开”，核验官方 GitHub 来源后可通过终端移除隔离属性。',
    ],
    setupSteps: [
      '下载对应芯片架构的 Clash Verge Rev `.dmg` 文件并拖入“应用程序”。',
      '若首次打开被系统拦截，在终端确认路径后执行 `xattr -cr /Applications/Clash\\ Verge.app`（请确保安装包来自官方 Releases）。',
      '导入机场 Clash 订阅，开启系统代理；开发终端环境可开启 TUN 模式或在 `.zshrc` 配置快捷代理别名。',
    ],
    commonPitfalls: [
      { title: '混用芯片架构导致性能损耗或无法启动', detail: 'M 系列 Mac 应优先下载原生 arm64 版本，避免通过 Rosetta 转译。' },
      { title: 'macOS 休眠唤醒后短暂断流', detail: '开启 TUN 模式时若休眠唤醒后连接卡住，可重载内核或切换一次代理开关恢复。' },
    ],
    faqs: [
      { q: 'Mac 上免费开源客户端和付费软件差距大吗？', a: '核心转发稳定性取决于机场线路而非客户端是否收费。Clash Verge Rev 已完全满足绝大多数 macOS 用户的日常与开发需求；付费软件主要胜在原生 UI 与 iCloud 多端同步。' },
    ],
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'android',
    name: 'Android',
    displayName: 'Android（安卓）机场客户端与配置教程',
    aliases: ['安卓机场', 'Android 手机', '鸿蒙代理客户端'],
    recommendedClients: [
      { name: 'v2rayNG', slug: 'v2rayng', role: '经典开源、省电稳定、支持 Xray 全协议栈', free: true },
      { name: 'Clash Meta（Mihomo 内核）', slug: 'clash-meta', role: '使用 Clash Meta for Android 直接导入 Clash YAML 订阅', free: true },
      { name: 'sing-box', slug: 'sing-box', role: '官方 SFA，原生支持 sing-box JSON 与 Hysteria2', free: true },
    ],
    directAnswer: 'Android（安卓）平台客户端全部以开源免费为主，无需外区账号即可直接安装 APK。追求轻便省电首选 v2rayNG，习惯使用机场 Clash 策略组可选 Clash Meta for Android，使用 sing-box 订阅则选官方 SFA。',
    architectureNotes: [
      '主流现代安卓手机 CPU 架构均为 `arm64-v8a`，下载 Releases APK 时优先选择该架构包。',
      '安卓系统同一时刻仅允许一个应用占用系统 VPN 槽位，因此代理客户端与游戏加速器、公司 VPN 不能同时开启。',
    ],
    setupSteps: [
      '从对应开源项目的 GitHub Releases 下载官方 APK（如 `v2rayNG_arm64-v8a.apk`）。',
      '安装后打开应用，导入机场订阅链接并执行一次订阅更新。',
      '将路由模式设为“绕过局域网及大陆地址”，点击启动并同意系统 VPN 连接请求。',
      '进入手机系统设置，为客户端关闭电池省电限制并开启后台锁定，防止熄屏断连。',
    ],
    commonPitfalls: [
      { title: '国产定制 ROM 频繁杀后台', detail: '小米、华为、OPPO、vivo 等系统默认限制后台常驻，必须在电池管理中设为“无限制”并在最近任务中加锁。' },
      { title: '下载到搜索引擎劫持的篡改 APK', detail: '安卓 APK 切勿在非官方中文下载站获取，务必认准 GitHub 官方仓库。' },
    ],
    faqs: [
      { q: '安卓机场和 Android 机场有区别吗？', a: '完全没有区别，“安卓”即 Android 的中文音译，所有主流机场的订阅均同时兼容安卓与其它系统。' },
    ],
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'ios',
    name: 'iOS',
    displayName: 'iOS / iPhone 机场客户端与配置教程',
    aliases: ['iPhone 机场', 'iPad 代理', 'Apple TV 代理'],
    recommendedClients: [
      { name: 'Shadowrocket（小火箭）', slug: 'shadowrocket', role: '最经典轻量主力，协议覆盖最全、门槛最低', free: false },
      { name: 'Stash', slug: 'stash', role: '无缝兼容 Clash YAML 规则，支持 Apple TV', free: false },
      { name: 'Quantumult X', slug: 'quantumult-x', role: '面向进阶用户的分流、重写与脚本工具', free: false },
      { name: 'sing-box', slug: 'sing-box', role: '外区 App Store 免费开源方案', free: true },
    ],
    directAnswer: '由于中国大陆区 App Store 已下架全部代理类应用，iPhone / iPad 用户需先准备非国区 Apple ID（如美区、港区）在 App Store 下载客户端。日常主力首选 Shadowrocket（小火箭），习惯 Clash 规则可选 Stash，免费开源可选 sing-box。',
    architectureNotes: [
      '绝对不要在 iPhone 的“系统设置 -> iCloud”中登录来路不明的共享 Apple ID，以免触发设备锁机风险；切换账号仅限在 App Store 商店右上角头像内操作。',
      'iOS 系统对 Network Extension 进程有严格内存上限（约 50MB），因此不宜同时加载过于庞大的规则集。',
    ],
    setupSteps: [
      '仅在 App Store 内退出国区账号并登录自己的外区 Apple ID。',
      '购买并下载 Shadowrocket（或 Stash / sing-box），完成后即可切回原账号，不影响已下载应用正常使用。',
      '打开客户端导入机场订阅，将全局路由设置为“配置 / 规则模式”，授权 VPN 描述文件后启动。',
    ],
    commonPitfalls: [
      { title: '在国区商店下载到付费假冒小火箭', detail: '中国大陆区 App Store 不存在正版 Shadowrocket，任何同名软件均为仿冒。' },
      { title: '加载过重规则导致频繁闪退断流', detail: 'iOS 扩展进程内存受限，精简无用去广告规则可显著提升稳定性。' },
    ],
    faqs: [
      { q: 'iPhone 上有没有完全免费的机场客户端？', a: '有，sing-box（外区 App Store 免费）即可免费使用，但需要机场提供 sing-box 订阅或自行配置；若追求开箱即用，一次性付费约 $2.99 的 Shadowrocket 省心程度最高。' },
    ],
    lastUpdated: '2026-12-05',
  },
  {
    slug: 'linux',
    name: 'Linux',
    displayName: 'Linux 机场客户端与终端代理教程',
    aliases: ['Ubuntu', 'Debian', 'Arch Linux', 'liunx（常见拼写变体）'],
    recommendedClients: [
      { name: 'Clash Verge Rev', slug: 'clash-verge', role: 'Linux 桌面发行版图形界面主力（提供 deb / rpm / AppImage）', free: true },
      { name: 'sing-box', slug: 'sing-box', role: '无头服务器、WSL 与 systemd 守护进程首选', free: true },
      { name: 'Clash Meta（Mihomo 内核）', slug: 'clash-meta', role: '轻量级 CLI 内核 + Web 控制台管理', free: true },
      { name: 'v2rayN', slug: 'v2rayn', role: '支持 Linux 桌面端的跨平台 GUI 选择', free: true },
    ],
    directAnswer: 'Linux 桌面用户（Ubuntu / Fedora / Arch）可直接安装 Clash Verge Rev 图形客户端；无图形界面的服务器、WSL 或开发者环境则推荐使用 sing-box 或 Mihomo 二进制配合 systemd 守护进程运行，并按需配置环境变量或 TUN 透明代理。',
    architectureNotes: [
      '桌面环境（GNOME / KDE）可开启系统代理；终端工具（curl、git、apt、pip、docker）往往需要显式导出 `http_proxy` / `https_proxy` / `all_proxy`，或直接启用 TUN 模式接管全局三层流量。',
      '注：中文搜索中常见拼写误输入“liunx”，本站统一规范使用“Linux”并在本专题完整覆盖。',
    ],
    setupSteps: [
      '桌面版：从 Clash Verge Rev Releases 下载 `.deb`（Ubuntu/Debian）或 `.AppImage`，安装并导入机场订阅。',
      'CLI / 服务器版：安装 sing-box 或 Mihomo 二进制文件，将订阅保存为配置文件并注册为 systemd 服务。',
      '在 `~/.bashrc` 或 `~/.zshrc` 中添加快捷函数用于按需开启/关闭终端代理环境变量，或在拥有 root 权限时启用 TUN。',
    ],
    commonPitfalls: [
      { title: 'Docker 拉取镜像不走终端环境变量', detail: 'Docker daemon 独立于当前 Shell，需在 `/etc/systemd/system/docker.service.d/http-proxy.conf` 中单独配置代理或使用透明路由。' },
      { title: 'AppImage 无法启动（缺少 FUSE）', detail: 'Ubuntu 22.04+ 默认未预装 libfuse2，或优先直接安装 `.deb` 包更省心。' },
    ],
    faqs: [
      { q: 'Linux 无桌面服务器如何切换机场节点？', a: '使用 Mihomo 或 sing-box 启动外部控制 API（如 `127.0.0.1:9090`），通过 SSH 端口转发即可在本机浏览器打开 Web 面板可视化切换节点与测速。' },
    ],
    lastUpdated: '2026-12-05',
  },
];

export function getPlatformBySlug(slug: string): PlatformEntity | undefined {
  return PLATFORMS_DB.find((p) => p.slug === slug);
}
