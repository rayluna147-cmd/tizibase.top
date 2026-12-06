---
title: "Android 代理部署深度专论：VpnService 架构、客户端选型、国产 ROM 保活与蜂窝漫游排错"
updatedAt: "2026-12-05"
readingTime: "约 22 分钟"
---

## 五、Android `VpnService` 单槽位架构与底层流量接管机制

在桌面操作系统（Windows、macOS、Linux）中，代理软件既可以通过修改环境变量或系统 HTTP/SOCKS5 代理端口接管浏览器流量，也可以在获得管理员权限后创建虚拟网卡并直接操作底层防火墙路由表。但在移动端的 Android 生态里，出于沙盒安全与多应用隔离原则，普通应用在未获取 Root 权限的前提下**绝对无权修改内核 `iptables`/`nftables` 规则，也无法强制全局应用遵守系统 HTTP 代理设置**（Android Wi-Fi 设置中的代理字段仅作为建议参数，大量原生 App 与底层 SDK 会直接忽略）。

因此，几乎所有主流 Android 代理客户端——无论是 [v2rayNG](/clients/v2rayng/)、Clash Meta for Android（CMFA）还是 sing-box for Android（SFA）——其流量接管能力都建立在 Android 官方提供的标准虚拟专用网络沙盒接口 **`android.net.VpnService`** 之上。深刻理解这套架构的边界、互斥特性与潜在副作用，是解决 Android 端一切断流、耗电与冲突问题的基石。

### 5.1 非 Root 沙盒下的三层数据流水线与防回环机制

当用户在手机上点击“连接”并授权系统弹出的“网络连接请求（钥匙图标）”时，Android 内核并不会真的把流量交给某个远端传统 VPN 服务器，而是会在本机创建一块名为 `tun0` 的三层（L3）虚拟网卡，并将该网卡的文件描述符（`tunFd`）移交给代理客户端进程。随后，手机上所有未被排除的应用程序流量都会走过如下三层流水线：

```text
[手机应用程序: Chrome / YouTube / Telegram / 银行 App / 微信]
        │
        ├─▶ 若包名在“绕过列表”中 (VpnService.Builder.addDisallowedApplication)
        │       └─▶ Android 内核路由表直接放行至物理 5G / Wi-Fi 网卡
        │           (零内存拷贝、零代理损耗、保留真实本地源 IP)
        │
        └─▶ 未被绕过的 App (默认命中主 VPN 路由表 0.0.0.0/0 & ::/0)
                ▼
[Android 内核 TUN 虚拟网卡 (tun0, MTU 1500/9000, 返回文件描述符 tunFd)]
        │
        ▼ (原始 L3 IPv4/IPv6 数据包: TCP / UDP / ICMP)
[用户态协议栈转换层 (hev-socks5-tunnel / gVisor netstack / system stack)]
        │  ├── 解析 L3 IP 包并重组为 L4 TCP/UDP 连接流
        │  └── 拦截 53 端口 DNS 查询并送入内置 DNS 引擎 (Fake-IP 或 Redir-Host)
        ▼
[代理核心路由引擎 (Xray-core / Mihomo / sing-box)]
        │  ├── 流量嗅探 (Sniffing: 提取 TLS ClientHello SNI / HTTP Host / QUIC)
        │  ├── 规则匹配 (geosite / geoip / MRS / SRS 二进制规则集)
        │  │      ├─▶ 命中 DIRECT -> 调用 VpnService.protect(socketFd) 绕过 tun0
        │  │      │                  直连物理网卡 (国内直连, 防止路由死循环)
        │  │      └─▶ 命中 PROXY  -> 调用 VpnService.protect(socketFd) 绕过 tun0
        │  │                         封装为 VLESS Reality / Trojan / Hysteria2
        │  └── 经由物理 5G / Wi-Fi 网卡发送至海外代理节点
```

在这条流水线中，有两个极易被忽视却决定性能与稳定性的底层细节：

1. **套接字保护防回环（`VpnService.protect(fd)`）**：代理核心自身无论是向远端节点建立加密隧道，还是将命中 `DIRECT` 规则的国内请求直接发出，其底层的 Socket 都必须经由 JNI 回调 Android 系统的 `protect()` 方法。被标记保护的套接字会被内核强制绑定至底层物理接口（如 `wlan0` 或 `rmnet_data0`），从而跳过 `tun0` 虚拟网卡。一旦某个客户端在多网卡切换时遗漏了 `protect()` 或绑定的底层网络句柄失效，数据包就会在 `tun0` 中无限循环打转，瞬间引发 CPU 满载、机身发烫与彻底断网。
2. **协议栈实现差异直接决定续航**：早期的 Android 代理工具多采用纯 Java 或未优化的 Go `gVisor` 用户态协议栈处理 `tunFd`，在高码率 4K 视频播放或大文件下载时会频繁触发垃圾回收（GC）与上下文切换，导致显著掉电。现代版本中，v2rayNG 引入了纯 C 编写的 `hev-socks5-tunnel`，而 Mihomo 与 sing-box 则提供了 `system` 与 `mixed`（TCP 走 system、UDP 走 gVisor）协议栈选项，在维持高吞吐量的同时大幅压低了后台内存与功耗开销。

### 5.2 单一 VPN 槽位互斥机制与多工具共存方案

Android 系统出于路由安全与避免环路的硬性规定，**在同一个用户空间（User Profile）内，任何时刻只允许一个基于 `VpnService` 的应用处于活跃运行状态**。这一“单槽位互斥”特性是新手最常踩坑的来源之一。

