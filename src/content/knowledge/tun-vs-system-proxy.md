---
title: "TUN 模式与系统代理深度对比：彻底搞懂规则模式与全局模式"
description: "清晰对比 HTTP/SOCKS5 系统代理与 TUN 虚拟网卡模式的底层原理，解决终端、Git、Cursor 与桌面 AI 客户端不走代理的痛点。"
category: "网络协议"
section: "knowledge"
keywords:
  - "TUN模式"
  - "系统代理"
  - "代理设置"
  - "Clash规则模式和全局模式区别"
directAnswer: "系统代理仅通知支持代理设置的软件（主要是浏览器）将流量转发给客户端；而 TUN 模式在操作系统内核层创建一张虚拟网卡，直接接管所有应用、终端命令行（Git/npm/pip）、桌面 AI IDE（Cursor/VS Code）与游戏的全部流量。日常上网两者均应配合“规则模式（Rule）”使用。"
publishedAt: "2026-12-05"
updatedAt: "2026-12-05"
readingTime: "约 22 分钟"
featured: true
schemaType: "TechArticle"
faqs:
  - q: "平时应该一直开着 TUN 模式，还是只开系统代理？"
    a: "如果只用浏览器上网，开启系统代理最省资源且兼容性最好；如果你是开发者，经常在终端运行 git/curl/docker 或使用 Cursor 等桌面 AI 客户端，开启 TUN 模式可以一步到位省去繁琐的环境变量配置。"
  - q: "规则模式（Rule）和全局模式（Global）有什么区别？"
    a: "规则模式依据分流表自动让国内网站直连、海外网站走代理，是 99% 日常场景的首选；全局模式强制所有流量（含国内微信、淘宝、B 站）绕道海外节点，既拖慢国内速度又浪费套餐流量，仅在排查规则遗漏时临时使用。"
  - q: "为什么已经切换成全局模式（Global），终端里的 git clone 和 curl 还是连不上 GitHub？"
    a: "因为“全局模式”控制的是流量进入代理核心后的转发策略，而不是流量如何进入代理核心。在仅开启“系统代理”的情况下，绝大多数终端命令行工具默认不读取操作系统代理设置，流量根本没进入客户端；需要开启 TUN 模式或手动配置 HTTP_PROXY 环境变量。"
  - q: "开启 TUN 模式后公司 VPN、Tailscale 或 WSL2 断网了怎么办？"
    a: "这是多张虚拟网卡争夺系统默认路由表或 strict-route 拦截导致的冲突。可在 TUN 配置中将企业 VPN 网段、Tailscale 的 100.64.0.0/10 网段加入 route-exclude-address，或在连公司 VPN 期间临时切回系统代理模式。"
relatedLinks:
  - label: "ChatGPT / Claude / Cursor 访问指南"
    href: "/knowledge/ai-access-guide/"
  - label: "Clash Verge Rev 教程（含服务模式 TUN）"
    href: "/clients/clash-verge/"
  - label: "代理网络中的 DNS 污染、Fake-IP 与防泄露完整指南"
    href: "/knowledge/dns-guide/"
---

几乎每一位刚接触现代代理工具的用户或开发者，都曾被同一个经典现象困扰过：**客户端明明显示已连接，浏览器打开 Google 和 YouTube 丝滑流畅，但一回到终端执行 `git clone`、`npm install`、`pip install`，或者打开桌面版 Cursor、VS Code Copilot、Discord 与海外游戏客户端，却立刻报错 `Connection timed out` 或 `Failed to connect`。**

更有不少人看到这个问题后，第一反应是把客户端从“规则模式（Rule）”切换成“全局模式（Global）”，结果发现——终端依然连不上，反而连原本流畅的国内微信、淘宝、B 站也跟着变卡了。

出现这种困惑的根本原因，在于混淆了代理网络中**两个完全正交的维度**：

1. **流量接管方式（系统代理 vs TUN 虚拟网卡）**：决定操作系统里的**哪些应用程序**会把网络流量交给代理客户端处理；
2. **出站路由模式（Rule 规则 / Global 全局 / Direct 直连）**：决定流量**进入代理客户端之后**，代理核心是放行直连，还是转发到海外节点。

如果某个程序的流量在第一关就根本没进入代理客户端，那么第二关无论切到规则模式还是全局模式，都对它毫无作用。本文将从操作系统网络栈、路由表、协议栈（`system` / `gvisor` / `mixed`）、防环路机制，到 Mihomo（原 Clash.Meta）与 sing-box 的生产级配置、Windows/macOS/Linux 三平台实操以及与企业 VPN/WSL2/Docker 共存的排障方法，为你彻底建立清晰、严谨的底层认知。

---

## 一、系统代理（System Proxy）的底层机制与天然局限

### 1.1 系统代理本质上只是一张“公告栏”

很多人误以为打开客户端的“系统代理（System Proxy）”开关后，操作系统就会强制把全机流量重定向到代理端口（如 `127.0.0.1:7897`）。事实并非如此。

在底层实现上，开启系统代理所做的事情非常温和——客户端只是向操作系统的配置存储写入了一条**“建议使用的代理服务器地址”**：
- **Windows**：修改注册表路径 `HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings` 下的 `ProxyEnable=1`、`ProxyServer=127.0.0.1:7897` 与 `ProxyOverride`（绕过列表）；
- **macOS**：调用 `networksetup -setwebproxy` 与 `-setsecurewebproxy` / `-setsocksfirewallproxy` 修改当前活动网络服务的代理配置（可通过 `scutil --proxy` 查看）；
- **Linux（GNOME/KDE 等桌面环境）**：通过 `gsettings` 写入桌面环境代理配置，或依赖用户手动导出环境变量。

关键点在于：**系统代理不具备任何内核级的强制拦截能力**。一个应用程序是否遵守这条配置，完全取决于该软件开发者在编写网络请求代码时，有没有主动调用系统 API 去读取这份“公告栏”：

```text
【系统代理模式下的数据流分化】

Chrome / Edge / Safari ──▶ 主动读取系统代理配置 ──▶ 127.0.0.1:7897 (代理核心) ──▶ 规则分流 ──▶ 出站
                                                        ▲
Git / curl / Python / Go ──▶ 默认忽略系统代理 ─────────╳  (直接走物理网卡直连，根本不进客户端！)
                                                        ▲
Cursor / 游戏 / UDP 语音 ──▶ 部分子进程或 UDP 绕过 ────╳  (直连失败或丢包超时)
```

### 1.2 混合端口（Mixed Port）如何同时承载 HTTP 与 SOCKS5

