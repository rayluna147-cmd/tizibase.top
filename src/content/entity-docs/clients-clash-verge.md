---
title: "Clash Verge Rev 深度工程指南：Tauri 架构、服务模式 TUN 与覆写脚本实战"
updatedAt: "2026-12-05"
readingTime: "约 22 分钟"
---

## 七、从 Clash for Windows 到 Clash Verge Rev：Tauri 架构演进与工程优势

在 2023 年 11 月 [Clash for Windows（CFW）](/clients/clash-for-windows/) 与原版 Clash 内核相继宣布永久停更并删除官方仓库之后，桌面端代理客户端经历了长达数月的生态真空期。原版 Clash Verge 仓库随后亦进入归档状态，最终由开源社区开发者接力发起并持续高频维护的 **Clash Verge Rev**，凭借完全开源的透明代码库、Rust + Tauri 轻量级现代框架以及对 [Mihomo（原 Clash.Meta）内核](/clients/clash-meta/) 的原生深度集成，迅速确立了 Windows、macOS 与 Linux 桌面端主力继承客户端的地位。

### 1. 严格厘清四类相关软件的演进边界

在桌面端部署过程中，许多用户常因名称高度相似而下载错版本，甚至落入搜索引擎仿冒钓鱼站的陷阱。以下边界必须在安装前完全明确：

- **Clash for Windows（已永久停更）**：基于 Electron 构建的闭源商业风格桌面客户端，原作者已于 2023 年 11 月彻底删库停更，不存在任何官方后续版本，也无法解析现代 VLESS Reality / Hysteria2 订阅。
- **原版 Clash Verge（已归档）**：早期基于 Tauri 的开源探索项目，原仓库已停止更新。
- **Clash Verge Rev（当前活跃主力）**：社区接力演进的 GPL-3.0 开源跨平台图形客户端，负责提供界面交互、配置合并覆写、系统代理接管、Windows 服务模式提权与订阅调度。
- **Mihomo（原 Clash.Meta）**：由 MetaCubeX 团队维护的底层 Go 语言命令行代理核心。Clash Verge Rev 本身并不直接执行网络数据包加解密，而是通过 Sidecar 进程模型内嵌并调度 Mihomo 内核完成全部网络转发。

### 2. Tauri（Rust）vs Electron 架构的底层工程代差

传统基于 Electron 的代理客户端（如历史上的 CFW）本质上在每个应用内部捆绑了一整套独立的 Chromium 浏览器内核与 Node.js 运行时，导致安装包体积动辄上百兆，且即便最小化驻留托盘，常驻内存也往往徘徊在 200MB–400MB 之间。Clash Verge Rev 采用 **Rust 后端 + 系统原生 WebView 前端** 的 Tauri 架构，在资源效率与安全隔离上实现了代际跃升：

| 对比维度 | Clash Verge Rev（Rust + Tauri） | 已停更 CFW（Electron 闭源） | 无头独立 Mihomo（纯 CLI） |
| :--- | :--- | :--- | :--- |
| **前端渲染引擎** | 复用系统原生引擎（Windows WebView2 / macOS WKWebView / Linux WebKitGTK） | 内置完整独立 Chromium 实例 | 无图形界面（依赖外部浏览器访问 Web UI） |
| **安装包体积** | 极小（通常 15MB–25MB，已含 Mihomo 内核） | 庞大（通常 80MB–120MB+） | 极小（单二进制约 15MB–25MB） |
| **最小化常驻内存** | 极低（关闭主窗口后仅保留轻量 Rust 主控与内核，合计常低于 40MB–70MB） | 偏高（常驻 200MB–400MB 以上，长时间运行易内存泄漏） | 极低（仅内核自身 20MB–50MB） |
| **内核升级与解耦** | 原生支持稳定版与 Alpha 版 Mihomo 一键切换，可与前端独立演进 | 已永久冻结在历史旧版内核，无法兼容现代协议 | 需手动替换二进制并重启守护进程 |
| **代码透明度与安全** | GPL-3.0 全量开源，支持社区代码审计与独立构建 | 历史闭源，且当前市面流传安装包极易被二次篡改 | GPL-3.0 全量开源 |

### 3. 进程模型与组件间通信拓扑

理解 Clash Verge Rev 内部各进程的职责划分，有助于在遇到“内核启动失败”“服务模式无响应”或“界面卡死但网络依然通畅”时迅速定位故障层：

```text
+-------------------------------------------------------------------------+
| 用户交互层：Tauri WebView UI (React / TypeScript)                        |
| - 订阅管理、节点测速展示、覆写脚本编辑、实时连接监控（关闭窗口可释放渲染内存）|
+------------------------------------+------------------------------------+
                                     | Tauri IPC (invoke / emit)
                                     v
+-------------------------------------------------------------------------+
| 主控调度层：Clash Verge Rev Rust Backend (普通用户权限)                    |
| - 解析并合成最终运行时配置 (原始订阅 -> Merge 覆写 -> JS Script 覆写)       |
| - 读写操作系统代理设置 (Windows 注册表 / macOS networksetup / Linux GSettings)|
| - 管理定时订阅更新、热键与托盘菜单                                         |
+-----------------+---------------------------------------+---------------+
                  | 模式 A：常规 Sidecar 直接拉起            | 模式 B：TUN 提权通道
                  v                                       v
+------------------------------------+  +---------------------------------+
| Mihomo 内核进程 (普通用户权限)       |  | Verge Service Mode 守护服务      |
| - 仅开启混合端口 (默认 7897)         |  | (Windows SYSTEM / macOS Root)   |
| - 通过 Local REST API / IPC 通信    |  | - 负责以高权限拉起 Mihomo 内核    |
+------------------------------------+  | - 创建并接管 WinTun / utun 网卡  |
                                        +---------------------------------+
```

值得特别注意的是，Clash Verge Rev 在界面关闭（最小化到系统托盘）时支持“静默驻留”机制：WebView 渲染进程会被大幅回收甚至销毁，仅保留极轻量的 Rust 托盘进程与后台 Mihomo 内核继续转发流量，因此在轻薄本或低内存设备上具备极佳的续航与资源表现。

### 4. 内核双通道切换与配置数据目录架构剖析