典型冲突场景包括：
- **本地广告拦截/抓包工具抢占**：例如 AdGuard for Android（本地 VPN 模式）、Blokada、NetGuard 防火墙、Reqable/HttpCanary 抓包工具。只要你开启了其中任意一个，Android 系统会立刻静默回调当前代理客户端的 `onRevoke()` 接口，销毁代理的 `tun0` 网卡，钥匙图标无缝切换给后者，导致外网访问瞬间中断。
- **企业办公 VPN 冲突**：连接公司内网的 Cisco AnyConnect、FortiClient、EasyConnect、WireGuard 或 Tailscale 客户端同样占用唯一的 `VpnService` 槽位。

针对单槽位互斥，工程上成熟且免 Root 的共存思路有三条：
1. **以代理核心内置规则替代本地去广告 VPN**：在 Mihomo（CMFA）或 sing-box（SFA）中直接加载 AdGuard / Reject 域名规则集（如 `geosite:category-ads-all` 或社区维护的 `.mrs`/`.srs` 去广告规则），彻底卸载独立的本地 VPN 去广告软件。
2. **利用上游链式代理整合 WireGuard / Tailscale**：如果既需要连接公司/家庭内网 WireGuard，又需要访问海外代理，在 sing-box 或 Mihomo 中可直接将 WireGuard 配置为一个独立的出站（Outbound），通过内网网段规则（如 `10.0.0.0/8`、`100.64.0.0/10`）将内网流量分流至 WireGuard 出站，其余流量走机场或自建节点，在一个 `VpnService` 槽位内完成全部路由编排。
3. **借助 Android 工作资料（Work Profile）实现双槽位隔离**：Android 原生支持通过 Island、Shelter 等工具激活独立的“工作资料”沙盒。主空间与工作资料各自拥有独立的 `VpnService` 槽位，可将企业办公 App 与公司 VPN 隔离在工作资料中，主空间继续运行个人代理客户端，两者互不干扰。

### 5.3 “始终开启的 VPN”与“阻止未经 VPN 的连接”隐藏风险

在 Android 系统的 `设置 -> 网络和互联网 -> VPN` 页面中，点击代理客户端右侧的齿轮图标，可以看到两个系统级开关：**始终开启的 VPN（Always-on VPN）**与**阻止未经 VPN 的连接（Block connections without VPN，俗称 Kill Switch）**。

| 系统开关选项 | 底层行为机制 | 适用场景 | 潜在副作用与排错警示 |
| :--- | :--- | :--- | :--- |
| **始终开启的 VPN** | 开机自启代理服务，或在进程异常崩溃后由系统尝试重新拉起 `VpnService` | 希望重启手机后无需手动开启代理的常驻用户 | 若客户端本身配置损坏或节点全挂，手机开机后可能陷入长时间断网假死 |
| **阻止未经 VPN 的连接** | 内核下发严格防火墙规则，凡是未经过 `tun0` 的所有数据包一律丢弃（包括被绕过的 App！） | 对 IP 泄漏零容忍的极端隐私场景（且配合全局代理） | **极易引发灾难性副作用**：开启后，你在客户端内设置的“分应用绕过列表”将被系统强行阻断而无法联网；同时导致酒店/校园 Wi-Fi 认证页无法弹出、局域网投屏（DLNA/AirPlay）、智能家居配网与部分 VoWiFi 彻底失效 |

> **工程建议**：对于绝大多数采用“国内外分流 + 绕过国内银行/高频 App”的日常用户，**切勿盲目开启“阻止未经 VPN 的连接”**；仅在确认代理配置完全稳定且国产 ROM 不会频繁误杀进程时，再视需求酌情开启“始终开启的 VPN”。

---

## 六、Android 架构识别、APK 校验与供应链防投毒实践

由于合规与分发政策限制，主流开源代理客户端通常不会上架中国大陆各大手机厂商自带的应用商店，甚至部分衍生分支也不在 Google Play 商店中提供。用户在通过搜索引擎下载 APK 安装包时，正面临日益严峻的供应链投毒风险——大量伪装成“v2rayNG 中文官网”“Clash 安卓汉化版”的钓鱼站点会在原版 APK 中植入剪贴板劫持木马（窃取加密货币地址或订阅链接）、广告 SDK 甚至远控后门。

### 6.1 CPU ABI 架构精准识别：`arm64-v8a` 为绝对主力

前往 GitHub Releases 页面下载开源客户端时，往往会看到包含多个后缀的 APK 列表。盲目下载 `universal`（通用包）会导致安装包体积暴涨 2–3 倍，而选错 ABI 架构则会直接报错“应用未安装”或无法运行内置 Go/C 原生库。

| APK 架构后缀 | 对应指令集与硬件范围 | 体积与性能表现 | 选型结论 |
| :--- | :--- | :--- | :--- |
| **`arm64-v8a`** | 64 位 ARM 架构（2018 年后发布的几乎所有中高端/旗舰手机与平板：骁龙 8/7/6 系、天玑、麒麟、Exynos） | 体积最小，完整发挥 64 位指令集与硬件 AES-GCM 加密加速，发热最低 | **99% 现代 Android 设备的首选** |
| **`armeabi-v7a`** | 32 位 ARM 架构（极其老旧的入门机、部分廉价电视盒子、老式电子书阅读器） | 缺乏部分 64 位硬件加密扩展，高吞吐下 CPU 占用偏高 | 仅当安装 `arm64-v8a` 提示不兼容时降级选用 |
| **`x86_64`** | 64 位 x86 架构（PC 端安卓模拟器如雷电/MuMu/WSA、x86 Chromebook） | 原生执行无需二进制转译 | 仅用于 PC 安卓模拟器或 x86 平板 |
| **`universal`** | 将上述所有架构的 `.so` 动态库全部打包进单个 APK | 安装包体积通常是单架构包的 2.5–3 倍 | 仅在无法确认设备架构且不在乎存储空间时兜底 |