现代客户端（如 [Clash Verge Rev](/clients/clash-verge/) 使用的 Mihomo 内核，或 sing-box）通常默认监听一个本地混合端口（`mixed-port`，常见为 `7897` 或 `7890`）。当应用向该端口建立 TCP 连接时，核心会检查收到的第一个字节：
- 如果首字节是 `0x05`（或 `0x04`），内核立即按 **SOCKS5（或 SOCKS4）** 协议握手处理；
- 如果首字节是 ASCII 文本（如 `CONNECT`、`GET`、`POST`），内核则按 **HTTP / HTTPS 代理**协议处理。

在 HTTPS 场景下，浏览器会向本地代理发送 `CONNECT target.com:443 HTTP/1.1` 请求，代理核心收到目标域名与端口后建立隧道，回复 `200 Connection Established`，此后浏览器与目标站点之间端到端的 TLS 加密字节流就在隧道内透明透传。

### 1.3 系统代理的三大结构性短板

尽管系统代理极其轻量、无需管理员权限、对系统路由表零侵入，但它在以下三类场景存在无法根治的先天短板：

1. **大量开发工具与底层运行时默认无视系统代理**：`curl`、`wget`、`ssh`、`git`、`docker`、Go/Rust/Python 标准库脚本以及大部分终端 CLI 工具（包括 Claude Code、OpenAI CLI 等），在未显式读取环境变量 `HTTPS_PROXY` 的情况下，都会直接调用内核 Socket 连接公网。
2. **HTTP 系统代理天生不支持 UDP**：HTTP 代理基于 TCP 构建，无法承载 UDP 数据包。这意味着所有基于 UDP 的现代协议——包括 **QUIC / HTTP/3**、**WebRTC 实时音视频通话**、**游戏联机同步**以及**原生 UDP 53 DNS 请求**——都无法通过标准 HTTP 系统代理转发（即使 SOCKS5 协议理论上支持 `UDP ASSOCIATE`，绝大多数桌面软件和浏览器也并未完整实现 SOCKS5 UDP 代理）。
3. **跨进程与子进程继承断裂**：以 Cursor、VS Code、Electron 桌面端为代表的现代软件，主界面进程可能读取了系统代理，但后台拉起的语言服务器（LSP）、Node.js 扩展宿主、Python 虚拟环境或终端子进程往往不会完整继承代理配置，从而出现“界面能登录，但插件装不上、模型请求超时”的割裂现象。

### 1.4 PAC 自动代理与浏览器代理扩展的定位及冲突陷阱

在系统代理的语境下，很多老用户还接触过 **PAC（Proxy Auto-Config）模式** 与浏览器扩展（如 SwitchyOmega / ZeroOmega）。理清它们与现代代理客户端的关系，可以避免大量诡异的网络故障：

- **PAC 模式的本质与式微**：PAC 是一段由浏览器执行的 JavaScript 函数 `FindProxyForURL(url, host)`，浏览器每次访问网页前先由脚本判断该直连还是走代理端口。它诞生于客户端规则引擎尚不成熟的早期年代，如今存在明显局限——无法识别 GeoIP、无法做进程分流、更新规则滞后、且依然只对支持 PAC 的浏览器有效。在 Mihomo 与 sing-box 已经内置毫秒级高性能规则引擎的今天，**不再建议叠加 PAC 模式**，直接使用标准的“系统代理 + 规则模式（Rule）”或“TUN + 规则模式”即可。
- **浏览器代理扩展的常见冲突**：如果你在 Chrome 里安装了 SwitchyOmega 并选择了“自定义代理情景模式”，它会**覆盖并接管**操作系统的系统代理设置。一旦你在客户端里修改了监听端口、切换了 TUN 模式或关闭了客户端，扩展里写死的旧端口就会导致整个浏览器断网。
- **何时才适合使用浏览器代理扩展？** 唯一推荐的高级场景是**多配置文件地域隔离**：例如你需要同时在两个 Chrome 窗口里，一个窗口日常 Rule 分流，另一个独立 Profile 通过扩展指向代理核心额外暴露的独立入口端口（如专门绑定美国住宅落地的 `socks5://127.0.0.1:7898`），用于跨境电商或独立账号环境隔离。除此之外的普通上网场景，建议卸载或停用浏览器代理扩展，保持单一控制平面。

---

## 二、TUN 虚拟网卡模式的内核级原理与路由接管

为了彻底解决系统代理“管不住不听话的程序”和“管不了 UDP”的痛点，现代代理客户端全面引入了 **TUN（Network TUNnel）虚拟网卡模式**。

### 2.1 三层虚拟网卡：为什么所有程序都无法绕过 TUN

在 OSI 网络模型中，系统代理工作在最高层的**应用层（第 7 层）**，而 TUN 模式直接下沉到了操作系统的**网络层（第 3 层，IP 层）**。顺带一提，虚拟网卡分为两类：**TUN** 处理三层 IP 数据包（点对点逻辑，开销低，是代理与 VPN 的绝对主流），而 **TAP** 模拟二层以太网帧（含 MAC 地址与广播帧，仅在极少数二层桥接场景使用）。

当你开启 TUN 模式时，代理核心会向操作系统内核注册一张虚拟网卡（例如 Windows 上的 `Wintun` 适配器、macOS 上的 `utunX`、Linux 上的 `tun0`），并修改操作系统的内核路由表，将默认流量引向这张虚拟网卡：

```text
任意应用程序 (浏览器 / Git / Cursor / 游戏 / UDP)
       │
       ▼  (普通 Socket 读写，应用完全无感知！)
操作系统内核协议栈 (IP 层路由判决)
       │
       ├─▶ 命中局域网直连路由 (如 192.168.1.0/24) ──▶ 物理网卡 (Wi-Fi / 以太网)
       │
       └─▶ 命中 TUN 接管路由 (0.0.0.0/1 & 128.0.0.0/1 或低 Metric 默认路由)
              │
              ▼
        TUN 虚拟网卡 (Wintun / utun / /dev/net/tun)
              │  (将原始三层 IP 包读入用户态)
              ▼
    代理核心用户态协议栈 (Mihomo / sing-box: system / gvisor / mixed)
              │  (重组 TCP 流 / 提取 UDP 报文 + 劫持 53 端口进内置 DNS)
              ▼
        规则引擎匹配 (DOMAIN / GEOSITE / IP-CIDR / PROCESS-NAME)
              │
       ┌──────┴──────────────────────────────────────┐
       ▼                                             ▼
   [命中 DIRECT]                                 [命中 PROXY]
  绑定物理网卡发出                              加密封装 (VLESS / Trojan / Hysteria2 等)
  (绕过 TUN 防环路)                             绑定物理网卡发往远端代理节点
```

从这条链路可以清楚看到 TUN 模式的降维打击能力：无论上层软件是用 C++、Rust、Go、Python 还是 Electron 写的，只要它要往公网发 IP 数据包（无论是 TCP、UDP 还是 ICMP），**都必须经过操作系统内核的路由表**。软件本身甚至完全不知道自己正处于代理环境中，真正实现了**应用零感知、全协议（含 UDP）接管**。