Clash Verge Rev 将图形界面与底层内核彻底解耦，并在“设置 -> Clash 内核”中提供了 **Mihomo（稳定版）** 与 **Mihomo Alpha（开发预览版）** 双通道切换能力。日常办公与生产环境建议固定使用 Stable 稳定版以确保长时间运行零崩溃；仅当你需要抢先体验某项尚未合入稳定版的新传输协议（如 AnyTLS 或最新拥塞控制优化）时，才建议临时切换至 Alpha 通道。

为了便于多台电脑之间备份覆写脚本、或是在配置损坏时快速执行手工恢复，熟悉 Clash Verge Rev 的本地数据目录结构至关重要（Windows 默认位于 `%APPDATA%\io.github.clash-verge-rev.clash-verge-rev\`，macOS 位于 `~/Library/Application Support/io.github.clash-verge-rev.clash-verge-rev/`，Linux 位于 `~/.local/share/io.github.clash-verge-rev.clash-verge-rev/`）：

- **`verge.yaml`**：存储图形界面自身的偏好配置（主题、语言、系统代理绕过列表、快捷键、静默启动、WebDAV 同步参数等），不包含代理节点信息。
- **`clash-verge.yaml`**：由 Clash Verge Rev 每次切换订阅或保存覆写后自动合成的**最终运行时配置**，直接喂给后台 Mihomo 进程执行。排障时检查此文件可以百分之百还原内核实际看到的完整规则。
- **`profiles/` 目录**：存放所有导入的原始订阅文件（YAML）、局部覆写文件、全局 Merge 文件（`Merge.yaml`）与全局脚本文件（`Script.js`）。
- **`profiles.yaml`**：记录各订阅的元数据（名称、远程 URL、定时更新间隔、上次更新时间、流量统计头信息）。

> **多机同步安全提示**：Clash Verge Rev 内置了 WebDAV 备份与恢复功能，支持将配置目录打包同步至个人网盘或自建 NAS。由于 `profiles.yaml` 与原始订阅 YAML 中包含明文订阅鉴权 Token 与节点密码，**强烈建议仅同步至自有可控的私有 WebDAV 服务或开启强加密的个人私有云盘**，切勿将整个数据目录直接推送至公开 Git 仓库。

---

## 八、系统代理与 TUN 虚拟网卡深度解析（含三端权限机制）

在日常使用桌面端代理工具时，超过一半的“连不上”并非节点故障，而是混淆了**系统代理（System Proxy）**与**TUN 虚拟网卡模式**的接管边界（基础概念亦可参阅 [TUN 模式与系统代理原理对比](/knowledge/tun-vs-system-proxy/)）。

### 1. 系统代理的工作边界与天然盲区

开启“系统代理”本质上只是由 Clash Verge Rev 修改操作系统的网络配置项（例如 Windows 的 `Internet Settings` 注册表项 `ProxyEnable=1` 与 `ProxyServer=127.0.0.1:7897`，或 macOS 的 `networksetup -setwebproxy`）。这种方式完全不需要管理员权限，切换零延迟且对系统侵入性极低，但它属于**应用层自觉遵守机制**：

- **能够正常生效的应用**：Chrome、Edge、Firefox、Safari 等现代浏览器，以及原生读取系统代理环境变量的常规办公软件。
- **经常无视系统代理的典型盲区**：Windows PowerShell / CMD / Git Bash 终端命令（`curl`、`git clone`、`pip`、`npm`、`go get`）、部分 Electron/Java/Python 编写的 AI IDE 与 CLI 工具、Docker 镜像拉取引擎、WSL2 Linux 子系统、UWP 应用以及绝大多数使用 UDP 传输的联机游戏客户端。

因此，如果你是一名开发者、重度 AI 工具使用者，或希望电脑上的全部流量都严格遵循同一套分流规则，**启用 TUN 虚拟网卡模式是桌面端的终极解法**。

### 2. TUN 模式底层数据包捕获流转图

与系统代理被动等待应用连接 `7897` 端口不同，TUN 模式会在操作系统内核网络栈中注册一张虚拟三层网络接口（Windows 下为 WireGuard 团队开源的 `WinTun` 驱动，macOS 为 `utun`，Linux 为 `/dev/net/tun`），并自动接管默认路由表：

```text
+-----------------------------------------------------------------------+
| 任意本机进程 (浏览器 / 终端 / AI IDE / Python / 游戏 / 独立客户端)        |
+-----------------------------------+-----------------------------------+
                                    | 发出原始 IP 数据包 (TCP / UDP / ICMP)
                                    v
+-----------------------------------------------------------------------+
| 操作系统内核路由表 (Auto-Route 将默认流量导向虚拟网卡)                   |
+-----------------------------------+-----------------------------------+
                                    | 进入三层虚拟网卡 (WinTun / utun / tun)
                                    v
+-----------------------------------------------------------------------+
| Mihomo TUN 协议栈 (System / gVisor / Mixed)                            |
| - 重组 TCP/UDP 流，拦截 53 端口 DNS 请求交由 Fake-IP 引擎               |
| - 结合 Sniffer 提取 TLS SNI / HTTP Host，送入规则匹配与策略组调度        |
+-----------------------------------+-----------------------------------+
                                    | 绕过虚拟网卡 (SO_BINDTODEVICE / 防环路标记)
                                    v