如果不确定手头冷门设备（如电视盒子、车机、墨水屏）的真实架构，可以通过电脑连接 ADB 或在手机 Termux 终端执行以下命令精确查询：

```bash
# 通过 ADB 查询设备首选与支持的全部 ABI 列表
adb shell getprop ro.product.cpu.abi
# 典型现代手机输出: arm64-v8a

adb shell getprop ro.product.cpu.abilist
# 典型输出: arm64-v8a,armeabi-v7a,armeabi
```

### 6.2 官方源核验、SHA-256 哈希与签名证书比对

建立安全的安装习惯只需遵循三步闭环：

1. **只认准官方 GitHub 仓库与 F-Droid 源**：
   - v2rayNG：`2dust/v2rayNG`
   - Clash Meta for Android：`MetaCubeX/ClashMetaForAndroid`
   - sing-box for Android：`SagerNet/sing-box`（Google Play 与 GitHub Releases 同步发布）
   - 严禁通过百度搜索排名靠前的非官方“下载站”“中文网”或不明 Telegram 群组直接转发的 APK 文件安装。
2. **核对发布页 SHA-256 校验和**：在电脑或手机 Termux 中计算下载文件的哈希值，与 GitHub Releases 页面的校验值逐字符比对：

```bash
# Linux / macOS / Termux 下计算 APK 的 SHA-256
sha256sum v2rayNG_1.9.x_arm64-v8a.apk

# Windows PowerShell 下计算 SHA-256
Get-FileHash .\v2rayNG_1.9.x_arm64-v8a.apk -Algorithm SHA256
```

3. **警惕覆盖安装时的签名冲突警报**：Android 系统要求同包名应用更新时必须使用同一把开发者私钥签名。如果你从官方渠道下载新版 APK 覆盖旧版时，系统弹出“软件包与现有软件包签名冲突”，说明手机里原先安装的极有可能是第三方重新打包的“魔改版”或“投毒版”，此时应立即备份订阅链接、彻底卸载旧版后再全新安装官方正版。

### 6.3 权限最小化安全审计

一款纯粹的 Android 开源代理客户端，其运行所需的系统权限极其有限：
- **合理且必需的权限**：`INTERNET`（网络访问）、`ACCESS_NETWORK_STATE`（监听 5G/Wi-Fi 切换）、`FOREGROUND_SERVICE` / `POST_NOTIFICATIONS`（前台保活通知栏）、`QUERY_ALL_PACKAGES`（用于列出手机已装 App 以配置分应用代理）、`CAMERA`（仅在扫描节点二维码时临时调用，可设为“仅在使用时允许”）。
- **高危异常权限红线**：如果某个所谓“免费加速器”或魔改客户端向你索要**无障碍服务（AccessibilityService）、读取通讯录、读取短信、后台精确定位、悬浮窗强制覆盖或设备管理器权限**，应立刻判定为恶意软件并卸载。

---

## 七、主流 Android 客户端深度对比：v2rayNG vs Clash Meta for Android vs sing-box SFA

在原版 Clash for Android（CFA）随上游 Clash 仓库于 2023 年底归档停止维护后，当前 Android 开源代理生态已形成清晰的三足鼎立格局：**v2rayNG**、**Clash Meta for Android（CMFA）** 与 **sing-box for Android（SFA）**。三者在内核哲学、规则生态与交互体验上各有侧重，绝非简单的“谁替代谁”。

### 7.1 三大主力客户端全维度对比矩阵

| 对比维度 | **v2rayNG** | **Clash Meta for Android (CMFA)** | **sing-box for Android (SFA)** |
| :--- | :--- | :--- | :--- |
| **底层代理内核** | Xray-core（Go）+ 外置插件支持 | **Mihomo**（原 Clash.Meta，Go） | **sing-box**（Go，通用代理平台） |
| **TUN 协议栈实现** | `hev-socks5-tunnel`（纯 C 轻量桥接） | `system` / `gvisor` / `mixed` | `system` / `gvisor` / `mixed` |
| **协议支持广度** | VLESS Reality、VMess、Trojan、SS、Hysteria2（内置）、WireGuard | 全面支持 VLESS Reality、Hysteria2、TUIC v5、AnyTLS、Trojan、SS、VMess | 几乎全协议原生支持（含 Reality、Hysteria2、TUIC、WireGuard、Tailscale、SSH 等） |
| **规则引擎与格式** | Xray JSON 路由 + `geosite.dat`/`geoip.dat` | Clash YAML 规则 + 策略组 + 高效二进制 `.mrs` 规则集 | JSON 配置 + 轻量二进制 `.srs` 规则集（无正则回溯瓶颈） |
| **机场订阅开箱体验** | 适合通用 Base64 / 节点列表订阅，需手动维护分流规则 | **生态最成熟**：主流机场直接提供现成 Clash 订阅，含自动测速与策略组 | 机场原生提供 sing-box 订阅的比例持续上升，部分仍需借助订阅转换 |
| **Fake-IP DNS 支持** | 默认侧重传统 DNS + 嗅探，配置较朴素 | 原生深度支持 Fake-IP 与 Redir-Host，分流响应极快 | 原生深度支持 Fake-IP 与独立 DNS 路由表，架构最干净 |
| **内存占用与续航** | **极低（通常 30–60 MB）**，长时间待机极省电 | 中等（视规则集大小约 70–150 MB），大规则集加载较吃内存 | **较低（通常 40–90 MB）**，二进制 `.srs` 规则内存开销控制优秀 |
| **典型适用人群** | 自建 VLESS Reality / Hysteria2 节点、追求极简省电与快速切节点的用户 | 重度机场用户、依赖丰富分流策略组（流媒体/AI/地区自动择优）的用户 | 极客、多平台统一配置（桌面/iOS/Android 共用 sing-box 体系）、复杂组网用户 |