### 2.2 核心玄机：TUN 接管全机流量后为何不会发生“路由死循环”

很多对网络原理有思考的读者会立刻提出一个尖锐的问题：
> “既然 TUN 虚拟网卡把发往公网 `0.0.0.0/0` 的所有 IP 包都吸进了代理核心，那么代理核心自己把数据包加密之后，准备发往海外机场节点服务器（同样是一个公网 IP）时，这个外层密文包难道不会再次命中默认路由、被吸回 TUN 网卡，陷入无限死循环吗？”

这正是 TUN 引擎最核心的工程设计——**防路由环路（Routing Loop Prevention）**。不同操作系统通过各自专属的内核机制把“代理核心自己发出的物理出站包”与“普通应用的流量”隔离开来：

- **Windows（接口绑定 `IP_UNICAST_IF` / 路由 Metric 隔离）**：Mihomo 与 sing-box 开启 `auto-detect-interface: true` 后，会自动探测默认物理出口网卡（例如以太网或 Wi-Fi 的 Interface Index）。当代理核心自身向外建立连接（无论是 `DIRECT` 直连还是连接海外代理节点）时，会对出站 Socket 显式调用底层选项绑定到物理网卡接口，从而绕开 TUN 虚拟网卡的默认路由。
- **macOS（`IP_BOUND_IF` 套接字绑定）**：与 Windows 类似，核心通过 `IP_BOUND_IF`（IPv4）与 `IPV6_BOUND_IF`（IPv6）将自身出站 Socket 强制锚定到默认物理网卡（如 `en0`），确保密文包直出物理网关。
- **Linux（`SO_BINDTODEVICE` 或 `fwmark` 策略路由表）**：Linux 拥有极其强大的策略路由（Policy Routing）。代理核心会为自己发出的所有出站数据包打上一个特定的内核防火墙标记（`routing-mark` / `fwmark`，例如 `0x100`），同时添加一条 `ip rule` 规则：凡是带有该标记的数据包直接查询主路由表（`main`）走物理网卡；不带标记的普通应用包则查询自定义策略路由表送入 `tun0`。此外，高阶用法还可开启 `auto-redirect` 结合 `nftables` 实现更高吞吐的透明转发。

### 2.3 TUN 三大协议栈（`system` vs `gvisor` vs `mixed`）深度选型

数据包从 TUN 网卡被读入代理核心时，是原始的三层 IP 报文，而代理核心需要把它们还原成四层的 TCP 流或 UDP 会话才能进行规则分流与隧道封装。完成这一步转换的组件称为 **TUN Stack（用户态/系统态协议栈）**，在 Mihomo 和 sing-box 中主要有三种实现：

| 协议栈类型 | 底层工作原理 | 吞吐性能与 CPU 占用 | 兼容性与稳定性特征 | 适用场景推荐 |
| --- | --- | --- | --- | --- |
| **`system`** | 直接借助操作系统原生 TCP/IP 协议栈处理数据流重组，通过本地环回或内核协同转发 | **吞吐最高、延迟最低、内存占用最小** | 在 Windows 上偶尔易受第三方安全软件/防火墙规则干扰，部分极端并发下可能出现端口耗尽 | Linux 服务器/软路由、macOS、追求极限千兆跑速且无严格杀软干扰的 Windows |
| **`gvisor`** | 在代理核心内部完整运行一套由 Google 开源的纯用户态 Go 语言 TCP/IP 协议栈（netstack） | CPU 与内存占用略高于 `system`，但在现代多核 CPU 上仍轻松跑满数百兆至千兆 | **兼容性与隔离度最高**，完全绕开宿主机复杂的安全软件 TCP 拦截，UDP 处理极稳 | 装有严格企业终端防护软件（EDR/杀软）的 Windows，或 `system` 栈出现异常断流时的稳妥方案 |
| **`mixed`** | **混合架构**：TCP 流量走高性能的 `system` 栈，UDP 流量走兼容性更好的 `gvisor` 栈 | **综合最优**（兼具高 TCP 吞吐与稳健 UDP 转发） | 平衡了性能与稳定性，是当前桌面端最主流的默认选择 | **绝大多数 Windows / macOS / Linux 用户的默认推荐首选** |

### 2.4 TUN 与进程分流（`PROCESS-NAME`）的黄金组合

系统代理模式下，由于所有流量都是由浏览器或应用主动连到 `127.0.0.1:7897`，部分场景下代理核心很难精细控制后台下载软件的行为；而开启 TUN 模式后，代理核心在截获数据包时可以直接向操作系统内核查询该四元组（源 IP/端口、目的 IP/端口）对应的**宿主进程名（`PROCESS-NAME`）与完整路径（`PROCESS-PATH`）**（Windows 通过 IP Helper API，Linux 通过 `/proc` 与 netlink socket inode，macOS 通过 `sysctl` 进程表）。

这种按进程分流的能力在实际工程中极具价值，最典型的两类实战场景如下：

1. **大流量 P2P / 下载器强制直连保护**：BT 下载软件（如 qBittorrent、Transmission）或国内网盘客户端在挂机下载时会产生数百 GB 流量，而且海外机场节点普遍严禁 BT/PT 流量（容易触发机房 DMCA 版权投诉导致节点被封）。在规则顶部显式加上 `PROCESS-NAME,qbittorrent.exe,DIRECT`（macOS/Linux 对应进程名 `qbittorrent`），即使开启了 TUN 模式甚至临时切到复杂规则集，BT 流量也会稳稳留在本地直连，既省套餐流量又不触发节点风控。
2. **特定桌面 AI 工具定向绑定单一地区节点**：例如你可以为 `PROCESS-NAME,Cursor.exe,AI-US` 或 `PROCESS-NAME,Claude.exe,AI-JP` 单独指定策略组，无论该桌面软件后台悄悄请求了哪个冷门遥测域名或静态资源 CDN，所有连接都会统一从同一个干净的落地 IP 出去，彻底杜绝因部分域名漏在 `AI` 规则外而造成的“同一账号同时出现中国 IP 和美国 IP”的风控隐患。

需要注意，进程名匹配存在少量系统调用开销（尤其是短连接极度密集时），因此 Mihomo 与 sing-box 通常允许在软路由等无需进程匹配的场景关闭 `find-process-mode: off`，而在个人桌面电脑上保持 `strict` 或默认开启即可。

---

## 三、系统代理 vs TUN 虚拟网卡十维全景对比

为了帮助你在日常使用、开发调试和办公环境之间做出最理性的权衡，下表从十个工程维度完整对比两种接管机制：