+-----------------------------------------------------------------------+
| 真实物理网卡 (Ethernet / Wi-Fi) -> 经代理隧道发往远端节点或直连目标      |
+-----------------------------------------------------------------------+
```

### 3. 三大桌面系统的 TUN 权限机制与服务模式排障

由于创建虚拟网卡并改写系统全局路由表属于高危内核操作，三大桌面操作系统均严格禁止普通用户权限直接执行，Clash Verge Rev 为此分别实现了符合平台安全规范的提权方案：

1. **Windows 平台：服务模式（Service Mode）深度机制**
   Windows 用户如果不希望每次开机都弹出刺眼的 UAC 管理员授权窗口，应在“设置 -> 系统设置”中点击安装**服务模式（Service Mode）**。该操作会在 Windows 服务管理器（`services.msc`）中注册名为 `Clash Verge Service` 的后台系统服务，以 `LocalSystem` 权限运行。当界面开启 TUN 模式时，普通权限的前端仅需通过受保护的本地 IPC 通知该服务，由服务拉起高权限 Mihomo 内核并加载 `wintun.dll`。
   - *常见故障根因*：若服务模式安装后仍显示灰色不可用或开启 TUN 瞬间弹回关闭，通常由三类原因导致：① 第三方安全软件（如 360、火绒或企业终端 EDR）拦截了服务注册或误杀了 `wintun.dll`；② 电脑中曾安装旧版 CFW 且残留了历史服务进程，占用同一控制端口或驱动句柄；③ 系统中启用了多个同时抢占默认路由的第三方 VPN（如某些企业 SSL VPN 或游戏加速器）。排查时应先在任务管理器确认无残留 `clash` / `mihomo` 进程，在安全软件中将 Clash Verge Rev 安装目录加入白名单，再重新点击“卸载服务 -> 安装服务”。
2. **macOS 平台：授权提权与 `utun` 接管**
   macOS 上开启 TUN 模式时，Clash Verge Rev 会请求通过系统授权或服务辅助程序赋予 Mihomo 二进制文件 root 提权能力，随后自动创建 `utun` 接口并接管系统 DNS（临时将网络接口的 DNS 修改为 `198.18.0.2` 等 Fake-IP 监听地址）。退出软件前务必正常点击托盘“退出”而非在活动监视器强制 `kill -9`，否则可能导致 macOS 网络设置中残留失效的静态 DNS 地址，出现关掉软件后断网的现象（此时前往“系统设置 -> 网络 -> 详细信息 -> DNS”清空残留项即可瞬间恢复）。
3. **Linux 平台：基于 Capabilities 的最小权限授权**
   在 Ubuntu / Debian / Arch / Fedora 等桌面发行版中，切勿粗暴地使用 `sudo` 以 root 身份直接运行整个图形界面（不仅破坏桌面主题与剪贴板，还会引发 WebKitGTK 沙箱安全警告）。正确做法是仅对内置的 `mihomo` 内核二进制授予网络管理能力集（`sudo setcap cap_net_admin,cap_net_bind_service,cap_net_raw=+ep /usr/bin/verge-mihomo`），或启用 Clash Verge Rev 配套的 systemd 服务单元，使图形界面保持普通用户权限运行，而内核具备创建 `tun` 网卡的最小必要权限。

### 4. TUN 协议栈（`stack`）模式性能与兼容性对照

在 Mihomo / Clash Verge Rev 的 TUN 配置中，`stack` 参数决定了虚拟网卡抓取到的三层 IP 包如何重组为四层 TCP/UDP 流，直接影响吞吐上限、CPU 占用与系统防火墙兼容性：

| `stack` 协议栈类型 | 底层实现机制 | 吞吐性能与延迟 | 系统兼容与稳定性 | 推荐适用场景 |
| :--- | :--- | :--- | :--- | :--- |
| **`mixed`（综合推荐）** | TCP 走操作系统原生 `system` 协议栈，UDP 走用户态 `gVisor` 协议栈 | **综合最优**（兼顾高 TCP 吞吐与稳定 UDP 转发） | 极佳，大幅规避纯 `system` 下的 UDP 回环与丢包问题 | 绝大多数 Windows / macOS / Linux 桌面用户的默认首选。 |
| **`system`** | TCP 与 UDP 均依赖宿主机操作系统内核 TCP/IP 协议栈处理 | TCP 极限吞吐最高、CPU 占用最低 | 易受 Windows 防火墙、杀软驱动或复杂多网卡路由干扰 | 高速千兆内网下载且确认无杀软驱动冲突的 Linux / Windows 环境。 |
| **`gvisor`** | TCP 与 UDP 全部在用户态由 Google gVisor 网络栈独立实现 | 极限吞吐略低于 `system`，高并发下 CPU 与内存略高 | **隔离性最强**，几乎不受宿主机防火墙或第三方虚拟网卡干扰 | 遇到 `system`/`mixed` 下网页打不开、杀软拦截或奇异断流时的终极排障备选。 |

### 5. Windows UWP 应用回环豁免与 PAC 自动代理模式辨析

在 Windows 10/11 系统中，许多用户即便开启了系统代理，依然发现 Microsoft Store、Xbox 应用、Windows Copilot、OneDrive 商店版或部分新版原生邮箱客户端完全无法联网。这并非 Clash Verge Rev 的缺陷，而是微软安全架构中的 **AppContainer 网络回环隔离（Loopback Isolation）** 机制所致：操作系统默认禁止 UWP 沙箱应用向本机回环地址 `127.0.0.1` 发起网络连接，导致它们无法触达监听在 `127.0.0.1:7897` 的代理入站端口。

对此有两种标准解法：
1. **使用内置 UWP 工具一键豁免**：在 Clash Verge Rev 的“设置 -> 系统设置”中打开 **UWP 工具**（底层调用 Windows `CheckNetIsolation.exe`），勾选需要走代理的微软商店或系统应用并保存豁免，即可立即恢复在系统代理模式下的正常联网。
2. **直接启用 TUN 模式**：由于 TUN 虚拟网卡工作在三层 IP 路由层面，UWP 应用发出的是指向目标公网 IP（或 Fake-IP `198.18.x.x`）而非 `127.0.0.1` 的数据包，因此天然不受 AppContainer 回环隔离限制。

此外，Clash Verge Rev 在系统代理设置中同时提供了**常规系统代理（全局指向 7897 端口，由 Mihomo 内部做 Rule 分流）**与 **PAC 自动代理脚本模式**。对于绝大多数用户而言，**直接使用常规系统代理 + Mihomo Rule 模式远优于 PAC 模式**：因为传统 PAC 脚本只能基于域名字符串做粗粒度正则判断，既无法执行 `GEOIP`、`PROCESS-NAME` 匹配，也无法享用 `.mrs` 二进制规则集的高速更新；只有在少数特殊场景（例如公司内网强依赖某份自研 PAC 脚本且不允许将内网流量经过本地 7897 端口中转）下，才考虑开启 PAC 模式。

---

## 九、全局扩展覆写（Merge）与 JavaScript 扩展脚本（Script）生产级实战

商业订阅服务商下发的 Clash YAML 配置文件，往往存在三大工程痛点：① 节点列表混杂大量“剩余流量/到期时间”伪节点与高倍率节点；② 内置的 `dns` 与 `sniffer` 配置陈旧甚至缺失，容易引发 DNS 泄露或国内 CDN 减速；③ 每次点击“更新订阅”时，用户手工直接编辑原始 YAML 所做的改动都会被远端新文件无情覆盖。

Clash Verge Rev 最具工程价值的核心能力，正是其非侵入式的**多层配置覆写体系**。无论原始订阅更新多少次，覆写规则都会在生成最终运行时配置前自动叠加生效。

### 1. 覆写管线的执行优先级

当你在 Clash Verge Rev 中选中某份订阅时，Rust 后端会严格按照以下四个阶段依次合并，生成最终喂给 Mihomo 内核的运行时配置（可在界面右键对应订阅 -> “查看合并后配置”实时核验结果）：

1. **原始订阅 YAML**：从远端 URL 拉取或本地导入的基础配置（提供 `proxies` 节点集合）。
2. **订阅级局部覆写（Profile Merge / Script）**：仅对当前这一份订阅生效的定制规则。
3. **全局扩展覆写配置（Global Merge，YAML 格式）**：对所有订阅统一生效的键值对深度合并（适合固化 `dns`、`tun`、`sniffer`、`unified-delay` 等基础设施参数）。
4. **全局扩展脚本（Global Script，JavaScript 格式）**：拥有最高执行优先级，以完整编程语言接收前序合并后的 `config` 对象，可自由执行数组过滤、正则分组、策略组重构与规则集动态注入。

### 2. 生产级全局 Merge 覆写配置（YAML）示例

以下全局 Merge 配置专注于“接管底座基础设施”，在不触碰各订阅自身 `proxies` 的前提下，强制统一最优性能参数、防污染分流 DNS、域名嗅探器与 `mixed` TUN 协议栈：

```yaml
# Clash Verge Rev -> 订阅页 -> 全局扩展覆写配置 (Merge)
unified-delay: true
tcp-concurrent: true
find-process-mode: strict
global-client-fingerprint: chrome
log-level: warning
ipv6: false