### 7.2 选型决策建议与避坑提示

1. **为什么不要再继续使用原版 Clash for Android（CFA）？**
   原版 Clash 内核已经永久停更，无法支持当前抗封锁与高丢包环境下最核心的 **VLESS Reality**、**Hysteria2**、**TUIC v5** 等现代协议，且其内置的 GeoIP/GeoSite 规则引擎内存效率远不如 Mihomo 的 `.mrs` 二进制格式。若你的机场已经上线 Hysteria2 或 Reality 节点，继续使用旧版 CFA 会导致大量节点无法解析或直接报错，请务必迁移至基于 Mihomo 内核的 **Clash Meta for Android**（详情可参阅 [Mihomo 内核演进解析](/clients/clash-meta/)）。
2. **机场多节点用户首选 CMFA，自建单/双节点用户首选 v2rayNG**：
   如果你购买的是包含数十个地区节点、区分了“AI 专用”“流媒体解锁”“自动最低延迟”策略组的商业订阅，CMFA 的图形化策略组切换与覆写（Override）机制能省去海量手工配置时间。反之，如果你自己搭建了 1–3 台 VPS 运行 VLESS Reality 或 Hysteria2，v2rayNG 扫描二维码即可秒连，配合内置“绕过局域网及中国大陆地址”路由预设，省心且续航表现冠绝全场。
3. **跨端强迫症与工程派首选 sing-box SFA**：
   如果你在 macOS/iOS 已经习惯了 sing-box（SFI/SFM），且掌握了通过在线规则集（`rule_set`）编写精简 JSON 配置的能力，SFA 能带来全平台一致的路由行为与极低的后台内存足迹。

---

## 八、分应用分流（Per-App Split Tunneling）工程最佳实践

相比桌面端大多依赖“域名/IP 规则分流”，Android 的 `VpnService` 赋予了移动端一项得天独厚的优势——**内核级按应用包名分流（Per-App Split Tunneling）**。通过调用 `Builder.addDisallowedApplication(packageName)`，被列入绕过清单的 App 数据包根本不会进入 `tun0` 虚拟网卡，也就不需要经过协议栈重组、DNS 嗅探和规则匹配，直接由物理网卡发出。

### 8.1 黑名单绕过模式 vs 白名单代理模式

在客户端设置中，分应用代理通常提供两种互斥模式：
- **黑名单模式（绕过选中应用，日常推荐）**：默认所有 App 走代理内核（再由内核内的国内/海外规则二次分流），仅将**明确不需要外网、对风控或延迟极度敏感的国内 App** 加入绕过列表。优点是新装的海外 App 或浏览器插件开箱即用，无需每次手动添加。
- **白名单模式（仅代理选中应用，极客/省电模式）**：只勾选 Chrome、YouTube、X、Telegram、ChatGPT、Google Play 等十几个明确需要访问海外服务的 App，手机上其余上百个国产应用与系统服务全部直连物理网卡。优点是**绝对不会误伤任何国内应用、耗电最低**；缺点是每装一个新外网 App 都要手动去勾选，且部分依赖 Google Play Services 底层组件的 App 容易因漏选依赖包而报错。

### 8.2 必须加入“绕过列表”的五大类应用清单

无论你的代理规则集写得多么精准，以下五类应用在日常使用中仍强烈建议直接通过 Android 分应用功能彻底绕过 `VpnService`：

1. **银行、支付与金融风控类**：工商/建设/招商等手机银行、云闪付、数字人民币、证券交易 App、支付宝。部分银行 App 会主动检测系统是否处于 VPN 状态，或因 Fake-IP 导致安全控件校验异常、触发异地/代理风控锁卡，甚至在人脸识别认证时卡死。
2. **政务、出行与实名认证类**：交管 12123、铁路 12306、国家医保服务平台、个人所得税、各地政务小程序载体。这类服务对客户端真实出口 IP 归属地与低延迟有严格校验。
3. **导航、打车与车机互联类**：高德地图、百度地图、滴滴出行、CarLife / HiCar / 车企远程控车 App。绕过后可避免导航实时路况与定位漂移，且防止手机连接车载 Wi-Fi 热点时因虚拟网卡路由冲突导致 CarPlay/HiCar 无线投屏中断。
4. **国内高频音视频与大流量下载类**：微信（尤其是微信语音/视频通话、大文件传输）、抖音、哔哩哔哩、网易云音乐、各大手机厂商自带应用商店与系统更新。将这些大吞吐国内流量绕过 `tun0`，能直接省去大量无意义的用户态封包解包 CPU 消耗，显著降低机身发热。
5. **局域网与智能家居控制类**：米家、华为智慧生活、HomeKit/Home Assistant 本地控制、无线投屏、打印机驱动 App、NAS 内网管理客户端。部分局域网发现协议（mDNS、SSDP 组播）在经过 TUN 虚拟网卡时极易被丢弃，绕过即可恢复局域网设备瞬间发现。

### 8.3 关键系统组件避坑：为什么酒店 Wi-Fi 弹不出认证页？

很多用户在机场、高铁站、酒店连接公共 Wi-Fi 时，常遇到“已连接但无互联网，且死活弹不出网页登录认证界面”的窘境。罪魁祸首往往是代理客户端拦截了 Android 系统的**强制门户登录组件（Captive Portal Login）**。