| 对比维度 | 系统代理（System Proxy） | TUN 虚拟网卡模式（Virtual NIC） |
| --- | --- | --- |
| **工作层级** | 应用层（HTTP / SOCKS5 本地监听端口） | 网络层（三层虚拟网卡 + 操作系统路由表接管） |
| **浏览器支持（Chrome/Edge/Safari）** | 完美支持，开箱即用 | 完美支持（建议关闭系统代理避免重复经手，或仅开 TUN） |
| **终端命令行（Git/curl/npm/pip/uv/CLI）** | 默认忽略，必须手动配置环境变量或工具专属 proxy | **全自动无缝接管**，无需修改任何项目或终端配置 |
| **桌面 AI 工具（Cursor / Claude Code / VS Code）** | 主窗口常可用，但插件、LSP、终端子进程极易漏网 | **全链路接管**，彻底消除插件超时与登录回调失败 |
| **UDP 流量（QUIC / 游戏 / 语音 / DNS）** | 基本不支持（HTTP 代理仅限 TCP） | **完整原生支持**（配合支持 UDP 的协议如 Hysteria2/VLESS/Trojan） |
| **DNS 接管与防泄露能力** | 仅对经由代理端口发出的域名请求有效，其余流量走系统原 DNS | 可在三层直接劫持 53 端口并配合 [Fake-IP DNS](/knowledge/dns-guide/) 形成全机防泄露闭环 |
| **系统权限要求** | 普通标准用户权限即可 | Windows 需安装 **Service Mode** 或管理员运行；macOS/Linux 需授权提权 |
| **CPU 与内存开销** | 极低（无需拆解/重组三层 IP 报文） | 略高于系统代理（现代电脑几乎无体感差异，百兆以上高速下载时 CPU 占用微升） |
| **与企业 VPN / 游戏加速器共存性** | **极佳**（不改动系统路由表，几乎不与企业 VPN 冲突） | 较敏感（多张虚拟网卡易抢夺默认路由，需配置 `route-exclude-address` 豁免） |
| **异常崩溃后的残留风险** | 若客户端非正常崩溃未清理注册表，可能导致浏览器断网（需手动关闭系统代理） | 虚拟网卡随进程销毁自动卸载，系统路由表通常自动恢复，残留概率反而更低 |

> **一个常见实操疑问：可以同时开启“系统代理”和“TUN 模式”吗？**
> 技术上两者同时开启一般不会直接报错，因为指向 `127.0.0.1:7897` 的环回流量不会被 TUN 拦截，浏览器会先走系统代理进核心，而终端等不认系统代理的程序会走 TUN 进核心。但从工程整洁度出发，**开启 TUN 模式后完全可以关闭系统代理开关**，既能避免部分软件因同时检测到代理环境变量和虚拟网卡而产生迷惑行为，也能减少一次不必要的环回封装。唯一例外是当你希望在浏览器里使用某些依赖 HTTP 代理端口的抓包工具或特殊扩展时，再考虑按需配合。

---

## 四、Mihomo 与 sing-box 生产级 TUN 配置实战

不同内核在 TUN 参数命名与默认行为上略有差异。下面分别给出 **Mihomo（原 Clash.Meta）** 与 **sing-box** 的生产级配置片段，并拆解每一个容易踩坑的关键字段。

### 4.1 Mihomo（Clash Verge Rev / OpenClash 等）YAML 配置参考

```yaml
tun:
  enable: true
  stack: mixed                    # 推荐 mixed（TCP 走 system，UDP 走 gvisor）
  auto-route: true                # 自动配置系统路由表接管流量
  auto-redirect: false            # 仅 Linux 下建议开启，利用 nftables 提升转发性能
  auto-detect-interface: true     # 自动探测默认物理出口网卡，防止路由死循环
  dns-hijack:
    - "any:53"                    # 劫持发往任意目标 53 端口的明文 DNS 流量
    - "tcp://any:53"
  strict-route: false             # 生产环境若需使用 WSL2/虚拟机/局域网互联，建议先设 false
  mtu: 9000                       # 虚拟网卡 MTU，9000 可减少本机用户态拷贝次数；若遇怪异分片问题改回 1500
  gso: true                       # Linux 下启用通用分段卸载，显著提升大流量吞吐
  gso-max-size: 65536
  # 路由排除列表（Split-Tunneling 关键）：以下网段完全不经过 TUN 虚拟网卡
  route-exclude-address:
    - "192.168.0.0/16"            # 家庭/办公局域网
    - "10.0.0.0/8"                # 企业内网常见网段
    - "172.16.0.0/12"             # Docker / WSL2 / 私有内网网段
    - "100.64.0.0/10"             # Tailscale / 运营商 CGNAT 内网网段
    - "fc00::/7"                  # IPv6 唯一本地地址 (ULA)
```

### 4.2 sing-box 现代 JSON 配置参考

```json
{
  "inbounds": [
    {
      "type": "tun",
      "tag": "tun-in",
      "interface_name": "singbox_tun",
      "address": [
        "172.19.0.1/30",
        "fdfe:dcba:9876::1/126"
      ],
      "mtu": 9000,
      "auto_route": true,
      "strict_route": false,
      "stack": "mixed",
      "endpoint_independent_nat": true,
      "route_exclude_address": [
        "192.168.0.0/16",
        "10.0.0.0/8",
        "172.16.0.0/12",
        "100.64.0.0/10"
      ],
      "platform": {
        "http_proxy": {
          "enabled": false,
          "server": "127.0.0.1",
          "server_port": 7897
        }
      }
    }
  ]
}
```

### 4.3 两个最容易引发故障的高级开关解析

1. **`strict-route`（严格路由）的双刃剑**：
   开启 `strict-route: true` 后，代理核心会采取更激进的路由与防火墙规则，彻底堵死物理网卡的直连旁路，从而在 Windows 上强力压制“智能多宿主名称解析（SMHNR）”造成的 DNS 泄露。但代价也很明显：**它经常会顺手阻断局域网内其他设备访问本机、导致 WSL2 / VMware 虚拟机断网，或让企业内网直连资源失联**。因此，若你依赖本地容器、虚拟机或局域网共享，建议保持 `strict-route: false`，通过良好的 [Fake-IP DNS 配置](/knowledge/dns-guide/) 与 `dns-hijack` 来实现防泄露。
2. **`route-exclude-address`（路由豁免 / Split-Tunneling）**：
   很多人把“规则里写 `IP-CIDR,192.168.0.0/16,DIRECT`”和“TUN 里写 `route-exclude-address: [192.168.0.0/16]`”混为一谈，其实两者性能与兼容性天差地别：
   - 写在 `rules` 里的 `DIRECT`，数据包依然会先被吸进 TUN 虚拟网卡 -> 拷贝到用户态代理核心 -> 查完规则后再重新发回物理网卡，白白绕了一圈且可能丢失局域网广播/组播特性；
   - 写在 `route-exclude-address` 里的网段，会直接在操作系统内核路由表层面跳过 TUN，**根本不进入代理核心**，对于局域网 NAS 万兆传输、Tailscale 组网、Docker 容器通信以及公司内网访问具有决定性意义。