profile:
  store-selected: true
  store-fake-ip: true

sniffer:
  enable: true
  force-dns-mapping: true
  parse-pure-ip: true
  override-destination: true
  sniff:
    HTTP:
      ports: [80, 8080-8880]
      override-destination: true
    TLS:
      ports: [443, 8443]
    QUIC:
      ports: [443, 8443]
  skip-domain:
    - "Mijia Cloud"
    - "+.push.apple.com"

tun:
  enable: true
  stack: mixed
  auto-route: true
  auto-redirect: true
  auto-detect-interface: true
  strict-route: true
  dns-hijack:
    - "any:53"
    - "tcp://any:53"
  route-exclude-address:
    - 192.168.0.0/16
    - 10.0.0.0/8
    - 172.16.0.0/12
    - 100.64.0.0/10   # 放行 Tailscale / CGNAT 网段，避免与内网穿透冲突

dns:
  enable: true
  ipv6: false
  enhanced-mode: fake-ip
  fake-ip-range: 198.18.0.1/16
  respect-rules: true
  default-nameserver:
    - 223.5.5.5
    - 119.29.29.29
  proxy-server-nameserver:
    - https://223.5.5.5/dns-query
    - https://1.12.12.12/dns-query
  nameserver:
    - https://dns.cloudflare.com/dns-query
    - https://dns.google/dns-query
  nameserver-policy:
    "geosite:cn,private":
      - https://223.5.5.5/dns-query
      - https://1.12.12.12/dns-query
  fake-ip-filter:
    - "*.lan"
    - "*.local"
    - "+.msftconnecttest.com"
    - "+.msftncsi.com"
    - "localhost.ptlogin2.qq.com"
    - "+.stun.*.*"
    - "+.stun.*.*.*"
    - "time.*.com"
    - "ntp.*.com"
    - "*.ts.net"      # Tailscale MagicDNS 域名直通