在分应用绕过列表中，开启“显示系统应用”，务必勾选以下核心系统包名：
- **`com.android.captiveportallogin`**（或厂商对应门户认证组件）：确保公共 Wi-Fi 认证页直接走局域网原生 DNS 弹出。
- **运营商 VoWiFi / IMS 服务**（如 `com.android.ims`、`com.qualcomm.qti.ims`）：避免开启代理后影响高清语音通话与短信接收。
- **厂商系统更新与云同步**（如小米云服务、华为移动服务核心）：防止系统 OTA 更新包误走代理消耗大量昂贵节点流量。

> **反向警示（绝对不可绕过的系统包）**：在黑名单模式下，切勿将 **`com.google.android.gms`（Google Play Services）**、**`com.google.android.gsf`** 或 **`com.android.vending`（Play 商店）** 加入绕过列表，否则 FCM 消息推送、Google 账号登录、YouTube 账号同步与各类调用 Play 服务的 App 将全面瘫痪。

---

## 九、国产定制 ROM 后台保活全景指南（HyperOS / HarmonyOS / ColorOS / OriginOS / OneUI）

Android 原生自 6.0 起引入了 **Doze（打盹）机制** 与 **App Standby Buckets（应用待机分组）**，在熄屏一段时间后会冻结后台网络与唤醒锁以延长续航。而在中国大陆市场，由于缺乏统一的 Google FCM 推送通道，国产定制 ROM（小米 HyperOS、华为 HarmonyOS、OPPO ColorOS、vivo OriginOS）在此基础上叠加了更为激进的**后台查杀与“墓碑机制”（冻结进程 CPU 时间片并回收内存）**。

其直接后果就是：手机熄屏 5–15 分钟后，重新点亮屏幕发现通知栏的钥匙图标消失，Telegram/WhatsApp 消息收不到，或者钥匙还在但所有网页彻底转圈——这并非节点宕机，而是代理核心进程在后台被 ROM 冻结或强杀。

### 9.1 五大主流 ROM 精细化保活配置全表

要让代理客户端在后台长久稳定驻留，必须在**电池策略、自启动、多任务锁定、通知栏常驻**四个维度同时放行：

| 操作系统 / ROM | 电池优化放行路径 | 后台自启动与关联启动 | 多任务卡片锁定 | 特殊避坑要点 |
| :--- | :--- | :--- | :--- | :--- |
| **小米 HyperOS / MIUI** | 长按应用图标 -> 应用信息 -> 省电策略 -> 选 **“无限制”** | 应用信息 -> **自启动（开启）**；手机管家 -> 省电与电池 -> 关闭“锁屏后断开数据/清理内存” | 最近任务界面长按卡片 -> 点击 **锁形图标** | 务必在“设置 -> 电池 -> 更多功能”中确认“锁屏后清理内存”设为**从不**；HyperOS 2 对后台网络管控极严，必须保持通知栏常驻通知开启 |
| **华为 HarmonyOS 4** | 设置 -> 应用和服务 -> 应用启动管理 -> 找到客户端 -> **关闭“自动管理”** | 在手动管理弹窗中，将 **允许自启动、允许关联启动、允许后台活动** 全部打开 | 多任务界面向下拖动卡片直至出现 **小锁图标** | 设置 -> 电池 -> 更多电池设置 -> 开启 **“休眠时始终保持网络连接”**；注意：纯血 HarmonyOS NEXT 已不再兼容 Android APK，需等待原生鸿蒙架构应用生态 |
| **OPPO ColorOS / 一加** | 应用详情 -> 耗电管理 -> 开启 **“允许完全后台行为”** 与 **“允许应用自启动”** | 手机管家 -> 权限隐私 -> 自启动管理 -> 勾选代理客户端 | 多任务界面点击卡片右上角三点 -> **锁定** | 电池 -> 高级设置 -> 关闭“睡眠待机优化”（若发现夜间必断流则关闭此项） |
| **vivo / iQOO OriginOS** | 应用信息 -> 电池 -> 后台耗电管理 -> 选 **“允许后台高耗电”** | i 管家 -> 应用管理 -> 权限管理 -> 自启动 -> 开启 | 多任务界面下滑卡片或点右上角 -> **锁定** | 检查 OriginOS 的“睡眠模式”是否勾选了夜间深度清理后台网络 |
| **三星 OneUI** | 应用信息 -> 电池 -> 选 **“不受限制”** | 设置 -> 电池 -> 后台使用限制 -> 将客户端加入 **“从不自动休眠的应用程序”** | 最近任务点击顶部应用图标 -> **保持打开** | OneUI 的“自适应电池”有时会误判低交互代理工具，务必加入从不休眠白名单 |

### 9.2 前台服务通知（Foreground Service）为何绝不能彻底隐藏？

许多有桌面洁癖的用户喜欢在系统设置里直接把代理客户端的“通知权限”总开关一刀切关掉，以为眼不见为净。但在 Android 内存回收机制（Low Memory Killer Daemon, `lmkd`）的优先级评估（`oom_adj`）中，**带有活跃前台通知的 Foreground Service 享有远高于普通后台进程的存活权重**。

强行屏蔽代理客户端的通知权限，或者使用第三方工具强行隐藏常驻通知，会导致进程在系统内存紧张（如打开大型手游、连续拍摄 4K HDR 照片）时瞬间成为优先被 `lmkd` 宰杀的对象。正确的洁癖折中方案是：**保留通知总开关，但将代理客户端的常驻状态通知设为“静默通知/最小化显示”**，这样既不弹出声音打扰、不占锁屏版面，又完整保留了前台服务的高优先级护身符。