### 4.4 MTU、GSO 与“能 Ping 通却打不开网页”的分片黑洞调优

在上面的配置中，你可能会注意到 `mtu: 9000` 这一参数。很多熟悉传统以太网（默认 MTU 1500 字节）的读者会产生疑问：“物理宽带 PPPoE 的 MTU 只有 1492 字节，把虚拟网卡设成 9000 不会导致数据包全部被丢弃吗？”

这里需要区分**本机内部虚拟环路**与**公网物理封装链路**两个阶段：
- **为什么 TUN 设 9000 反而更快？** TUN 虚拟网卡只存在于本机内存中，数据包从操作系统内核流向本地代理核心进程，并不会直接发上公网。将 TUN MTU 设为 `9000`（配合 Linux 下的 `gso: true`），可以让操作系统每次向代理核心交付更大的连续数据块，将每秒系统调用（`read`/`write`）和内核态/用户态上下文切换次数减少 5–6 倍，从而大幅降低高速下载时的 CPU 占用。随后，代理核心重组 TCP 流，再通过正常的系统 Socket（遵循物理网卡 1500/1492 字节 MTU 与 TCP MSS 协商）经由 TLS/QUIC 加密发往远端机场节点。
- **什么时候必须把 TUN MTU 改小（如 `1400` 或 `1280`）？** 如果你在开启 TUN 后遇到极其诡异的“**PMTU 黑洞（Path MTU Discovery Blackhole）**”现象——具体表现为能正常 ping 通、小体积 API 请求正常，但一打开大型 HTTPS 网页就在 TLS 握手阶段卡死，或者上传大文件、打 UDP 语音/游戏时持续断流——这通常说明外层叠加了 PPPoE、4G/5G 蜂窝网、企业 VPN 或 UDP 隧道（如 Hysteria2 / WireGuard），导致 UDP 大包在公网某跳被静默丢弃。此时将 TUN 的 `mtu` 从 `9000` 降至 `1400` 或 IPv6 最小安全值 `1280`，往往能立刻恢复流畅。

---

## 五、Windows / macOS / Linux 三大平台 TUN 部署与诊断实操

不同操作系统的权限模型与虚拟网卡驱动差异极大，以下按平台梳理最关键的部署动作与排查命令。

### 5.1 Windows 平台：Wintun 与 Service Mode（服务模式）

首先必须强调一条生态事实：**原版 Clash for Windows（CFW）已于 2023 年 11 月永久停止维护并删库**，网络上流传的所谓“新版破解版/魔改版 CFW”存在极高的供应链投毒风险。Windows 用户当前应优先选择持续维护的开源客户端，例如基于 Tauri 与 Mihomo 内核的 [Clash Verge Rev](/clients/clash-verge/)，或基于 sing-box 核心的客户端。

在 Windows 上开启 TUN 面临一个经典痛点：创建 Wintun 虚拟网卡与修改系统路由表必须拥有**管理员（Administrator / SYSTEM）权限**。如果每次开机都右键“以管理员身份运行”，不仅会频繁触发烦人的 UAC 弹窗，还会导致开机自启失败。

**标准工程解法——启用 Service Mode（服务模式）**：
1. 在 Clash Verge Rev 的“设置 -> Clash 设置”中，找到 **服务模式（Service Mode）**，点击右侧盾牌图标安装并启动后台系统服务（仅需首次弹窗授权一次）；
2. 服务安装成功后，后台会常驻一个拥有 `SYSTEM` 权限的轻量守护进程专门托管 Mihomo 内核与 Wintun 驱动；
3. 此时主界面仍以普通用户权限运行，开机自动静默启动，直接打开 **TUN 模式** 开关即可瞬间生效。

**Windows 路由表快速自检命令（PowerShell）**：
```powershell
# 查看当前虚拟网卡是否存在（通常名为 Meta / Mihomo / singbox_tun）
Get-NetAdapter | Where-Object { $_.InterfaceDescription -like "*Wintun*" -or $_.Name -like "*Meta*" }

# 查看 IPv4 路由表，确认 0.0.0.0/1 与 128.0.0.0/1 或低 Metric 默认路由已指向 TUN 接口
Get-NetRoute -AddressFamily IPv4 | Sort-Object RouteMetric | Select-Object -First 15 DestinationPrefix, NextHop, InterfaceAlias, RouteMetric
```

### 5.2 macOS 平台：`utun` 接口与授权机制

macOS 内核原生自带 `utun` 虚拟网络接口（无需额外安装第三方驱动），当你开启 TUN 模式时，系统通常会创建一个如 `utun4` 或 `utun5` 的接口。

- **提权授权**：在 Clash Verge Rev 等桌面客户端中，首次开启 TUN 时会弹出 macOS 系统密码框，用于为内置的核心二进制文件授予 `root` / `setuid` 或安装系统 Helper 服务，授权一次即可长期生效。
- **路由与接口诊断命令（Terminal）**：
  ```bash
  # 查看所有 utun 虚拟网卡及其分配的私有地址（如 198.18.0.1 或 172.19.0.1）
  ifconfig | grep -A 4 "^utun"

  # 查看默认路由是否已被 utun 接管（关注 0/1 与 128.0/1 条目）
  netstat -rn -f inet | head -n 20
  ```
- **macOS 特有注意点**：如果同时开启了苹果的 **iCloud 专用代理（Private Relay）** 或系统自带的“防火墙阻止所有传入连接”，可能会与 TUN 虚拟网卡或局部代理转发产生冲突，建议在日常使用代理客户端时关闭 iCloud Private Relay。

### 5.3 Linux 平台：`CAP_NET_ADMIN`、策略路由与 `systemd` 托管

在 Ubuntu、Debian、Arch 等 Linux 桌面或开发机环境下，直接用普通用户启动 Mihomo / sing-box 开启 TUN 会因无权操作 `/dev/net/tun` 与 `netlink` 路由表而报错。不建议直接暴力 `sudo` 跑 GUI 客户端，更规范的做法是**通过 `setcap` 授予最小必要内核能力，或使用 `systemd` 托管内核服务**：

```bash
# 方法一：为内核二进制文件授予最小网络管理能力（无需完整 root）
sudo setcap cap_net_admin,cap_net_bind_service,cap_net_raw+ep /usr/local/bin/mihomo

# 验证 Linux 策略路由表与 TUN 接口状态
ip link show type tun
ip rule show
ip route show table all | head -n 30
```