```

### 3. 生产级全局 JavaScript 扩展脚本（Script）实战

如果你希望彻底接管并标准化所有订阅的策略组与分流规则（无论哪家服务商的订阅导入后，都自动呈现干净的“港/台/日/新/美”自动优选组、独立 AI 锁定组、独立流媒体组，并自动剔除公告伪节点与高倍率节点），可在 Clash Verge Rev 的“全局扩展脚本”中部署如下生产级脚本：

```javascript
// Clash Verge Rev 全局扩展脚本 (Global Extend Script)
function main(config, profileName) {
  if (!config.proxies || !Array.isArray(config.proxies) || config.proxies.length === 0) {
    return config;
  }

  // 1. 清洗无效公告伪节点（剩余流量、到期时间、官网提示等）
  const excludeInfoRegex = /剩余|流量|到期|官网|套餐|重置|测试|维护|群组|频道|expire|traffic/i;
  const cleanProxies = config.proxies.filter((p) => p && p.name && !excludeInfoRegex.test(p.name));

  // 若清洗后为空则回退保留原列表，防止配置崩溃
  const validProxies = cleanProxies.length > 0 ? cleanProxies : config.proxies;
  const allNames = validProxies.map((p) => p.name);

  // 2. 按地区正则构建动态节点切片
  const pickByRegex = (regex, excludeHighMultiplier = true) => {
    const highMulRegex = /x[2-9]|[2-9]x|倍率|专线Plus|IPLC-High/i;
    return allNames.filter((name) => {
      if (!regex.test(name)) return false;
      if (excludeHighMultiplier && highMulRegex.test(name)) return false;
      return true;
    });
  };

  const hkNodes = pickByRegex(/港|HK|Hong\s?Kong/i);
  const jpNodes = pickByRegex(/日|JP|Japan|Tokyo|Osaka/i);
  const sgNodes = pickByRegex(/新|SG|Singapore/i);
  const usNodes = pickByRegex(/美|US|United\s?States|America/i);
  const twNodes = pickByRegex(/台|TW|Taiwan/i);

  const buildAutoGroup = (name, list, tolerance = 60) => ({
    name,
    type: "url-test",
    proxies: list.length > 0 ? list : ["DIRECT"],
    url: "https://www.gstatic.com/generate_204",
    interval: 300,
    tolerance,
  });

  // 3. 重构标准化策略组架构
  config["proxy-groups"] = [
    {
      name: "🚀 节点选择",
      type: "select",
      proxies: ["🇭🇰 香港自动", "🇯🇵 日本自动", "🇸🇬 狮城自动", "🇺🇸 美国自动", "🇹🇼 台湾自动", "✋ 手动全量", "DIRECT"],
    },
    {
      name: "🤖 AI 服务",
      type: "select",
      // AI 平台严格避开香港节点，默认优先美/日/新锁定单一出口
      proxies: ["🇺🇸 美国自动", "🇯🇵 日本自动", "🇸🇬 狮城自动", ...usNodes, ...jpNodes, ...sgNodes].filter(
        (v, i, a) => a.indexOf(v) === i
      ),
    },
    {
      name: "🎬 流媒体解锁",
      type: "select",
      proxies: ["🇭🇰 香港自动", "🇹🇼 台湾自动", "🇯🇵 日本自动", "🇸🇬 狮城自动", "🇺🇸 美国自动", "✋ 手动全量"],
    },
    {
      name: "✋ 手动全量",
      type: "select",
      proxies: allNames,
    },
    buildAutoGroup("🇭🇰 香港自动", hkNodes, 50),
    buildAutoGroup("🇯🇵 日本自动", jpNodes, 60),
    buildAutoGroup("🇸🇬 狮城自动", sgNodes, 60),
    buildAutoGroup("🇺🇸 美国自动", usNodes, 80),
    buildAutoGroup("🇹🇼 台湾自动", twNodes, 60),
  ];

  // 4. 注入高性能 .mrs 二进制规则集
  const mrsBase = "https://github.com/MetaCubeX/meta-rules-dat/raw/meta/geo";
  config["rule-providers"] = {
    private: { type: "http", behavior: "domain", format: "mrs", url: `${mrsBase}/geosite/private.mrs`, path: "./ruleset/private.mrs", interval: 86400 },
    ai: { type: "http", behavior: "domain", format: "mrs", url: `${mrsBase}/geosite/category-ai-!cn.mrs`, path: "./ruleset/ai.mrs", interval: 86400 },
    netflix: { type: "http", behavior: "domain", format: "mrs", url: `${mrsBase}/geosite/netflix.mrs`, path: "./ruleset/netflix.mrs", interval: 86400 },
    youtube: { type: "http", behavior: "domain", format: "mrs", url: `${mrsBase}/geosite/youtube.mrs`, path: "./ruleset/youtube.mrs", interval: 86400 },
    cn_domain: { type: "http", behavior: "domain", format: "mrs", url: `${mrsBase}/geosite/cn.mrs`, path: "./ruleset/cn.mrs", interval: 86400 },
    cn_ip: { type: "http", behavior: "ipcidr", format: "mrs", url: `${mrsBase}/geoip/cn.mrs`, path: "./ruleset/cn-ip.mrs", interval: 86400 },
  };

  // 5. 生成自顶向下短路规则（含境外 QUIC/UDP 443 拦截防卡顿示例）
  config.rules = [
    "RULE-SET,private,DIRECT",
    "AND,((NETWORK,UDP),(DST-PORT,443),(NOT,((GEOIP,CN)))),REJECT",
    "RULE-SET,ai,🤖 AI 服务",
    "RULE-SET,netflix,🎬 流媒体解锁",
    "RULE-SET,youtube,🎬 流媒体解锁",
    "RULE-SET,cn_domain,DIRECT",
    "RULE-SET,cn_ip,DIRECT,no-resolve",
    "MATCH,🚀 节点选择",
  ];

  return config;
}
```

> **调试提示**：编写或修改完扩展脚本后，务必在 Clash Verge Rev 界面中检查脚本执行结果（右键订阅 -> 查看合并后配置，或点击顶部测试校验图标）。若脚本存在语法错误或引用了不存在的策略组名称，Clash Verge Rev 会自动拦截生效并弹出精确的报错行号，防止损坏当前可用网络。

### 4. 进阶扩展实战：通过脚本自动注入链式落地（`dialer-proxy`）应对高风控业务

对于从事跨境电商、海外社媒运营或重度依赖原生住宅 IP 访问 AI 与流媒体的进阶用户，单靠公共共享节点往往面临出口 IP 滥用、频繁弹出人机验证甚至账号风控的困扰；而直接从本地宽带直连纯净静态住宅 IP（或小众原生落地机），又常面临晚高峰丢包严重、延迟高达 300ms 以上的网络瓶颈。

借助 Clash Verge Rev 的全局 JavaScript 扩展脚本与 Mihomo 原生的 `dialer-proxy`（前置代理拨号器）字段，可以轻松实现“**每次更新商业订阅后，自动将自有纯净静态住宅/原生落地节点挂载到高速中转策略组之后**”的零维护链路编排：

1. 在 `main(config)` 函数中，向 `config.proxies` 数组追加你的私有落地节点对象（例如 SOCKS5 或 Shadowsocks 落地节点），并在该节点对象中显式写入 `"dialer-proxy": "🚀 节点选择"`（或指定指向 `"🇭🇰 香港自动"` / `"🇯🇵 日本自动"` 等高速中转策略组）。
2. 将该私有落地节点注入到专门的 `"🤖 AI 服务"` 或 `"🛡️ 纯净固定出口"` 策略组中并置为默认选项。
3. 实际发包时，Mihomo 会先通过高速专线/中转策略组建立第一跳隧道，再在隧道内部向你的纯净静态落地机发起第二跳连接。这样既彻底解决了直连落地机的高丢包难题，又保证最终目标网站看到的永远是独享、低风控的纯净静态原生/住宅 IP，且无论前跳订阅如何自动更新，这套链式编排都不会丢失。

需要留意的是，采用链式落地时，**前跳中转节点与后跳落地节点必须同时开启 `udp: true`** 才能正常承载 QUIC 或语音 UDP 流量；此外，由于多了一跳加密封装与路由转发，整体 RTT 会是“本地到前跳 + 前跳到落地”之和，因此应优先选择与落地机地理距离相近的前跳中转（例如香港/日本前跳配美国西岸落地，或新加坡前跳配东南亚落地）。

---

## 十、桌面端性能调优、网络栈适配与多工具协同实战

桌面工作站往往同时运行着开发环境、虚拟机、容器、企业 VPN 与内网穿透工具。要让 Clash Verge Rev 在高负载桌面环境下既保持极低资源占用、又不与其他网络工具“打架”，需要从资源调度、运营商特征与路由隔离三个层面做精细化调优。

### 1. 内存占用与连接响应调优清单

| 调优项 | 推荐配置 | 工程收益与原理说明 |
| :--- | :--- | :--- |
| **日志级别控制** | `log-level: warning` | 避免 `info` 或 `debug` 模式在高频并发请求下持续写入磁盘并阻塞 UI 日志流渲染。 |
| **规则集轻量化** | 使用 `.mrs` 替代 YAML 规则集与全量 GeoSite | 将 Mihomo 内核常驻内存从 80MB–150MB 压降至 25MB–45MB，冷启动提速数倍。 |
| **统一延迟与并发握手** | `unified-delay: true` + `tcp-concurrent: true` | 剔除握手噪声测出真实节点质量；双线/多 IP 节点同时发起 TCP 握手并择优建连，显著降低首屏卡顿。 |
| **开启静默启动** | 设置中启用“静默启动（Silent Start）”与“关闭时最小化到托盘” | 开机时不拉起 WebView 渲染窗口，日常后台运行几乎不占用显卡与内存资源。 |
| **定时订阅间隔** | `interval` 设为 12–24 小时 | 避免过于频繁拉取订阅导致策略组重建与短暂断流。 |

### 2. 三大宽带运营商桌面端实战适配策略

在家庭或办公宽带环境下，不同基础运营商对国际出口协议的干扰与限速特征差异显著，需针对性调整 Clash Verge Rev 的节点策略与协议偏好：

- **中国电信桌面宽带**：晚高峰普通 163 国际出口丢包严重。若订阅包含 BGP 中转或专线节点，优先将其编入 `url-test` 主力组；若仅使用直连节点，应优先选用 Hysteria2 协议，但在发现部分省份电信对跨国大流量 UDP 触发 QoS 限速时，可利用上方脚本中的 `AND,((NETWORK,UDP),(DST-PORT,443),(NOT,((GEOIP,CN)))),REJECT` 规则将浏览器内的 QUIC 流量平滑降级为 TCP TLS 1.3。
- **中国联通桌面宽带**：北方及沿海联通 4837 在日美方向直连吞吐优异，建议在 `🚀 节点选择` 中重点对比日本（JP）与新加坡（SG）低延迟组，并保持 `tolerance: 60` 避免晚间微小抖动导致 SSH 或远程桌面断线。
- **中国移动桌面宽带**：移动家宽普遍分配原生 IPv6 地址且存在较严的 UDP 速率限制。桌面端**强烈建议在全局 Merge 中保持 `ipv6: false`**，否则 Windows/macOS 系统会优先尝试通过本地 IPv6 网卡直连海外双栈网站，绕过 Clash 规则直接触发连接重置（RST）；同时优先选用 443 端口的 VLESS Reality 或 Trojan 协议以规避非标端口限速。

### 3. 开发者多工具协同防冲突方案（WSL2 / Docker / Tailscale / 企业 VPN）

1. **与 WSL2（Windows Subsystem for Linux）协同**
   - **推荐方案（Windows 11 22H2+）**：在 `%UserProfile%\.wslconfig` 中配置 `networkingMode=mirrored`（镜像网络模式）与 `autoProxy=true`。开启镜像网络后，WSL2 与 Windows 宿主机共享同一套网络接口，无论是开启 Clash Verge Rev 的系统代理还是 TUN 模式，WSL2 内的 `apt`、`git`、`docker` 与 `curl` 都能零配置直接享受代理分流，彻底告别传统 NAT 模式下繁琐的 `export http_proxy` 与宿主机防火墙放行操作。
   - **传统 NAT 模式兼容方案**：若使用 Windows 10 或未启用镜像模式，需在 Clash Verge Rev 中开启“允许局域网连接（Allow LAN）”，在 Windows Defender 防火墙放行 `vEthernet (WSL)` 接口访问 7897 端口，或在 TUN 模式下确保未阻断 `172.16.0.0/12` 网段。
2. **与 Tailscale / ZeroTier 等 Mesh 组网工具共存**
   Mesh 组网工具同样依赖虚拟网卡与 `100.64.0.0/10`（CGNAT）网段。若直接开启 Clash Verge Rev 的 `strict-route: true`，容易把 Tailscale 的组网流量强行拽入代理隧道导致内网设备失联。解决之道极为清晰：一是在全局 Merge 的 `tun.route-exclude-address` 中显式排除 `100.64.0.0/10`；二是在 `dns.fake-ip-filter` 中加入 `*.ts.net`（Tailscale MagicDNS 后缀）；三是在规则顶部保留 `IP-CIDR,100.64.0.0/10,DIRECT,no-resolve`。
3. **与 Docker Desktop 及本地开发服务协同**
   前端与后端开发者开启系统代理后，访问 `http://localhost:3000` 或 `http://127.0.0.1:8080` 时偶尔会遇到代理返回 `502 Bad Gateway`。这是因为系统代理绕过列表（System Proxy Bypass）缺失了本机回环地址。请在 Clash Verge Rev 的“设置 -> 系统代理设置 -> 代理绕过”中确认包含 `localhost;127.*;10.*;172.16.*;192.168.*;<local>`，即可确保本地调试流量 100% 直通环回网卡，完全不经过代理端口。