---

## 十、Private DNS（DoT）冲突与 5G/Wi-Fi 切换断流深度排错

即便客户端选型正确、国产 ROM 保活也配置完毕，移动端复杂的网络环境依然潜藏着三大高频疑难杂症：**系统私人 DNS 冲突**、**5G/Wi-Fi 漫游切换僵尸连接**、以及 **国内运营商 IPv6 双栈引发的泄漏与卡顿**。

### 10.1 Android 私人 DNS（DoT, 853 端口）如何摧毁代理分流？

自 Android 9 起，系统内置了“私人 DNS（Private DNS）”功能，底层协议为 **DNS-over-TLS（DoT）**，使用 TCP 853 端口将所有域名解析请求加密发送至用户指定的公共 DNS（如 `dns.google`、`one.one.one.one`、`dns.alidns.com`）。

当你在手机系统里开启私人 DNS，同时又运行支持 Fake-IP 或域名分流的代理客户端时，会发生严重的架构碰撞：

```text
[问题链路: 开启系统 Private DNS + 代理客户端]
App 请求 youtube.com
   │
   ├─▶ Android 系统 netd 进程拦截解析，直接通过 TCP 853 (TLS 加密)
   │   向 dns.alidns.com 或 dns.google 发起加密查询
   │       ├── 情况 A (系统配置了国内 DoT 如阿里 DNS):
   │       │     youtube.com 解析被污染或返回虚假 IP，客户端虽有域名规则却因
   │       │     App 只发起了纯 IP 连接 (且若无 Sniffing)，直接命中错误路由!
   │       └── 情况 B (系统配置了海外 DoT 如 dns.google):
   │             国内域名 (taobao.com / bilibili.com) 被解析到海外 CDN 节点，
   │             即便后续走直连，跨海访问国内网站依然慢如蜗牛!
   └─▶ 更糟的是: 系统 netd 的 853 流量若被客户端直接放行或阻断，会导致
       开启代理瞬间手机全面“无 DNS 响应”，所有网页打不开。
```

**标准解决方案（二选一）**：
1. **最简且最稳妥方案（强烈推荐）**：进入手机 `设置 -> 网络和互联网 -> 私人 DNS`，直接选择 **“关闭（Off）”**。不要担心明文 DNS 隐私问题，因为一旦开启现代代理客户端（Mihomo / sing-box / v2rayNG），你可以直接在客户端配置内为国内和海外分别指定加密的 DoH / DoT 上游（例如国内走 `https://dns.alidns.com/dns-query`，海外走 `https://1.1.1.1/dns-query` 经代理节点出站），由代理内核统一接管 53 端口实现真正的**内外分流加密解析**。
2. **进阶方案（必须保留系统私人 DNS 时）**：在 Mihomo 或 sing-box 配置中显式开启 `dns-hijack: ["any:53", "tcp://any:853"]` 或直接通过规则 `DST-PORT,853,REJECT` 阻断系统 DoT 迫使其自动回退至普通 53 端口交由客户端接管（注意：部分 Android 14/15 机型在 853 被硬阻断时会直接提示“无法连接私人 DNS 服务器”而断网，因此依然首选直接关闭系统私人 DNS）。

下面给出一份适用于 Clash Meta for Android（Mihomo 内核）的移动端精简 DNS 与 TUN 覆写参考片段，兼顾防泄漏、抗污染与低延迟分流：

```yaml
# 适用于 Android 移动端 (CMFA / Mihomo) 的精简 DNS 与防冲突参考片段
ipv6: false # 若节点不支持 IPv6 出站，关闭此项可避免 5G 下 Happy Eyeballs 卡顿
dns:
  enable: true
  enhanced-mode: fake-ip
  fake-ip-range: 198.18.0.1/16
  # 绕过 Fake-IP 的局域网、时间同步与常见 Wi-Fi 认证域名
  fake-ip-filter:
    - "*.lan"
    - "*.local"
    - "time.*.com"
    - "ntp.*.com"
    - "connectivitycheck.gstatic.com"
    - "captive.apple.com"
    - "*.msftconnecttest.com"
  default-nameserver:
    - 223.5.5.5
    - 119.29.29.29
  nameserver:
    - https://dns.alidns.com/dns-query
    - https://doh.pub/dns-query
  proxy-server-nameserver:
    - https://dns.alidns.com/dns-query
  # 针对未命中直连规则的海外域名，由代理侧上游解析防止污染
  nameserver-policy:
    "geosite:geolocation-!cn":
      - https://1.1.1.1/dns-query
      - https://dns.google/dns-query
```

配置中 `fake-ip-filter` 将常见的连通性检测与局域网域名保留为真实 IP 解析，能有效防止手机在切换 Wi-Fi 时误报“网络连接受限”感叹号；而 `nameserver-policy` 则保证了国内域名由本地 DoH 秒级返回最近 CDN 节点，海外域名则完全脱离运营商明文 DNS 干扰。

### 10.2 5G/4G 蜂窝与 Wi-Fi 切换（Network Handoff）断流机理与调优

走出家门从 Wi-Fi 自动切到 5G，或者进出电梯从 5G 跌落到 4G 再恢复，是移动端最残酷的弱网考验。为什么此时代理经常出现“假连接”（网页转圈 30 秒才恢复，甚至必须手动重启客户端）？