如果你在 Linux 上使用 sing-box 或 Mihomo 进行高频大流量传输（如拉取大型 Docker 镜像或克隆仓库），可以在配置中开启 `auto-redirect: true`（基于 `nftables`），让内核直接完成部分本地转发而无需在用户态与内核态之间反复拷贝大块数据包，实测吞吐与 CPU 效率均有明显提升。

### 5.4 延伸理解：为什么手机端开启代理时顶部总是显示 “VPN” 图标

许多用户好奇：在 iOS（Shadowrocket / Stash / Loon / Surge / sing-box）或 Android（Clash Meta for Android / sing-box / v2rayNG）上启动代理后，手机状态栏为什么会出现一个“VPN”标志？其实这正是**移动端原生的 TUN 虚拟网卡接管机制**。

出于移动操作系统严格的沙盒安全隔离，普通 App 无权修改系统全局代理或直接操作底层网卡。苹果与谷歌分别提供了官方受控的虚拟网卡接口——iOS 的 **NetworkExtension（`NEPacketTunnelProvider`）** 与 Android 的 **`VpnService`**。移动端代理客户端本质上都是向系统申请创建一条本地三层 TUN 隧道，把手机内所有 App（包括不支持代理设置的原生应用、微信、游戏与后台 SDK）的 IP 数据包全部路由进代理核心，再在本地完成分流与加密出站。这也解释了为什么手机端无法同时开启两个代理软件或同时叠加企业 VPN：移动操作系统在同一时刻只允许存在一个活动的全局 `VpnService` / `NEPacketTunnelProvider` 实例，后启动者会强制挤掉前者。

---

## 六、彻底厘清三大路由模式：Rule、Global 与 Direct

搞懂了“系统代理 vs TUN”如何把流量送进客户端后，我们再来看第二关——客户端主界面最显眼的三个模式按钮：**规则（Rule）**、**全局（Global）**、**直连（Direct）**。

### 6.1 三大模式的精确定义与流量去向

| 出站模式 | 规则引擎行为 | 国内网站（淘宝/微信/B 站） | 海外网站（Google/GitHub/AI） | 适用场景与建议 |
| --- | --- | --- | --- | --- |
| **Rule（规则模式 / 绕过大陆）** | 逐条匹配 `rules`（`DOMAIN` -> `GEOSITE` -> `IP-CIDR` -> `GEOIP` -> `MATCH`） | 命中大陆规则，**直连（DIRECT）**，延迟 5–30 ms，不消耗套餐流量 | 命中海外/AI/流媒体策略组，**走指定代理节点** | **99% 日常与开发场景的唯一长期推荐模式** |
| **Global（全局模式）** | **跳过全部规则匹配**，强制把所有流量（局域网保留段外）交由名为 `GLOBAL` 的策略组转发 | **绕道海外节点再回国**，延迟暴增至 150–300 ms，易触发国内银行/App 异地风控，且双倍消耗套餐流量 | 全部走 `GLOBAL` 所选节点 | **仅用于临时排障**：验证某个冷门海外域名是否因漏在分流规则外而无法访问 |
| **Direct（直连模式）** | 跳过所有代理节点，所有流量强制直接由本地物理网卡发出 | 本地直连 | 本地直连（受限于本地网络环境） | 临时暂停代理转发、排查本地宽带本身是否断网或故障 |

### 6.2 为什么很多人被“全局模式”坑过

新手在遇到某个海外网站打不开时，常常习惯性切到 Global 模式并一直忘切回来，结果引发一系列连锁副作用：
1. **国内 App 触发风控与限流**：微信、支付宝、国内网银、政务服务平台或部分国内游戏检测到登录 IP 来自新加坡或美国机房，轻则频繁弹出滑块验证码、强制重新登录，重则触发账号安全冻结；
2. **套餐流量莫名蒸发**：你在 B 站看一集 4K 视频、在 Steam 下载一个国内 CDN 游戏更新，或者网盘自动后台同步几十 GB 文件，在全局模式下全部绕道海外节点转发，半天就能把月度流量包烧光；
3. **误以为 `GLOBAL` 自动选好了最快节点**：在部分客户端中，切换到全局模式后，你还需要手动进入 `GLOBAL` 策略组点选一个具体海外节点（若 `GLOBAL` 默认停留在 `DIRECT`，开了全局依然等于直连）。

**正确排障姿势**：遇到某个冷门海外小众站点（如某个学术会议官网或小众开源文档站）在 Rule 模式下打不开时，先临时切 30 秒 Global 验证它能否打开。如果 Global 下秒开，说明节点完全健康，只是该域名漏在了分流规则里——此时立刻切回 Rule 模式，并将该域名加入自定义分流规则（如 `DOMAIN-SUFFIX,example.org,PROXY`）即可一劳永逸。

### 6.3 规则模式背后的两种哲学：“白名单模式”与“黑名单模式”

同样都是处于 **Rule（规则模式）**，不同机场订阅或自建规则集的底层兜底逻辑（即规则列表最后一行 `MATCH` 指向哪里）其实分为两大流派，直接决定了你遇到小众新网站时的默认体验：

1. **白名单模式（绕过大陆，兜底 `MATCH,PROXY`）—— 现代绝对主流**：
   逻辑是“凡是明确属于国内的域名（`geosite:cn`）与大陆 IP（`geoip:cn`）走 `DIRECT` 直连，其余一切未明确列出的流量全部默认走 `PROXY`”。
   - **优点**：对开发者与科研/AI 用户极其友好。互联网上每天都有无数新发布的开源项目文档、海外 SaaS 工具、AI 新产品与冷门学术网站，白名单模式无需等你手动更新规则，打开即通；
   - **注意点**：需要保持 `geosite:cn` 与 `geoip:cn` 数据库定期更新，避免个别新注册的国内小众网站误走代理。
2. **黑名单模式（仅代理已知受限名单，兜底 `MATCH,DIRECT`）**：
   逻辑是“只有明确写在海外名单（如 `geosite:geolocation-!cn` / GFWList）里的网站才走 `PROXY`，其余全部直连”。
   - **优点**：对国内各类冷门政企网站、地方银行、小众 App 兼容性 100%，极度节省代理流量；
   - **缺点**：一旦访问新出现的海外工具或未收录的小众技术博客，极易连接超时，必须频繁手动补充自定义规则。

此外，编写自定义规则（或在 Clash Verge Rev 中使用“全局扩展覆写规则 / Prepend Rules”）时，务必牢记规则引擎**自上而下、首次命中即停止**的短路匹配原则：
- **最顶部**：放你手动微调的例外规则（如公司内网域名 `DIRECT`、BT 进程 `DIRECT`、指定 AI/开发工具定向走固定地区策略组）；
- **中段**：放广告拦截（按需）、细分业务规则（AI、流媒体、Telegram、GitHub 等）；
- **底段**：放宽泛的 `GEOSITE,cn,DIRECT`、`IP-CIDR,192.168.0.0/16,DIRECT,no-resolve` 与 `GEOIP,CN,DIRECT`；
- **最末尾**：唯一一条 `MATCH,PROXY`（白名单）或 `MATCH,DIRECT`（黑名单）。