4. **与公司企业 VPN（WireGuard / OpenVPN / Cisco AnyConnect）共存**
   企业 VPN 通常会下发强制全路由或专属内网网段路由。两者同时开启 TUN 模式必然引发默认路由抢占冲突。最佳实践是：连接企业 VPN 办公期间，**关闭 Clash Verge Rev 的 TUN 模式，仅开启系统代理（Rule 模式）**，并在系统代理绕过列表与 `rules` 顶部将公司内网域名后缀（如 `+.corp.example.com`）与内网网段显式设为 `DIRECT`，实现“办公内网走企业 VPN，浏览器海外查资料走代理”的零冲突并行。

### 4. 局域网共享代理（Allow LAN）与多终端安全接入规范

在家庭或小型工作室环境中，若希望让 Nintendo Switch、PS5、iPad 或未安装独立代理软件的测试手机直接借用电脑上的 Clash Verge Rev 实现分流上网，只需开启“设置 -> Clash 设置 -> 允许局域网连接（Allow LAN）”，并在同一 Wi-Fi 下的终端网络设置中将手动 HTTP 代理指向电脑的局域网 IP（如 `192.168.1.50`）与混合端口 `7897` 即可。但在实际部署中必须注意四项工程与安全细节：

- **固定宿主机局域网 IP**：在家庭路由器的 DHCP 静态分配表中为运行 Clash Verge Rev 的电脑绑定固定内网 IP，避免重启路由器后 IP 漂移导致所有终端断网。
- **精准放行宿主机防火墙**：Windows 开启“允许局域网连接”后，若处于“公用网络”配置文件，Windows Defender 防火墙仍会拦截来自局域网其他设备的 7897 端口入站请求。需将当前家庭 Wi-Fi 设为“专用网络”，或为 `verge-mihomo.exe` 添加仅针对专用网络的入站放行规则。
- **严防公共 Wi-Fi 下的无鉴权代理暴露**：在咖啡馆、机场、酒店等不可信公共 Wi-Fi 环境下，**务必立刻关闭 Allow LAN**，或为入站代理配置 `authentication: ["user:strong_password"]` 身份鉴权，否则同一局域网内的任何陌生设备均可直接扫描并白嫖你的代理流量，甚至借你的出口 IP 从事违规操作。
- **严格隔离控制端口**：即便开启了 Allow LAN（允许局域网接入 7897 代理端口），也应保持 `external-controller` 仅监听 `127.0.0.1:9097` 且配置非空 `secret`，切勿将无密码的 API 管理端口暴露给整个局域网。