底层原因有三点：
1. **底层物理出口 IP 变更导致旧 TCP 隧道变成“半开僵尸连接”**：传统的基于 TCP 的代理协议（如 VMess/Trojan/VLESS over TCP）在本地出口 IP 从 Wi-Fi 的 `192.168.1.x` 瞬间变为蜂窝的 `10.x.x.x` 后，旧的 TCP 连接并不会立刻收到远端的 `RST` 包，客户端需要等待漫长的 TCP 重传超时（RTO）才会意识到隧道已死。
2. **UDP NAT 映射彻底失效**：对于依赖 UDP 的 **Hysteria2** 或 **TUIC v5** 协议，虽然 QUIC 协议在标准上支持连接迁移（Connection Migration），但运营商基站 NAT 网关的严苛映射策略与部分客户端实现差异，仍可能在切换瞬间触发短暂丢包。
3. **DNS 缓存与物理接口绑定滞后**：切换网络后，若代理核心没有及时监听到 Android 的 `ConnectivityManager.NetworkCallback` 事件并重置底层套接字与 DNS 缓存，就会继续拿着旧 Wi-Fi 网关的 DNS 发起查询导致超时。

**移动端漫游抗断流调优清单**：
- **客户端侧**：在 CMFA / Mihomo 配置中确保 `find-process-mode: strict`（或按需配置），并在客户端设置中开启“网络变更时自动重置连接”（v2rayNG / SFA 均已内置对 `onAvailable`/`onLost` 网络回调的响应，务必升级到最新正式版）。
- **协议侧**：在高铁、地铁、频繁切换 Wi-Fi/5G 的移动通勤场景下，优先选用 **VLESS Reality（短连接恢复极快）** 或 **Hysteria2（弱网抗丢包极强、握手 0-RTT/1-RTT 极速重连）**，并在配置中合理设置较短的心跳/空闲超时（如 `idle_timeout: 15s`、`heartbeat: 10s`），让死连接在几秒内快速熔断重建，而非干等一分钟。
- **路由侧**：若使用中转机场，优先挑选支持多线 [BGP 智能入口](/routes/bgp/) 或 [IEPL 专线](/routes/iepl/) 的节点，避免跨运营商（例如家里是电信宽带、出门手机是移动 5G）切换时因为单线入口路由绕路导致延迟瞬间从 40ms 飙升至 300ms。

### 10.3 运营商 IPv6 双栈干扰与标准化排错树

目前中国移动、中国联通、中国电信的 5G 蜂窝网络已默认向手机分配公网 IPv6 地址（`/64` 前缀）。如果手机端代理客户端开启了 IPv6 TUN 路由，但远端机场节点或自建 VPS **不支持 IPv6 出站**，或者客户端内未正确拦截 IPv6 DNS（AAAA 记录），就会出现两种典型怪象：
- 访问支持双栈的海外网站（如 Google、YouTube、Cloudflare）时，浏览器优先尝试 IPv6 连接，在节点端超时失败后等待数秒才回退至 IPv4（Happy Eyeballs 延迟），表现为每次打开页面都要“卡顿 2–5 秒再突然加载”。
- 若代理客户端仅接管了 IPv4（`0.0.0.0/0`）而未接管 IPv6（`::/0`），手机就会直接通过运营商 IPv6 绕过代理直连海外网站，导致触发 SNI 阻断或发生 **IPv6 真实地址泄漏**。

**Android 代理排错标准决策树**：

```text
[症状: 开启代理后无法上网 / 部分网站卡死 / 后台掉线]
        │
        ├── 1. 检查系统“私人 DNS”是否开启?
        │       └─▶ 若开启 -> 立即设为“关闭”，重连测试。
        │
        ├── 2. 检查是否同时开启了“阻止未经 VPN 的连接”?
        │       └─▶ 若开启 -> 立即关闭（否则绕过列表 App 与 Wi-Fi 认证页全部断网）。
        │
        ├── 3. 仅在 5G 蜂窝下异常，Wi-Fi 正常?
        │       ├─▶ 检查客户端 IPv6 路由设置: 节点无 IPv6 时，在客户端关闭 IPv6 或配置
        │       │   DNS 屏蔽 AAAA 记录 (ipv6: false)。
        │       └─▶ 检查节点入口是否对移动/联通 5G 跨网限速 (尝试切换 BGP / 专线节点)。
        │
        ├── 4. 熄屏 10 分钟后断流，亮屏重开才恢复?
        │       └─▶ 检查国产 ROM 四件套: 电池无限制 + 允许自启动 + 多任务加锁 + 常驻通知开启。
        │
        └── 5. 仅某个国内银行/投屏/打车 App 异常?
                └─▶ 在客户端“分应用代理”中将该 App 加入绕过列表，彻底脱离 tun0。
```

若需要进一步在手机本地做深度诊断，可在 Termux 中运行轻量命令验证实际出口与 DNS 行为：

```bash
# 1. 测试代理开启后 IPv4 出口归属地与延迟
curl -4 -s -w "\nDNS: %{time_namelookup}s | Connect: %{time_connect}s | Total: %{time_total}s\n" https://www.cloudflare.com/cdn-cgi/trace

# 2. 检测是否存在 IPv6 泄漏或 IPv6 黑洞超时 (设定 3 秒超时)
curl -6 -m 3 -s https://www.cloudflare.com/cdn-cgi/trace || echo "IPv6 不可达或已正确屏蔽"
```

---

## 十一、Android 进阶场景：热点共享、Android TV 部署与移动端防泄漏核查

在日常手机联网之外，Android 生态还延伸出了移动热点中转、大屏电视盒子（Android TV / Google TV）以及跨区域流媒体/AI 客户端防风控等进阶需求。理解这些场景下的系统限制，能省去大量盲目折腾的时间。

### 11.1 手机开热点能否直接给电脑或 Switch 共享代理？