只要守住这套分层顺序，Rule 模式就能在“国内极致低延迟”与“海外无感畅通”之间达到近乎完美的平衡。

---

## 七、不开启 TUN 时，开发者的终端显式代理备选方案

在某些受限的企业办公电脑上，IT 部门可能锁定了管理员权限导致无法安装 Wintun 驱动或开启 Service Mode，或者你因需要长时间挂着公司内网 VPN 而不想启用 TUN。此时，只要系统代理（混合端口 `127.0.0.1:7897`）处于运行状态，你依然可以通过精准配置命令行环境变量，让开发工具丝滑走代理。

### 7.1 Shell 终端临时/按需环境变量

切忌把代理变量盲目写死在 `.bashrc` / `.zshrc` 里（否则一关客户端全终端都会报代理连接拒绝），更优雅的做法是写两个一键开关函数：

```bash
# 加入 ~/.zshrc 或 ~/.bashrc（假设客户端混合端口为 7897）
proxy_on() {
  export HTTP_PROXY="http://127.0.0.1:7897"
  export HTTPS_PROXY="http://127.0.0.1:7897"
  export ALL_PROXY="socks5://127.0.0.1:7897"
  export NO_PROXY="localhost,127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,.local,.lan"
  echo "Terminal proxy enabled -> 127.0.0.1:7897"
}

proxy_off() {
  unset HTTP_PROXY HTTPS_PROXY ALL_PROXY http_proxy https_proxy all_proxy NO_PROXY no_proxy
  echo "Terminal proxy disabled"
}
```

Windows PowerShell 对应写法：
```powershell
# 当前终端窗口临时生效
$env:HTTP_PROXY="http://127.0.0.1:7897"
$env:HTTPS_PROXY="http://127.0.0.1:7897"
$env:NO_PROXY="localhost,127.0.0.1,192.168.0.0/16,10.0.0.0/8"
```

### 7.2 Git（HTTPS 与 SSH 协议）独立代理

环境变量只对 `https://github.com/...` 有效，对 `git@github.com:...` 的 **SSH 协议完全无效**。如果不开 TUN 又需要拉取 SSH 协议仓库，可在 `~/.ssh/config` 中配置通过本地代理转发（搭配 GitHub 的 443 端口抗阻断）：

```sshconfig
Host github.com
  Hostname ssh.github.com
  Port 443
  User git
  # macOS / Linux 使用 nc (netcat)：
  ProxyCommand nc -X connect -x 127.0.0.1:7897 %h %p
  # Windows (Git Bash 自带 connect.exe) 可改为：
  # ProxyCommand connect -H 127.0.0.1:7897 %h %p
```

### 7.3 Docker Daemon 拉取海外镜像代理（Linux）

`docker pull` 是由后台守护进程 `dockerd` 发起的，**不会读取当前终端的 `HTTPS_PROXY`**。在不开启 TUN 的 Linux 宿主机上，必须通过 `systemd` drop-in 文件配置守护进程代理：

```ini
# /etc/systemd/system/docker.service.d/http-proxy.conf
[Service]
Environment="HTTP_PROXY=http://127.0.0.1:7897"
Environment="HTTPS_PROXY=http://127.0.0.1:7897"
Environment="NO_PROXY=localhost,127.0.0.1,192.168.0.0/16,10.0.0.0/8"
```
保存后执行 `sudo systemctl daemon-reload && sudo systemctl restart docker` 即可生效。由此也能直观感受到：对于日常频繁切换 Git、Docker、Python、Node.js 与 [Cursor / Claude Code](/knowledge/ai-access-guide/) 的全栈开发者，开启一次 **TUN 模式** 究竟省去了多少零碎维护成本。

### 7.4 Python、Node.js 运行时与包管理器（pip / uv / npm / pnpm）的隐蔽代理差异

即使你在终端执行了 `proxy_on` 导出了 `HTTPS_PROXY`，不同语言生态的运行时对环境变量的尊重程度依然参差不齐，这也是开发者在不开启 TUN 时最常踩坑的地方：

- **Python（`pip` / `uv` / `requests` / `httpx`）**：标准包管理器 `pip`、`uv` 以及主流 HTTP 库 `requests`、`httpx` 均能良好识别 `HTTP_PROXY` / `HTTPS_PROXY` / `ALL_PROXY`。但需注意：若 `ALL_PROXY` 设为 `socks5://127.0.0.1:7897`，Python 的 `requests` 或 `httpx` 会要求环境中额外安装 `PySocks`（`socksio`）依赖，否则会直接报错 `Missing dependencies for SOCKS support`。因此在不依赖 UDP 的终端场景下，仅导出 `http://127.0.0.1:7897` 往往比 `socks5://` 兼容性更好。
- **Node.js（`npm` / `pnpm` / 原生 `fetch`）**：`npm` 与 `pnpm` 支持读取 `HTTPS_PROXY` 环境变量，也可通过 `npm config set proxy` 单独配置；但 **Node.js 18+ 内置的原生 `fetch()`（底层基于 `undici`）在默认情况下会忽略 `HTTPS_PROXY` 环境变量**！这导致大量基于 Node.js 编写的现代 CLI 工具和 AI Agent 脚本在系统代理下直接超时。在 Node.js 24+ 或较新 22.x 版本中，可配合环境变量 `NODE_USE_ENV_PROXY=1` 启用原生代理支持；而在更低版本下，开启 **TUN 模式** 几乎是唯一无需修改源码的治本方案。
- **VS Code / JetBrains IDE**：两者均在设置中提供了 `http.proxy` 与 `http.proxySupport` 选项，但若遇到插件市场可浏览、内置终端或远程 SSH 扩展仍连不上的情况，请检查是否已将代理客户端切换至 TUN 模式，避免 IDE 主进程与外部子进程各自为战。

---

## 八、开启 TUN 与系统代理的五大高频冲突排查手册

### 冲突一：与企业 VPN（AnyConnect / Sangfor / WireGuard / Tailscale）同时运行导致全盘断网
- **根因**：企业 VPN 本身也会创建一张虚拟网卡并向内核注入默认路由或内网路由；如果代理 TUN 的路由优先级（Metric）更高，企业内网数据包会被误吸入代理节点，而海外代理节点根本无法路由到公司私有内网。
- **解法**：
  1. 若需要长期与 Tailscale / ZeroTier 共存，务必将 `100.64.0.0/10`（Tailscale）或对应虚拟网段加入 TUN 的 `route-exclude-address`，并关闭 `strict-route`；
  2. 若连接强接管型企业 VPN（如 Cisco AnyConnect、深信服 EasyConnect），最稳妥的做法是**连公司 VPN 时关闭代理客户端的 TUN 模式，临时切回“系统代理”模式**，并在系统代理绕过列表（`bypass`）中加入公司内网域名后缀。