---

## 十一、安全校验、平滑迁移与高频边缘故障排查手册

### 1. 安装包供应链核验与平台安全放行

随着 Clash Verge Rev 成为桌面端普及度最高的开源客户端，搜索引擎中也开始出现仿冒域名与捆绑挖矿木马的虚假“高速下载器”。部署前必须坚守以下验证红线：

- **唯一官方源**：仅从 GitHub 官方仓库 `clash-verge-rev/clash-verge-rev` 的 Releases 页面获取安装包（Windows 64 位常规选 `x64-setup.exe`，macOS 严格区分 Apple Silicon M 系列 `aarch64.dmg` 与 Intel `x64.dmg`）。
- **哈希完整性验证**：下载后利用 PowerShell 执行 `Get-FileHash .\Clash.Verge_*.exe -Algorithm SHA256` 核对官方 Release 校验值。
- **macOS Gatekeeper“已损坏”提示的正确处理**：由于开源个人/社区项目通常不购买商业 Apple Developer ID 公证证书，macOS 首次启动时会触发隔离属性拦截并误报“已损坏，无法打开”。在**确认文件确实来自官方 GitHub Releases 且校验通过**的前提下，可打开终端执行 `sudo xattr -r -d com.apple.quarantine "/Applications/Clash Verge.app"` 移除隔离标记即可正常启动。

### 2. 从已停更 Clash for Windows（CFW）无损迁移检查清单

仍在使用旧版 CFW 的用户，建议严格按以下五步完成安全切换，避免残留代理设置导致断网或旧服务冲突：

1. **备份原始资产**：先从 CFW 的 Profiles 目录或原服务商后台完整导出原始订阅 URL；若此前编写过 CFW `Parsers`（预处理规则），将其核心自定义规则文本另存备查。
2. **优雅关闭并卸载 CFW**：在 CFW 界面中**先关闭“System Proxy（系统代理）”、“TUN Mode”与“Start with Windows（开机自启）”**，若曾安装过 CFW Service Mode 亦需先点击 Uninstall 卸载服务，再彻底退出并卸载 CFW 主程序。
3. **检查系统代理残留**：打开 Windows“设置 -> 网络和 Internet -> 代理”，确认“使用代理服务器”处于关闭状态，且不存在指向 `127.0.0.1:7890` 的残留配置。
4. **部署 Clash Verge Rev 并导入订阅**：安装最新版 Clash Verge Rev，在“订阅”页粘贴原始订阅 URL 拉取配置，随后按需应用上文第九节的全局 Merge 与 Script 覆写（替代旧版 CFW Parsers）。
5. **切换默认端口认知**：注意 Clash Verge Rev 默认混合端口为 `7897`（旧版 CFW 默认为 `7890`）。如果你曾在 Git、终端环境变量、IDE 或浏览器插件中硬编码过 `http://127.0.0.1:7890`，请同步更新为 `7897`，或在 Clash Verge Rev 端口设置中按需自定义。

### 3. 高频边缘故障排查决策表

当桌面端出现疑难网络异常时，可对照下表快速定位根因并执行修复（基础节点连通性诊断亦可同步参考 [连接失败排障指南](/troubleshooting/connection-failure/) 与 [网络诊断实验室](/lab/)）：