这是一个极高频的误区。许多用户以为在 Android 手机上打开代理软件后再开启“个人热点”，连上热点的笔记本电脑、iPad 或 Nintendo Switch 就会自动翻墙。实际上，在**未获取 Root 权限**的标准 Android 系统中，热点转发流量（Tethering）由内核直接通过 `ip rule` 与 `iptables/nftables` 的 `FORWARD` 链在 Wi-Fi 热点接口（`ap0`/`wlan1`）与蜂窝数据接口（`rmnet_data0`）之间硬件直通，**完全绕过普通应用创建的 `tun0` 虚拟网卡**。

要在免 Root 条件下通过 Android 热点共享代理，必须采用“**局域网代理端口暴露 + 下挂设备手动指向**”的两步法：

1. **手机客户端侧**：在 v2rayNG（设置 -> 允许来自局域网的连接）、CMFA（覆写 -> `allow-lan: true`，确认混合端口如 `7890`）或 SFA 中开启局域网共享，并记录手机开启热点后的网关 IP（常见为 `192.168.43.1` 或不同厂商热点的默认网关）。
2. **下挂设备侧**：在连接该热点的笔记本电脑、平板或游戏机（Switch / PS5）的 Wi-Fi 详情页中，将 HTTP 代理改为“手动”，填入手机热点网关 IP 与代理端口（例如 `192.168.43.1:7890`）。

> **局限性提示**：这种 HTTP 代理共享方式对浏览器、YouTube、Play 商店、Switch 下载游戏更新完全有效，但无法转发纯 UDP 游戏联机流量（如 Switch 联机对战需要 NAT Type A/B）。若确有移动热点级全协议透明转发需求，通常需要已 Root 设备配合 `VPN Hotspot` 修改底层路由表，或直接采用便携式 OpenWrt 软路由搭配 5G 随身 Wi-Fi。

### 11.2 Android TV / Google TV 电视盒子部署要点

大屏观影（YouTube 4K、Netflix、Disney+）是 Android 代理的另一大核心场景，但电视盒子在硬件规格与交互方式上与手机差异巨大：

- **ABI 架构陷阱**：市面上大量中低端电视盒子（哪怕宣传 64 位处理器）往往运行着 **32 位 Android TV 系统**，强行安装 `arm64-v8a` 安装包会直接提示解析失败，务必通过 ADB 查询 `ro.product.cpu.abi` 后对应选用 `armeabi-v7a` 或 `arm64-v8a`。
- **低内存与闪退治理**：许多电视盒子仅有 2GB RAM，且电视系统本身常驻解码框架与桌面启动器。如果在盒子上导入包含十几万条明文正则规则的臃肿订阅，代理内核极易触发系统 OOM 杀进程导致看片看到一半断流。大屏端强烈推荐使用**极简流媒体分流规则**（如 Mihomo 的二进制 `.mrs` 规则集或 sing-box `.srs` 规则集），将客户端内存常驻压低至 50MB 以内。
- **遥控器交互与订阅导入**：电视盒子没有触屏，直接用遥控器输入上百字符的订阅链接极其痛苦。建议优先选用对遥控器方向键焦点适配良好的客户端（如支持 TV 模式的 CMFA 或 v2rayNG），或通过同一局域网下的手机/电脑浏览器访问客户端提供的本地导入端口、以及利用 ADB 剪贴板/文件推送命令完成配置下发。
- **流媒体解锁与 IP 纯净度匹配**：大屏端看 Netflix / Disney+ 时，除了客户端稳定之外，最终能否解锁非自制剧取决于节点出口的 [原生 IP 与住宅 ISP 属性](/ip/native/)，与客户端本身无关。

### 11.3 移动端隐私与防风控核查清单

对于在 Android 端使用海外 AI 客户端（如 ChatGPT、Claude 官方 App）、流媒体或金融服务的用户，仅靠“能连通”还远远不够，往往还需要排查隐蔽的信息泄漏：

1. **DNS 与出口一致性校验**：使用浏览器访问 `ipleak.net` 或 `browserleaks.com/dns`，确认探测到的 DNS 出口不包含国内运营商本地 DNS IP。如果开启代理后依然出现国内 DNS 服务器，说明系统的私人 DNS 未关、或者客户端未正确接管 UDP 53 端口。
2. **WebRTC 泄漏防护**：在 Android Chrome / Firefox 浏览器中，部分网页脚本可通过 WebRTC 探测本机内网或真实出口 IP。若对隐私要求较高，可在 Firefox for Android 中关闭 `media.peerconnection.enabled`，或在代理客户端中确认 UDP 流量已被完整接管（而非直接放行）。
3. **非网络层的地理特征暴露**：很多新手疑惑“明明挂了美国住宅 IP 代理，为什么某海外 App 依然识别出我在中国大陆？”实际上，移动端原生 App 除了读取出口 IP 外，还会综合采集 **SIM 卡 MCC/MNC 国家码（460 代表中国大陆）、系统时区（Asia/Shanghai）、系统语言以及 GPS/Wi-Fi 扫描定位**。代理工具只能改变网络层的出口 IP，无法也绝不应去篡改硬件级定位或基带信息；遇到严格地域风控的 App 时，应理性评估是否属于非网络层风控，避免盲目更换节点浪费时间。

通过这套“理解 `VpnService` 沙盒边界 -> 严控官方 APK 供应链 -> 合理选择客户端 -> 精细化分应用绕过 -> 搞定国产 ROM 保活与 DNS/IPv6 冲突 -> 覆盖热点与大屏进阶场景”的完整工程方法论，你的 Android 设备完全可以在低功耗前提下，获得媲美桌面端的全天候稳定网络体验。