### 冲突二：与游戏加速器同时开启导致双虚拟网卡打架
- **根因**：主流游戏加速器同样采用 Wintun / NDIS 驱动或 LSP 拦截机制，与代理 TUN 同时运行会争夺路由表并造成双重封装，不仅延迟飙升，还常直接触发游戏反作弊误报或掉线。
- **解法**：玩国服/外服游戏启动游戏加速器前，务必先关闭代理客户端的 TUN 模式（若仅需后台挂浏览器查攻略，可只开系统代理）。

### 冲突三：Windows 开启 TUN 后 WSL2 或虚拟机（VMware / VirtualBox）断网
- **根因**：宿主机 TUN 的 `strict-route` 或 Windows 防火墙默认阻止了来自虚拟交换机（Hyper-V / WSL NAT 网段 `172.x.x.x`）的转发包。
- **解法**：
  1. 在 TUN 配置中保持 `strict-route: false`，并将 `172.16.0.0/12`、`192.168.0.0/16` 加入 `route-exclude-address`；
  2. Windows 11 22H2+ 的 WSL2 用户，强烈建议在 `C:\Users\<用户名>\.wslconfig` 中启用镜像网络模式：
     ```ini
     [wsl2]
     networkingMode=mirrored
     dnsTunneling=true
     autoProxy=true
     ```
     重启 WSL（`wsl --shutdown`）后，WSL2 将直接与宿主机共享网络栈，完美无痛继承宿主机的 TUN 分流。

### 冲突四：关闭或强杀代理客户端后，电脑彻底打不开任何网页
- **根因**：仅在使用“系统代理”模式时高发。客户端异常崩溃或被直接任务管理器结束进程，来不及把操作系统里的系统代理开关复原，导致浏览器继续拼命向已经无人监听的 `127.0.0.1:7897` 发送请求（报错 `ERR_PROXY_CONNECTION_FAILED`）。
- **一键复位命令**：
  - **Windows**：打开“设置 -> 网络和 Internet -> 代理 -> 手动设置代理”，关闭“使用代理服务器”；或在 PowerShell 运行：
    ```powershell
    Set-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings" -Name ProxyEnable -Value 0
    ```
  - **macOS**：在终端运行（将 `Wi-Fi` 替换为实际网卡名）：
    ```bash
    networksetup -setwebproxystate "Wi-Fi" off
    networksetup -setsecurewebproxystate "Wi-Fi" off
    networksetup -setsocksfirewallproxystate "Wi-Fi" off
    ```

### 冲突五：开启 TUN 后局域网投屏（AirPlay / DLNA）、共享打印机或微信局域网传输失败
- **根因**：局域网设备发现高度依赖私有网段直连与 mDNS / 组播包，若被 TUN 强行吸入或被 Fake-IP 拦截解析，便会失联。
- **解法**：确认 `route-exclude-address` 已包含 `192.168.0.0/16`、`10.0.0.0/8`、`172.16.0.0/12`，同时在 DNS 的 `fake-ip-filter` 中放行 `*.lan`、`*.local`（详见 [DNS 与 Fake-IP 完整指南](/knowledge/dns-guide/)）。

---

## 九、场景化选型决策矩阵与结语

不存在绝对“最好”的单一开关，只有最贴合你当前工作流的组合。对照下表，可以直接锁定你的最优日常方案：

| 用户画像与核心场景 | 推荐接管方式 | 推荐出站模式 | 关键补充动作 |
| --- | --- | --- | --- |
| **轻度网页浏览 / 查资料 / 看流媒体** | 仅开启 **系统代理** | **Rule（规则模式）** | 零权限需求、最省电省资源；关闭浏览器第三方 DoH |
| **全栈开发者 / AI 重度用户（Cursor / Claude Code / Git / Docker）** | 开启 **TUN 模式**（关闭系统代理） | **Rule（规则模式）** | Windows 启用 Service Mode；配置 `route-exclude-address` 保护内网与 WSL2；AI 策略组固定单一地区节点 |
| **需要频繁连公司企业 VPN 的办公电脑** | 默认 **系统代理**（按需配 Shell 环境变量） | **Rule（规则模式）** | 避免与企业 VPN 虚拟网卡争夺默认路由；将公司内网域加入代理绕过列表 |
| **联机游戏 / 语音软件 / 大量 UDP 应用** | 开启 **TUN 模式**（`stack: mixed`） | **Rule（规则模式）** | 确认所选机场节点与协议完整支持 UDP 转发；切勿同时叠加商业游戏加速器 |
| **排查某个冷门海外域名打不开** | 保持当前接管方式不变 | 临时切 **Global** 30 秒验证 | 若 Global 可通，切回 **Rule** 并将该域名手动补充进自定义代理规则 |

### 9.1 TUN 模式启用后的 60 秒全链路自检清单

完成 TUN 模式部署后，建议按以下五步快速跑一遍验收测试，确保既能全量接管、又不伤及内网与国内体验：

1. **查虚拟网卡与路由**：确认系统已生成 Wintun / `utun` / `tun0` 虚拟接口，且默认流量路由已指向该接口；
2. **测终端直通性**：新开一个**未设置任何 `HTTPS_PROXY` 环境变量**的纯净终端，执行 `curl -I https://github.com`，确认能够秒回 `HTTP/2 200`；
3. **测国内外分流**：同时验证 `curl -I https://www.baidu.com`（应在客户端“连接”面板中显示 `DIRECT`）与海外站点（显示命中预期策略组节点）；
4. **测内网与容器连通性**：Ping 局域网路由器（如 `192.168.1.1`）、访问本地 NAS 或测试 WSL2 / Docker 容器网络，确认 `route-exclude-address` 已生效无阻断；
5. **测异常恢复**：关闭代理客户端后确认浏览器能正常直连国内网站，不存在残留系统代理设置。

理解了“系统代理 vs TUN”和“规则 vs 全局”这两组核心坐标，你就已经越过了代理客户端使用中 90% 的认知门槛。下一步，如果你正在部署桌面端 AI 开发环境（如 ChatGPT、Claude、Gemini、Cursor 与各类 CLI），建议继续阅读 [ChatGPT、Claude、Gemini 与 Cursor 代理访问与防风控指南](/knowledge/ai-access-guide/)，了解如何结合 TUN 模式与纯净落地节点建立长期稳定的 AI 工作流。