| 异常现象 | 底层根因定位 | 精准排查与修复步骤 |
| :--- | :--- | :--- |
| **卸载或关闭软件后，整个电脑无法打开任何网页** | 软件非正常崩溃或强杀进程，导致系统代理仍残留指向 `127.0.0.1:7897`，或 macOS 网卡残留了 `198.18.0.2` 虚拟 DNS。 | Windows：进入系统代理设置手动关闭代理开关；macOS：在网络设置中关闭代理并清空自定义 DNS 列表后重试。 |
| **开启 TUN 模式后，微信/QQ 图片加载慢、网银盾或特定国产软件闪退** | 对应应用依赖真实本地 IP 或安全控件检测到了虚拟网卡路由变化，或被分配了 Fake-IP 导致本地校验失败。 | 将相关域名加入 `fake-ip-filter`；若为极少数反作弊或网银控件，可在规则顶部添加 `PROCESS-NAME,xxx.exe,DIRECT` 放行，或使用该软件时临时切回系统代理模式。 |
| **订阅导入报错 `timeout`、`EOF` 或 TLS 证书校验失败** | 1. 订阅域名被本地宽带 DNS 污染或阻断；<br>2. 本地系统时钟不准导致 TLS 证书有效期校验失败。 | 先校准操作系统自动对时；在导入订阅时打开高级选项，尝试勾选“使用系统代理更新”或向服务商获取备用订阅域名，必要时切换移动热点完成首次拉取。 |
| **开启代理后，浏览器的海外网站正常，但终端 `git` / `npm` / `python` 全部超时** | 当前仅开启了“系统代理”，命令行工具未读取系统代理配置。 | 方案一：在 Clash Verge Rev 中安装服务模式并开启 **TUN 模式**（最省心）；方案二：在终端执行 `export http_proxy=http://127.0.0.1:7897 https_proxy=http://127.0.0.1:7897` 临时注入环境变量。 |
| **切换节点或更新订阅后，已打开的 AI 网页或下载任务依然走旧节点** | 浏览器或应用复用了既有的 TCP/QUIC 长连接，Mihomo 规则匹配仅在新建连接时触发。 | 打开 Clash Verge Rev 的“连接（Connections）”面板，点击右上角“关闭全部连接（Close All）”强制断开旧会话，刷新网页即可立即生效。 |

### 4. Linux 桌面发行版（Wayland / GNOME / KDE）专属适配与显卡渲染排障

相比 Windows 与 macOS 的高度统一，Linux 桌面生态存在发行版碎片化、显示协议切换（X11 与 Wayland 并存）以及系统托盘规范不统一等特有挑战。在 Ubuntu、Debian、Arch Linux 或 Fedora 上部署 Clash Verge Rev 时，以下工程经验可规避绝大多数桌面端疑难杂症：

- **安装包形态选型建议**：优先选择发行版原生格式（Debian/Ubuntu 选 `.deb`，Fedora/openSUSE 选 `.rpm`，Arch Linux 通过社区包管理构建）而非便携式 `.AppImage`。原生安装包能够完整注册 systemd 服务单元与桌面 `.desktop` 启动项，且与系统代理（GNOME GSettings / KDE KConfig）的集成度显著高于沙箱化的 AppImage。
- **NVIDIA 显卡 + Wayland 环境下的白屏/花屏修复**：部分使用 NVIDIA 专有闭源驱动并运行 Wayland 会话的 Linux 桌面用户，在打开 Tauri（WebKitGTK）窗口时可能遭遇界面纯白、无法渲染或 GPU 进程崩溃。这属于 WebKitGTK DMA-BUF 硬件渲染与驱动的兼容性问题，只需在启动命令或 `.desktop` 文件的 `Exec=` 前注入环境变量 `WEBKIT_DISABLE_DMABUF_RENDERER=1` 即可彻底恢复清晰渲染。
- **GNOME 桌面缺失系统托盘图标**：新版 GNOME Shell 默认移除了传统状态栏托盘支持，导致关闭 Clash Verge Rev 主窗口后找不到后台入口。只需在 GNOME 扩展商店安装并启用 `AppIndicator and KStatusNotifierItem Support` 扩展，即可恢复完整的托盘快捷切换菜单。

### 5. 科学解读测速指标与内置诊断工作流

许多桌面用户习惯仅凭代理页面上的一次性测速数字（如 `52ms` 或 `Timeout`）来评判节点优劣，这在实际网络工程中往往存在明显误导。理解 Clash Verge Rev 测速机制的底层含义，才能做出准确的节点决策：

1. **URL-Test 并非传统 ICMP Ping**：Clash Verge Rev 的节点测速默认向 `https://www.gstatic.com/generate_204`（或自定义的 `https://cp.cloudflare.com/generate_204`）发起一次完整的经由代理隧道的 HTTP/HTTPS 请求，计算从发出请求到收到 `204 No Content` 响应头的总耗时。开启 `unified-delay: true` 后，内核会先建立一次隧道握手再发起二次探测，从而剔除冷启动 TCP/TLS 握手的干扰，测出的数值更接近真实浏览网页时的连续响应延迟。
2. **低延迟不等于高吞吐或低风控**：某些中转节点虽然到测速探针只有 35ms，但在晚高峰可能存在严峻的带宽拥塞或出口 IP 被大面积拉黑；反之，部分美国西岸原生住宅落地节点虽然地理物理延迟在 150ms–180ms 左右，却能极速无验证访问所有 AI 与流媒体服务。因此，测速数值仅用于剔除彻底不可用的 `Timeout` 节点与同地区横向优选，跨地区选型仍需结合业务场景与出口 IP 质量综合评估（延展阅读：[延迟、丢包与路由质量深度解析](/knowledge/latency-packet-loss/)）。
3. **DNS 泄露与 WebRTC 暴露闭环自检**：完成全部 Merge 覆写与 TUN 配置后，应通过专业网络诊断页面（或 [网络诊断实验室](/lab/)）核验三项核心指标：① **出口 IP 归属地与类型**是否与当前所选节点一致（区分原生 IP、广播 IP、机房 IP 与住宅 IP）；② **DNS 出口列表**中是否仅出现节点所在地区上游 DNS（如 Cloudflare / Google）而彻底消除了本地国内宽带运营商 DNS；③ **WebRTC 探测**是否已屏蔽本地内网 IP 与真实公网 IP 泄露（Chrome / Edge 用户可配合关闭非代理 UDP 路由，Firefox 用户可在 `about:config` 中将 `media.peerconnection.enabled` 按需管控）。此外，建议在日常使用中将 Clash Verge Rev 的“规则（Rules）”与“日志（Logs）”页面作为第一排查现场：当某个新网站访问异常时，先在连接面板筛选该域名观察实际命中的规则行与转发链，通常半分钟内即可明确究竟是规则缺失、Fake-IP 过滤遗漏还是上游节点瞬断，避免盲目重装软件或随意更换订阅配置。

通过 Tauri 轻量架构、服务模式 TUN 提权与非侵入式 Merge/Script 覆写体系，Clash Verge Rev 已经将原本晦涩的底层代理运维转化为可复用、可审计、跨平台一致的现代化桌面工作流。掌握上述架构细节与排障规范，即可在日常办公、AI 开发与跨国网络访问中获得长期稳定的工程体验。
