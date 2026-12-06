---
title: "Windows 10/11 代理网络深度工程指南：WinTUN 服务模式、WSL2 镜像网络与开发环境全接管"
updatedAt: "2026-12-05"
readingTime: "约 22 分钟"
---

## 五、Windows 10/11 代理客户端生态格局与安全红线

在 Windows 10 与 Windows 11 平台上部署代理网络，第一步也是最关键的一步，是避开已经停止维护的历史遗留软件，建立清晰的“图形客户端（GUI）—底层内核（Core）—传输协议”分层认知。

### 1. 严正安全警示：Clash for Windows 已永久停更

**[Clash for Windows（CFW）](/clients/clash-for-windows/)** 曾是 Windows 平台装机量最高的图形客户端，但原作者已于 **2023 年 11 月正式删除官方仓库并永久停止维护**，原版 [Clash](/clients/clash/) 命令行内核亦同步归档。当前在搜索引擎与第三方下载站流传的所谓“CFW 2025/2026 汉化最新版”“CFW 复活版”均非官方产物，存在极高的**二进制篡改、窃取订阅链接与植入后门木马风险**。此外，历史冻结版的 CFW 内核完全无法解析现代的 **SS-2022、VLESS Reality、Hysteria2 与 TUIC** 协议。任何新装机用户及存量用户均应彻底卸载 CFW，迁移至活跃开源客户端。

### 2. 当前 Windows 主力客户端架构横向对比

目前 Windows 10/11 生态已收敛为两大开源主力阵营与一个原生多平台内核方案：

| 客户端名称 | 技术栈与前端架构 | 底层调度内核 | 核心工程优势 | 典型适用人群 |
| :--- | :--- | :--- | :--- | :--- |
| **[Clash Verge Rev](/clients/clash-verge/)** | Rust + Tauri（复用系统 WebView2） | 内置 **[Mihomo（原 Clash.Meta）](/clients/clash-meta/)** | 体积轻量（常驻内存约 40–70MB）、原生**服务模式（Service Mode）**免 UAC 弹窗启动 WinTUN、支持 JavaScript/YAML 全局覆写脚本 | 绝大多数机场订阅用户、追求轻量美观与精细规则分流的日常办公与开发者 |
| **[v2rayN](/clients/v2rayn/)** | C# / .NET（Avalonia 跨平台 UI） | **多核心调度**：Xray-core / **sing-box** / Mihomo | 极强的单节点调试能力、自由切换底层核心、对自建 VLESS Reality / Hysteria2 / TUIC 与混合订阅兼容度极高 | 自建海外 VPS 玩家、多协议混合调试工程师、重度节点测试用户 |
| **sing-box（CLI / Windows Service）** | 纯 Go 单二进制（无内置 GUI） | **sing-box** 通用代理平台 | 零图形界面开销、极低内存占用、支持作为原生 Windows 服务或后台守护进程运行 | 软路由/家庭服务器（Windows Server）、追求极致纯粹与自动化脚本部署的高阶用户 |

> **概念边界提醒**：无论是 Clash Verge Rev 还是 v2rayN，它们本身都属于**控制面板与配置调度器**；真正执行加密传输、路由分流与虚拟网卡数据包封装的是后台运行的 **Mihomo**、**Xray-core** 或 **sing-box** 核心进程。

### 3. Windows 安装包架构甄别、WebView2 依赖与安全校验规范

在 GitHub Release 页面下载 Windows 客户端时，面对琳琅满目的构建产物，选错版本往往会导致安装闪退或白屏：

- **处理器架构甄别（`x64` vs `arm64`）**：绝大多数台式机与 Intel/AMD 笔记本均应选择 **`x64`（amd64）** 版本；仅当设备搭载高通骁龙（Snapdragon X Elite / 8cx 等 Windows on ARM 笔记本）时，才选择原生 **`arm64`** 构建包，以获得最佳续航并避免 x64 模拟层在创建 WinTUN 驱动时触发兼容异常。
- **安装版（Setup `.exe` / `.msi`）vs 便携版（Portable `.zip`）**：
  - 对于 **Clash Verge Rev**，强烈建议使用标准安装版，以便顺畅完成系统服务（Service Mode）注册与开机自启配置；若使用精简版 Windows（如 LTSC）遇到启动白屏，通常是缺少微软 **WebView2 Runtime（Evergreen Bootstrapper）**，前往微软官网补装即可解决。
  - 对于 **v2rayN**，官方压缩包自带完整运行目录（绿色便携结构），建议将其解压至**非系统盘且不含中文与空格的路径**（例如 `D:\Tools\v2rayN\`），切勿直接解压到 `C:\Program Files\` 下导致配置写入权限受阻；同时确保系统已安装对应的 `.NET Desktop Runtime`（如 .NET 8）。
- **下载安全基线**：永远只从项目官方 GitHub 仓库下载，切勿轻信百度/必应推广位中的仿冒中文官网；对于高敏开发机，建议在 PowerShell 中执行 `Get-FileHash .\Clash.Verge_x64-setup.exe -Algorithm SHA256` 与发布页校验值核对后再执行安装。

---

## 六、Windows 网络栈深度剖析：WinINet 系统代理、WinHTTP 与 WinTUN 服务模式

许多 Windows 用户在开启代理后经常遭遇怪异现象：“Chrome 和 Edge 浏览器能正常打开海外网站，但 PowerShell 里的 `curl`、`git clone`、Discord 语音、游戏客户端或者微软应用商店却完全连不上。”造成这一分裂的根本原因，在于 Windows 操作系统历史上并存着**多套互不统一的代理感知接口**。

### 1. Windows 代理流量接管全景拓扑

```text
+---------------------------------------------------------------------------------------+
|                          Windows 10/11 应用程序网络流量分流拓扑                          |
+---------------------------------------------------------------------------------------+
|                                                                                       |
|  [普通浏览器 Chrome/Edge] ----> 读取 WinINet 注册表 (HKCU\...\Internet Settings)        |
|                                   ├── 开启系统代理 --> 127.0.0.1:7897 (Mihomo HTTP/S)   |
|                                   └── 仅接管遵守系统代理的 HTTP/HTTPS 流量                |
|                                                                                       |
|  [系统服务 / Windows Update / 部分 .NET 程序] ----> 读取 WinHTTP (netsh winhttp)        |
|                                   └── 默认不继承 WinINet！常绕过系统代理直连             |
|                                                                                       |
|  [终端 CLI / 游戏 / Discord / WSL2 / 任意 TCP/UDP 进程] ----> 直接调用 Winsock Socket   |
|                                   ├── 系统代理模式：完全无视代理，直接走物理网卡          |
|                                   └── WinTUN 模式：系统默认路由指向虚拟网卡 (Metric 最低) |
|                                                        │                              |
|                                                        ▼                              |
|                             [WinTUN L3 虚拟网卡] --> [Mihomo / sing-box 内核接管]       |
|                                                        │                              |
|                                    ┌───────────────────┴───────────────────┐          |
|                                    ▼                                       ▼          |
|                         [命中直连规则 DIRECT]                     [命中代理规则 PROXY]    |
|                        (通过物理网卡直出国内)                    (封装加密隧道发往海外节点) |
+---------------------------------------------------------------------------------------+
```

### 2. 系统代理（WinINet）的注册表底层机制

当你在 Clash Verge Rev 或 v2rayN 中勾选“开启系统代理”时，客户端本质上是在修改当前用户的 Windows 注册表项：

- **注册表路径**：`HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Internet Settings`
- **关键键值**：
  - `ProxyEnable`（DWORD）：`1` 表示启用，`0` 表示关闭。
  - `ProxyServer`（REG_SZ）：例如 `127.0.0.1:7897`（指向本地混合代理端口）。
  - `ProxyOverride`（REG_SZ）：代理绕过列表（白名单），用于指定局域网与本地回环不走代理，例如 `localhost;127.*;10.*;172.16.*;192.168.*;<local>`。

**系统代理模式的优缺点**：
- **优点**：零权限要求（无需管理员权限）、无需安装虚拟网卡驱动、对国内直连应用完全零额外内核拷贝开销，且不会与企业 VPN 产生底层路由表冲突。
- **缺点**：属于“君子协定”——只对主动读取 WinINet 设置的软件生效（如浏览器、Electron 应用）。绝大多数命令行工具、游戏引擎（UDP 流量）、Docker 与 UWP 沙盒应用会直接无视它。

> **细节优化：关闭 Windows“自动检测设置（WPAD）”**：在 Windows 设置 → 网络和 Internet → 代理 中，系统默认开启了“自动检测设置”。每次浏览器发起新连接或网络切换时，Windows 都会尝试通过 DHCP 选项 252 与本地局域网广播探测 `wpad.dat` 脚本，这不仅会在局域网无 WPAD 服务器时造成 1–3 秒的首次连接白屏卡顿，在公共 Wi-Fi 下还存在历史性的 WPAD 投毒劫持隐患。无论是使用系统代理还是 WinTUN，均建议将“自动检测设置”手动关闭，并在客户端开启开机自启静默最小化到托盘，以减少桌面启动期的网络抖动与连接重试。

### 3. WinTUN 虚拟网卡与 Clash Verge Rev 服务模式（Service Mode）原理

要实现类似 macOS `utun` 或 Linux TUN 的全流量接管（同时接管 TCP 与 UDP、无视应用是否支持代理），Windows 现代代理内核普遍采用 WireGuard 团队开源的高性能 **WinTUN** 驱动（`wintun.dll`），在操作系统网络栈的 **L3（IP 层）** 创建一块虚拟网卡，并将全局默认路由（`0.0.0.0/0` 与 `::/0`）以极低的跃点数（Interface Metric）指向该虚拟网卡。

但在 Windows 严格的 UAC（用户账户控制）权限模型下，创建虚拟网卡与修改系统级路由表必须拥有 **Administrator / SYSTEM** 权限。如果直接给图形客户端赋予管理员权限运行，不仅每次开机都会弹出烦人的 UAC 确认框，还会导致桌面拖拽文件进客户端窗口失效（Windows 禁止低权限资源管理器向高权限进程拖放文件）。

**Clash Verge Rev 服务模式（Service Mode）的优雅解法**：
1. 用户仅需在首次配置时点击“安装服务”，触发一次 UAC 提权，在 Windows 服务管理器中注册一个以 `LocalSystem` 权限运行的轻量级守护服务（`Clash Verge Service`）。
2. 此后，Clash Verge Rev 图形界面本身始终以**普通用户权限**运行，保障安全与桌面交互体验。
3. 当用户在界面中开启 **TUN 模式** 时，前端通过本地 IPC 通道通知高权限的 `Clash Verge Service`，由该服务拉起具备 `SYSTEM` 权限的 Mihomo 内核进程完成 WinTUN 网卡创建与路由注入。

对于 **v2rayN** 用户，若要开启 TUN 模式（底层通常由 sing-box 接管），同样需要确保开启“以管理员身份运行”或配置对应的计划任务自启，以规避每次启动的 UAC 拦截。

### 4. WinTUN 网络栈选型：`system`、`gvisor` 与 `mixed` 对比

在 Mihomo 或 sing-box 的 TUN 配置中，`stack` 参数决定了如何将虚拟网卡捕获的原始 IP 数据包重组为 TCP/UDP 会话：

| TUN 协议栈类型 | 实现原理 | 性能与稳定性表现 | Windows 推荐场景 |
| :--- | :--- | :--- | :--- |
| **`system`** | 复用 Windows 操作系统原生 TCP/IP 协议栈处理流重组 | 吞吐量极高、延迟极低，但受限于部分 Windows Defender 或第三方安全软件的底层防火墙过滤拦截 | 追求千兆跑满、网络环境干净的桌面主机 |
| **`gvisor`** | 在用户态运行完整的 Google gVisor 网络协议栈 | 兼容性最强、极少受宿主机防火墙驱动冲突影响，但极限吞吐下的 CPU 占用略高于 `system` | 装有企业安全软件、频繁出现 `system` 栈断流的办公电脑 |
| **`mixed`**（推荐默认） | **TCP 走 `system` 栈，UDP 走 `gvisor` 栈** | 兼顾了 TCP 的超高带宽吞吐与 UDP（QUIC/游戏/DNS）的极佳兼容性 | **Windows 10/11 绝大多数用户的首选默认配置** |

### 5. Windows 进程级分流（`PROCESS-NAME`）与 BT/P2P 流量强制直连

开启 WinTUN 全局接管后，操作系统上运行的每一个进程都会被卷入代理内核的分流引擎。在 Windows 环境下，有两类流量如果不通过**进程名规则（`PROCESS-NAME`）**提前精准分流，轻则导致流量异常暴涨，重则直接触发机场审计封号：

1. **BT / PT / P2P 下载软件（如 qBittorrent、BitComet、迅雷、百度网盘 P2P 加速）**：BT 下载会瞬间发起成百上千条发往全球随机陌生 IP 的 TCP/UDP 连接。在 WinTUN 模式下，由于目标 IP 大量位于海外且不在中国大陆 IP 库（GeoIP CN）内，它们会全部落入 `MATCH` 兜底代理规则，瞬间耗尽你的机场流量配额，更可能因为版权 DMCA 投诉导致落地机 IP 被机房封禁。
2. **需要强制定向走代理或直连的桌面客户端**：例如游戏启动器（Steam / Epic）、即时通讯（Discord / Telegram）或国内办公软件（微信 / 钉钉 / 企业微信）。

在 Clash Verge Rev 的全局扩展覆写配置（Merge / Script）中，可在 `rules` 顶部前置以下 Windows 进程分流规则（Mihomo 在 Windows 下对进程名大小写不敏感，且支持 `PROCESS-PATH` 精确路径匹配）：

```yaml
# Windows 桌面端推荐前置进程规则（放置在常规域名/IP 规则之前）
prepend-rules:
  # 1. P2P / BT / 网盘下载软件强制直连，严防跑飞流量与触发版权封号
  - PROCESS-NAME,qbittorrent.exe,DIRECT
  - PROCESS-NAME,bitcomet.exe,DIRECT
  - PROCESS-NAME,Thunder.exe,DIRECT
  - PROCESS-NAME,DownloadSDKServer.exe,DIRECT
  - PROCESS-NAME,BaiduNetdisk.exe,DIRECT
  # 2. 国内高频通讯与远程桌面工具强制直连，保障低延迟与稳定穿透
  - PROCESS-NAME,WeChat.exe,DIRECT
  - PROCESS-NAME,DingTalk.exe,DIRECT
  - PROCESS-NAME,ToDesk.exe,DIRECT
  - PROCESS-NAME,SunloginClient.exe,DIRECT
  # 3. 开发与海外协同工具强制走代理（按需指定对应策略组）
  - PROCESS-NAME,Discord.exe,PROXY
  - PROCESS-NAME,Telegram.exe,PROXY
```

需要注意：若你在 Windows 上使用 Mihomo 的 `find-process-mode: strict`（默认推荐值），内核会通过 Windows IP Helper API 精确反查每个连接对应的进程 PID 与可执行文件名；在极高并发（如万级连接）下，将 `qbittorrent.exe` 等 P2P 进程直接绑定物理网卡接口（在 qBittorrent 高级设置中将“网络接口”锁定为物理以太网或 Wi-Fi 网卡），比单纯依靠软件规则直连更彻底、CPU 消耗更低。

---

## 七、UWP 应用回环隔离、WinHTTP 同步与 DNS 泄漏治理

即便开启了代理，Windows 10/11 上仍有三个极易踩坑的系统级机制，常常让用户误以为“机场节点挂了”。

### 1. UWP 应用回环豁免（Loopback Exemption）实战

Windows 10/11 中的现代化应用（UWP / AppContainer 沙盒应用，包括 **Microsoft Store、Xbox、Copilot、Windows 邮件、OneNote for Windows、部分 Edge WebView2 组件**）默认受操作系统强制安全隔离，**严禁向本机回环地址（`127.0.0.1` 或 `::1`）发起网络连接**。

这就导致一个经典矛盾：当你开启“系统代理（`127.0.0.1:7897`）”时，Microsoft Store 读取到了系统代理地址并试图连接 `127.0.0.1:7897`，结果被 Windows AppContainer 防火墙当场拦截，直接报错“请检查你的网络连接”。

**两种工程解决路径**：
- **路径一（推荐）**：直接开启 **WinTUN 全局虚拟网卡模式**，并关闭系统代理。由于流量通过虚拟网卡路由而非 `127.0.0.1` 回环端口，UWP 应用无需任何额外豁免即可正常走分流规则。
- **路径二（系统代理模式必备）**：使用 Windows 内置的 `CheckNetIsolation` 工具（或 Clash Verge Rev / v2rayN 内置的“UWP 工具”图形按钮）对 UWP 应用解除回环限制。以管理员身份打开 PowerShell，可执行如下批量豁免脚本：

```powershell
# 查看当前已豁免回环的 UWP 应用列表
CheckNetIsolation LoopbackExempt -s

# 为所有已安装的 UWP 应用（或按需过滤 MicrosoftStore/Xbox）批量添加回环豁免
Get-AppxPackage | ForEach-Object {
    CheckNetIsolation LoopbackExempt -a -n="$($_.PackageFamilyName)" | Out-Null
}
Write-Host "UWP 回环豁免已更新完成。" -ForegroundColor Green
```

### 2. WinHTTP 代理同步与系统组件联网

Windows Update、部分企业级 .NET 服务以及某些系统级 PowerShell 模块不读取 WinINet 注册表，而是读取 **WinHTTP** 配置。在未开启 TUN 模式且需要这些系统服务走代理时，可在管理员 PowerShell 中显式同步：

```powershell
# 将当前 WinINet（IE/系统代理）配置一键导入 WinHTTP
netsh winhttp import proxy source=ie

# 查看当前 WinHTTP 代理状态
netsh winhttp show proxy

# 排障或关闭代理后，务必重置 WinHTTP 为直连，避免残留导致系统更新失败
netsh winhttp reset proxy
```

### 3. Windows 多宿主 DNS 泄漏（SMHNR）与 Fake-IP 治理

Windows 8/10/11 默认启用了一项名为 **Smart Multi-Homed Name Resolution（智能多宿主名称解析，简称 SMHNR）** 的“优化”特性：当系统存在多块网卡（例如物理以太网/Wi-Fi + WinTUN 虚拟网卡）时，Windows 会向**所有网卡配置的 DNS 服务器同时并发发送 DNS 查询请求**，并采纳最先返回的结果！

这会引发严重的 **DNS 泄漏（DNS Leak）与国内污染抢答**：海外节点还没来得及返回干净的解析结果，本地物理网卡上的运营商 DNS（延迟仅 5 ms）就已经抢先返回了被污染的 IP，导致代理分流彻底失效。

**根治 Windows DNS 泄漏的三层防线**：
1. **在 Mihomo / sing-box 中启用 `tun.dns-hijack`**：强制将所有发往 `any:53` 的 UDP/TCP 53 端口流量劫持进代理内核的内置 DNS 引擎（Fake-IP 或 Redir-Host 配合 DoH/DoT）。
2. **关闭或接管浏览器独立 DoH**：Chrome 与 Edge 默认开启的“使用安全 DNS”可能会绕过系统 DNS 设置，建议在开启 TUN + Fake-IP 分流时将其设为“使用当前服务提供商”或统一由内核接管，防止分流规则无法命中域名。
3. **组策略禁用 SMHNR（高阶隐私加固）**：在 Windows 专业版/企业版中，打开 `gpedit.msc` → `计算机配置` → `管理模板` → `网络` → `DNS 客户端` → 启用 **“关闭智能多宿主名称解析”**（或在注册表 `HKLM\SOFTWARE\Policies\Microsoft\Windows NT\DNSClient` 下新建 DWORD `DisableSmartNameResolution = 1`），随后执行 `ipconfig /flushdns` 刷新系统 DNS 缓存。

### 4. Hyper-V / WSL2 随机保留端口导致本地代理端口绑定失败（`bind: An attempt was made...`）

在开启了 Hyper-V、WSL2 或 Docker Desktop 的 Windows 10/11 主机上，有一个极具迷惑性的经典故障：昨晚还正常运行的 Clash Verge Rev 或 v2rayN，今天开机突然报错 `listen tcp 127.0.0.1:7897: bind: An attempt was made to access a socket in a way forbidden by its access permissions`。此时你用 `netstat -ano` 却根本找不到任何进程占用了 `7897` 端口！

其底层元凶是 **Windows NAT 驱动（WinNAT）与 Hyper-V 会在开机时动态预留大段随机 TCP 端口区间**。只要客户端的默认混合端口（如 `7890`、`7897`、`10808`）恰好落入被系统征用的排除区间内，普通进程就会被内核直接拒绝绑定。

**标准排查与永久治理流程**：
1. 在 PowerShell 中核查当前被系统保留的 TCP 端口段：
   ```powershell
   netsh interface ipv4 show excludedportrange protocol=tcp
   ```
2. **推荐根治方案**：避免使用容易撞车的低位高频端口，或在管理员 PowerShell 中将代理专用端口（例如 `7897`）显式加入 Windows 静态预留白名单之前，先临时停止 WinNAT 服务并将动态端口范围缩小到高位段（如 `50000-60000`），避免系统再去抢占 `7890-10809` 区间：
   ```powershell
   # 以管理员身份缩小动态起始端口范围，彻底避开 7890-10809 常用代理端口区
   netsh int ipv4 set dynamicport tcp start=49152 num=16384
   # 重启电脑后生效，从此彻底告别 Hyper-V 抢占代理端口的随机报错
   ```
3. **关于历史 PAC 模式的补充说明**：部分旧教程仍推荐在 Windows 系统代理中使用 PAC（Proxy Auto-Config）脚本模式。但在现代网络环境下，PAC 模式不仅解析大体积规则文件（数万条域名）会导致浏览器首包卡顿，还完全无法识别 IP 规则、进程名规则或拦截 DNS 污染；因此当前 Windows 平台已全面淘汰 PAC，统一收敛至**“内核规则分流 + 系统代理/WinTUN 服务模式”**。

---

## 八、WSL2 镜像网络（Mirrored Networking）与 Docker Desktop 代理全打通

对于在 Windows 11 上进行全栈、AI 或云原生开发的工程师而言，**WSL2（Windows Subsystem for Linux 2）** 与 **Docker Desktop** 的网络打通曾是长年累月的头号痛点。

### 1. 告别传统 NAT 模式：拥抱 WSL2 镜像网络（Mirrored Mode）

在早期的 Windows 10 与旧版 Windows 11 中，WSL2 默认运行在独立的 Hyper-V NAT 虚拟交换机（`vEthernet (WSL)`，网段通常为 `172.x.x.x`）之后。这种架构带来了三重折磨：
1. WSL2 里的 `127.0.0.1` 与 Windows 宿主机的 `127.0.0.1` 完全隔离，无法直接连接宿主机的 `127.0.0.1:7897`；
2. 每次重启电脑宿主机在虚拟网桥上的 IP 都会变化，必须写复杂脚本动态提取 `/etc/resolv.conf` 里的 `nameserver`；
3. 还必须在代理客户端开启“允许局域网连接（Allow LAN）”，并在 Windows Defender 防火墙中手动放行来自 `vEthernet (WSL)` 的入站连接。

自 **Windows 11 22H2（Build 22621.2359 及以上版本）与 WSL 2.0+** 起，微软正式推出了革命性的 **镜像网络模式（Mirrored Networking）**。开启后，WSL2 与 Windows 宿主机共享完全一致的网络接口与本地回环地址（`127.0.0.1` 直接互通），并支持自动继承 Windows 系统代理与 DNS 隧道！

在 Windows 用户主目录 `C:\Users\<你的用户名>\.wslconfig` 中写入以下生产级配置：

```ini
[wsl2]
# 核心：启用镜像网络模式，彻底打通宿主机与 WSL2 的回环与网卡栈
networkingMode=mirrored

# 自动将 Windows 宿主机的 DNS 解析通过虚拟通道转发给 WSL2，避免 DNS 污染
dnsTunneling=true

# 自动同步 Windows 宿主机的系统代理环境变量（HTTP_PROXY / HTTPS_PROXY）到 WSL2
autoProxy=true

# 启用宿主机防火墙规则同步，避免代理端口被阻断
firewall=true

[experimental]
# 解决开启 Clash Verge Rev / Mihomo TUN 模式后，WSL2 偶尔无法访问外部网络的路由回环问题
autoMemoryReclaim=gradual
hostAddressLoopback=true
```

保存后，在 Windows PowerShell 中执行 `wsl --shutdown` 彻底关闭 WSL2 虚拟机并重新打开终端。此时你会发现：
- **若宿主机开启了系统代理**：WSL2 终端内会自动注入 `http_proxy` 与 `https_proxy`，且 `127.0.0.1:7897` 在 Linux 内直接可用，无需开启 `Allow LAN`。
- **若宿主机开启了 WinTUN 模式**：由于网络栈已镜像同步，WSL2 内绝大多数流量可直接通过宿主机 WinTUN 透明路由（若在个别 Windows 版本中遇到 TUN 下 WSL2 无法解析或丢包，请确保关闭代理客户端的 `strict-route` 或在 WSL 内显式走 `http://127.0.0.1:7897`）。

### 2. Windows 10（无 Mirrored 模式）下 WSL2 NAT 模式的精准打通方案

对于仍在使用 Windows 10 或企业 LTSC 版本（不支持 `networkingMode=mirrored`）的开发者，打通 WSL2 NAT 代理需完成三步精确配置，切忌粗暴关闭整个 Windows 防火墙：

1. **客户端开启 `Allow LAN`**：让本地混合端口监听 `0.0.0.0:7897`。
2. **在 Windows 管理员 PowerShell 中仅放行来自 WSL2 虚拟网卡的入站流量**（确保公网与局域网其他设备仍被防火墙隔离）：

```powershell
# 仅允许 vEthernet (WSL) 虚拟网卡访问宿主机的 7897 代理端口
New-NetFirewallRule -DisplayName "Allow WSL2 to Local Proxy 7897" `
  -Direction Inbound `
  -InterfaceAlias "vEthernet (WSL*)" `
  -Action Allow `
  -Protocol TCP `
  -LocalPort 7897
```

3. **在 WSL2 的 `~/.bashrc` 或 `~/.zshrc` 中动态获取宿主机默认网关 IP**：

```bash
# 动态探测 Windows 宿主机在 WSL2 NAT 网桥中的 IP 并设置快捷开关
host_ip=$(ip route show | awk '/default/ {print $3}')
alias wsl_pon="export HTTP_PROXY=http://${host_ip}:7897 HTTPS_PROXY=http://${host_ip}:7897 ALL_PROXY=socks5://${host_ip}:7897; echo 'WSL2 Proxy ON -> '${host_ip}:7897"
alias wsl_poff="unset HTTP_PROXY HTTPS_PROXY ALL_PROXY; echo 'WSL2 Proxy OFF'"
```

### 3. Docker Desktop 代理配置：拉取镜像与容器构建的双重通道

在 Windows 上使用 Docker Desktop（基于 WSL2 后端）时，必须区分两个完全独立的代理作用域：**Docker Daemon 拉取镜像（`docker pull`）** 与 **容器内部运行/构建（`docker build` / `docker run`）**。

1. **Docker Daemon 拉取镜像（`docker pull`）**：
   - 打开 Docker Desktop → `Settings` → `Resources` → `Proxies`，开启 **Manual proxy configuration**。
   - 若使用混合代理端口（如 `7897`），填入：
     - Web Server (HTTP)：`http://127.0.0.1:7897`（若在非镜像 NAT 模式下则填 `http://host.docker.internal:7897`）
     - Secure Web Server (HTTPS)：`http://127.0.0.1:7897`（注意：此处协议头写 `http://` 而非 `https://`，因为本地代理端口监听的是明文 HTTP CONNECT 协议）
     - Bypass proxy settings for these hosts & domains：`localhost,127.0.0.1,.local,192.168.0.0/16,10.0.0.0/8`
   - 点击 **Apply & restart** 使 Docker 守护进程生效。

2. **容器构建阶段（`docker build`）与运行阶段网络穿透**：
   - Daemon 代理仅负责 `docker pull` 拉取基础镜像，**不会**自动让 Dockerfile 里的 `apt-get update`、`pip install` 或 `npm install` 走代理。
   - 在构建镜像时，应通过 `--build-arg` 将宿主机代理透传进去（利用 Docker 内置域名 `host.docker.internal` 指向宿主机，同时需在客户端开启 **Allow LAN** 或在 TUN 模式下放行 Docker 网桥）：

```powershell
# 构建阶段显式传递宿主机代理（注意在客户端开启 Allow LAN 以接受容器网桥连接）
docker build `
  --build-arg HTTP_PROXY=http://host.docker.internal:7897 `
  --build-arg HTTPS_PROXY=http://host.docker.internal:7897 `
  --build-arg NO_PROXY=localhost,127.0.0.1 `
  -t myapp:latest .
```

---

## 九、Windows 开发者命令行与包管理器全量代理脚本实战

即使不开 WinTUN 全局模式，开发者也可以通过一套干净、可随时启停的命令行脚本，让 PowerShell、Git、Node.js、Python 与 Go 精准可控地使用代理，避免污染国内私服与内网仓库。

### 1. PowerShell 快捷代理开关函数（`$PROFILE`）

不要在 Windows 系统环境变量里永久写死 `HTTP_PROXY` 和 `HTTPS_PROXY`——一旦某天你关闭了代理客户端，所有终端工具都会因为连不上死端口而大面积报错。最佳实践是在 PowerShell 配置文件中封装一键开关函数。

在 PowerShell 中执行 `notepad $PROFILE`（若提示文件不存在则先执行 `New-Item -Path $PROFILE -Type File -Force`），写入以下脚本：

```powershell
# ============================================================
# Windows PowerShell 代理快速切换工具 (适配 Clash Verge Rev / v2rayN)
# ============================================================
$Global:ProxyPort = 7897 # Clash Verge Rev 默认 7897，v2rayN 默认 10808/10809

function Set-Proxy {
    param([int]$Port = $Global:ProxyPort)
    $proxyUrl = "http://127.0.0.1:$Port"
    $env:HTTP_PROXY  = $proxyUrl
    $env:HTTPS_PROXY = $proxyUrl
    $env:ALL_PROXY   = "socks5://127.0.0.1:$Port"
    $env:NO_PROXY    = "localhost,127.0.0.1,::1,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,.local"
    Write-Host "[Proxy ON] 已启用当前会话终端代理 -> $proxyUrl" -ForegroundColor Green
}

function Clear-Proxy {
    Remove-Item Env:HTTP_PROXY  -ErrorAction SilentlyContinue
    Remove-Item Env:HTTPS_PROXY -ErrorAction SilentlyContinue
    Remove-Item Env:ALL_PROXY   -ErrorAction SilentlyContinue
    Remove-Item Env:NO_PROXY    -ErrorAction SilentlyContinue
    Write-Host "[Proxy OFF] 已清除当前会话终端代理" -ForegroundColor Yellow
}

function Get-Proxy {
    Write-Host "HTTP_PROXY  : $env:HTTP_PROXY"
    Write-Host "HTTPS_PROXY : $env:HTTPS_PROXY"
    Write-Host "ALL_PROXY   : $env:ALL_PROXY"
    Write-Host "NO_PROXY    : $env:NO_PROXY"
}

# 定义极简别名：pon / poff / pstat
Set-Alias -Name pon   -Value Set-Proxy
Set-Alias -Name poff  -Value Clear-Proxy
Set-Alias -Name pstat -Value Get-Proxy
```

保存并重启 PowerShell 后，仅需输入 `pon` 即可为当前窗口启用代理，输入 `poff` 立即恢复直连，输入 `pstat` 核查当前代理状态，完全不污染全局系统环境。

### 2. Git（HTTPS 与 SSH 协议）精细化代理配置

Git 的两大传输协议在 Windows 上需要分别处理，尤其推荐**按域名定向代理**，这样拉取 GitHub 走代理，拉取公司内网 GitLab 或国内 Gitee 依然毫秒级直连：

```powershell
# 1. 仅对 github.com 的 HTTPS 仓库启用代理（不影响公司内网 GitLab / Gitee）
git config --global http.https://github.com.proxy http://127.0.0.1:7897
git config --global https.https://github.com.proxy http://127.0.0.1:7897

# 若需取消 Git 代理
# git config --global --unset http.https://github.com.proxy
# git config --global --unset https.https://github.com.proxy
```

对于使用 **SSH 协议（`git@github.com:...`）** 的仓库，环境变量 `HTTP_PROXY` 完全无效。可在 `C:\Users\<用户名>\.ssh\config` 中利用 Git for Windows 自带的 `connect.exe` 工具走本地代理，并且将目标端口改走 `ssh.github.com:443`，彻底穿透屏蔽 22 端口的企业防火墙：

```sshconfig
Host github.com
    HostName ssh.github.com
    User git
    Port 443
    # 利用 Git for Windows 内置 connect.exe 通过本地 SOCKS5/HTTP 代理转发 SSH
    # -S 表示 SOCKS5 代理，-H 表示 HTTP 代理
    ProxyCommand "C:/Program Files/Git/mingw64/bin/connect.exe" -S 127.0.0.1:7897 %h %p
```

### 3. Node.js（npm/pnpm）、Python（pip/uv）与 Go / Rust 工具链要点

- **Node.js（npm / pnpm / yarn）**：默认即可自动识别上文 `pon` 注入的 `HTTP_PROXY` / `HTTPS_PROXY` 环境变量。若此前手动在 `.npmrc` 中写死过旧端口，务必执行 `npm config delete proxy` 和 `npm config delete https-proxy` 清理冲突配置；同时注意，如果使用了国内镜像源（如 `npmmirror`），建议保持直连而不要再绕行海外代理，以免速度反降。
- **Python（pip / uv / conda）**：`pip` 与新一代 Rust 极速包管理器 `uv` 均原生遵循 `HTTPS_PROXY` 与 `NO_PROXY`。但需注意一个高频坑点：部分老旧版本的 `pip` 在遇到 `ALL_PROXY=socks5://...` 且未安装 `PySocks` 依赖时会直接抛出 `Missing dependencies for SOCKS support` 异常。此时只需在 `pip` 命令中显式指定 `pip install --proxy http://127.0.0.1:7897 <pkg>`，或在安装前执行 `Remove-Item Env:ALL_PROXY` 即可化解。
- **Go 与 Rust（Cargo）**：Go 工具链拉取海外模块直接受 `HTTPS_PROXY` 控制，若在国内日常开发推荐配合 `go env -w GOPROXY=https://goproxy.cn,direct` 并使用 `GOPRIVATE` 排除内网私有仓库；Rust 的 `cargo` 同样原生读取 `HTTPS_PROXY`，无需修改 `~/.cargo/config.toml` 硬编码死端口。

### 4. IDE（VS Code / Cursor / JetBrains）与浏览器分流协同范式

在重度多任务办公与开发场景下，许多工程师偏好**“不开启系统全局代理、也不开启全局 WinTUN，仅按应用精准走代理”**的零干扰工作流，从而让微信、钉钉、会议软件与银行网银始终处于原生直连网络：

- **VS Code / Cursor**：打开设置（`Ctrl + ,`），搜索 `http.proxy`，填入 `http://127.0.0.1:7897`；若使用 AI 编程插件或 Copilot，建议勾选 `Http: Proxy Support` 为 `override`，确保扩展宿主进程（Extension Host）与远程扩展市场拉取全部走本地混合端口。若使用 Remote-SSH 连接内网跳板机，则在 `settings.json` 中保持内网直连即可。
- **JetBrains 全家桶（IDEA / PyCharm / GoLand）**：进入 `Settings` → `Appearance & Behavior` → `System Settings` → `HTTP Proxy`，选择 `Manual proxy configuration`（HTTP，`127.0.0.1:7897`），并在 `No proxy for` 中填入 `localhost, 127.0.0.1, *.corp.internal, 192.168.*`。
- **浏览器侧精准控制（ZeroOmega / SwitchyOmega）**：在 Chrome / Edge 中安装开源维护的 **ZeroOmega**（原 SwitchyOmega 社区继承版）扩展，配置情景模式指向 `127.0.0.1:7897` 并配合规则列表（Auto Switch）。这样即便操作系统层面完全关闭代理，浏览器依然可以丝滑访问海外文档与搜索，且完全不触碰 Windows 注册表或系统路由表。

---

## 十、Windows Defender、第三方杀软误报与企业级 VPN 路由冲突治理

在办公电脑与主力开发机上，代理客户端最常遇到的外部阻力来自**安全防护软件拦截**与**企业内网 VPN 路由抢占**。

### 1. Windows Defender 启发式误报与合理排除策略

Go 语言编译的代理核心（Mihomo、sing-box、Xray-core）以及底层的 `wintun.dll` 虚拟网卡驱动，由于其行为特征（监听本地端口、建立加密出站长连接、创建系统虚拟网卡并修改路由表）在静态启发式扫描中与某些远控木马高度相似，偶尔会被 Windows Defender 或第三方国产安全软件误报并静默隔离，导致“昨天还能用，今天突然提示内核文件丢失”。

**安全处置规范**：
- **前提条件**：务必确保客户端与内核下载自 **GitHub 官方 Release 仓库**，切勿将来源不明的第三方打包文件加入白名单。
- **精准排除目录**：打开 `Windows 安全中心` → `病毒和威胁防护` → `管理设置` → `添加或删除排除项`，仅将 Clash Verge Rev 或 v2rayN 的安装目录与内核数据目录（例如 `%APPDATA%\io.github.clash-verge-rev.clash-verge-rev`）加入排除列表，**切勿关闭整个实时保护引擎**。
- **警惕“网络优化/系统精简”脚本破坏基础服务**：部分第三方一键优化工具会错误禁用 Windows 的 `DNS Client（Dnscache）`、`IP Helper（iphlpsvc）` 或 `Base Filtering Engine（BFE）` 服务，这会直接导致 WinTUN 网卡创建失败、进程名分流（`PROCESS-NAME`）无法反查 PID 以及系统路由注入异常。在排障时若发现服务模式频繁崩溃，应优先核查上述系统底层网络服务是否处于正常自动运行状态。

### 2. 与企业级 VPN（AnyConnect / WireGuard / Tailscale / ZeroTier）共存的冲突解剖

当你同时在 Windows 上开启 **Clash Verge Rev（WinTUN 模式）** 与 **公司办公 VPN（如 Cisco AnyConnect、Pulse Secure、FortiClient）** 或 **组网工具（Tailscale / ZeroTier / WireGuard）** 时，系统里会瞬间出现**两块甚至三块虚拟网卡**，引发三类致命冲突：

1. **默认路由跃点数（Interface Metric）抢夺**：两块虚拟网卡都试图把 `0.0.0.0/0` 默认流量揽入自己怀中。谁的跃点数更小谁获胜，结果要么是公司内网 OA/数据库彻底失联，要么是海外代理彻底失效。
2. **Fake-IP 网段冲突**：Mihomo/sing-box 默认使用的 Fake-IP 网段为 `198.18.0.0/15`（RFC 2544 基准测试保留段），而部分企业内网或特定组网工具可能会把 `100.64.0.0/10`（CGNAT / Tailscale 专用段）或 `10.0.0.0/8` 路由混杂在一起。
3. **企业内网私域 DNS 无法解析**：开启 TUN DNS 劫持后，访问公司内网域名（如 `git.corp.internal`）的查询被送往了公共 DoH 服务器，公共 DNS 根本不知道你公司的私网域名，直接返回 `NXDOMAIN`。

### 3. 企业 VPN 共存的生产级 Mihomo YAML 隔离配置

如果公司 VPN 必须长期开启，最稳健的共存方案有两种：
- **极简共存方案**：保持公司 VPN 接管底层路由，将个人代理切换为**纯系统代理模式**（关闭 WinTUN），并在 `ProxyOverride` 中加入公司内网域名后缀（如 `*.corp.internal;10.*;172.16.*`）。这样浏览器访问海外走代理，所有公司内网与 SSH/数据库连接走企业 VPN，互不干扰。
- **双 TUN 精细共存方案**：若必须同时开启 WinTUN，则必须在 Mihomo 配置中通过 `route-exclude-address` 放行公司内网与 Tailscale 网段，并通过 `nameserver-policy` 将公司私域 DNS 定向回指企业内网 DNS 服务器：

```yaml
dns:
  enable: true
  enhanced-mode: fake-ip
  fake-ip-range: 198.18.0.1/16
  # 防止企业内网域名与 Tailscale 域名被分配假 IP
  fake-ip-filter:
    - "*.lan"
    - "*.local"
    - "*.corp.internal"
    - "+.tailscale.com"
    - "+.ts.net"
    - "time.*.com"
    - "ntp.*.com"
  # 关键：将公司私域域名定向交给公司 VPN 下发的内网 DNS 解析
  nameserver-policy:
    "*.corp.internal": "10.0.0.53"
  default-nameserver:
    - 223.5.5.5
    - 119.29.29.29
  nameserver:
    - https://doh.pub/dns-query
    - https://dns.alidns.com/dns-query

tun:
  enable: true
  stack: mixed
  auto-route: true
  auto-detect-interface: true
  dns-hijack:
    - "any:53"
    - "tcp://any:53"
  # 关键：将公司内网段、Tailscale (100.64.0.0/10) 与局域网从 WinTUN 路由表中显式剔除
  route-exclude-address:
    - 10.0.0.0/8
    - 172.16.0.0/12
    - 192.168.0.0/16
    - 100.64.0.0/10
```

---

## 十一、Windows 代理网络高频故障排障决策树与运维审计清单

面对 Windows 平台千奇百怪的断网故障，切忌盲目重装系统或反复重启电脑。按照以下工程排障树，通常 2 分钟内即可精准定位根因：

```text
[症状分类与定位路径]
  │
  ├── 场景 A：关闭/退出代理软件后，浏览器彻底打不开任何国内网站（包括百度）
  │     └── 根因：异常退出导致注册表系统代理残留（指向已关闭的 127.0.0.1:7897）
  │           └── 修复：打开 Windows 设置 -> 网络和 Internet -> 代理 -> 手动关闭“使用代理服务器”
  │                    或 PowerShell 执行：
  │                    Set-ItemProperty -Path "HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings" -Name ProxyEnable -Value 0
  │
  ├── 场景 B：Clash Verge Rev 开启 TUN 模式按钮变灰，或开启后提示权限不足/网卡创建失败
  │     ├── 检查 1：是否已安装并启动 Service Mode（打开 services.msc 检查 Clash Verge Service 状态是否为“正在运行”）
  │     ├── 检查 2：wintun.dll 是否被 Windows Defender 或第三方杀软静默隔离
  │     └── 检查 3：是否同时运行了其他占用了同名虚拟网卡的旧代理进程（任务管理器结束残留 mihomo.exe / sing-box.exe）
  │
  ├── 场景 C：电脑休眠（Sleep）或切换 Wi-Fi/网线后，开启了 TUN 模式的网络全部假死
  │     ├── 根因：物理网卡出接口变更，导致 auto-detect-interface 缓存的旧网关失效或路由表陈旧
  │     └── 修复：在客户端中关闭再重新开启 TUN 开关（或重启内核）；长期优化建议在设备管理器关闭物理网卡的“允许计算机关闭此设备以节约电源”
  │
  └── 场景 D：浏览器正常，但所有命令行工具、游戏或 WSL2 无法走代理
        ├── 若未开 TUN：终端需用 PowerShell `pon` 注入环境变量，WSL2 需启用 `.wslconfig` 镜像网络
        └── 若已开 TUN：用 `route print 0.0.0.0` 检查 WinTUN 网卡的跃点数（Metric）是否确实低于物理网卡
```

### Windows 平台日常运维与安全审计清单

1. **定期核查监听地址**：非必要情况下（如无需给局域网内的手机/游戏机共享代理），请务必保持 **`Allow LAN`（允许局域网连接）处于关闭状态**，仅监听 `127.0.0.1`，防止在咖啡厅、酒店等公共 Wi-Fi 下被同网段设备扫描蹭网或反向探测。
2. **清理旧版软件残留**：若机器曾安装过已停更的 Clash for Windows，卸载后请手动检查并清理 `%USERPROFILE%\.config\clash` 目录与残留的旧版 TAP-Windows 虚拟网卡驱动（在“网络连接 `ncpa.cpl`”中卸载不再使用的旧虚拟适配器），避免与现代 WinTUN 产生路由干扰。
3. **坚持系统时间自动同步**：在 Windows 设置的“时间和语言”中开启“自动设置时间”，并在双系统（Windows + Linux）环境下统一硬件时钟标准（UTC），避免因时间偏差超过 30 秒导致 **SS-2022** 与 **VMess** 节点全线握手失败。
4. **验证实际出口与路由链路**：配置完成后，可通过 `curl -I https://www.google.com` 验证命令行代理通路，并通过 `route print -4` 与 `Get-NetAdapter` 确认 WinTUN 虚拟网卡状态与跃点优先级完全符合预期。

### 2. IPv6 双栈泄漏、网卡卸载（RSC/LSO）降速排查与一键诊断脚本

在宽带已全面普及原生 IPv6 的国内网络环境中，Windows 10/11 默认遵循 **IPv6 优先（Happy Eyeballs / RFC 6724）** 策略。如果你的代理节点或 TUN 配置仅接管了 IPv4 路由，而物理网卡仍持有公网 IPv6 地址，浏览器访问支持双栈的海外站点时就会直接走原生 IPv6 撞墙或暴露真实归属地。治理手段极其明确：要么在 Mihomo/sing-box 中开启完整双栈支持（`ipv6: true` 并在 TUN 中正确路由 `::/0`），要么在不需要 IPv6 代理时于 Mihomo 中设置 `ipv6: false` 并结合防火墙/网卡属性合理管控。

此外，少数搭载特定 Realtek 或 Intel 网卡驱动的 Windows 主机在开启 WinTUN 后会出现吞吐莫名卡死在 20–30 Mbps 的怪象，根因往往是物理网卡的 **RSC（接收段合并）** 或 **LSO（大发送卸载）** 与虚拟网卡队列发生冲突。此时可在设备管理器对应网卡的“高级”属性中尝试关闭 IPv4/IPv6 的 LSO 与 RSC 进行对照验证。

最后，附上一份可直接粘贴进 Windows PowerShell 运行的**五合一代理网络健康诊断脚本**，用于瞬间盘点注册表代理、WinHTTP、本地监听端口、虚拟网卡状态与出站连通性：

```powershell
Write-Host "=== 1. WinINet 注册表系统代理状态 ===" -ForegroundColor Cyan
Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings" |
  Select-Object ProxyEnable, ProxyServer, ProxyOverride

Write-Host "`n=== 2. WinHTTP 系统服务代理状态 ===" -ForegroundColor Cyan
netsh winhttp show proxy

Write-Host "`n=== 3. 本地代理端口监听核查 (7890/7897/10808/10809) ===" -ForegroundColor Cyan
Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
  Where-Object { $_.LocalPort -in @(7890, 7897, 10808, 10809) } |
  Select-Object LocalAddress, LocalPort, OwningProcess

Write-Host "`n=== 4. 活跃虚拟网卡 (WinTUN / VPN / WSL) 与跃点数 ===" -ForegroundColor Cyan
Get-NetIPInterface -AddressFamily IPv4 |
  Where-Object { $_.ConnectionState -eq "Connected" } |
  Sort-Object InterfaceMetric |
  Select-Object InterfaceAlias, InterfaceMetric, Dhcp | Format-Table -AutoSize

Write-Host "=== 5. 默认路由优先级 (0.0.0.0/0 Top 3) ===" -ForegroundColor Cyan
Get-NetRoute -DestinationPrefix "0.0.0.0/0" -ErrorAction SilentlyContinue |
  Sort-Object RouteMetric | Select-Object -First 3 InterfaceAlias, NextHop, RouteMetric | Format-Table -AutoSize
```

借助这份诊断视图，无论是注册表残留、端口冲突、企业 VPN 跃点抢占还是 WinTUN 未能正确挂载，都能在数秒内一目了然。

---

## 十二、Windows 多场景配置矩阵、局域网共享与企业受管环境边界

不同使用习惯的 Windows 用户，对网络延迟、分流粒度与系统侵入性的容忍度截然不同。盲目照搬“全开 TUN + 全开全局”往往只会引入不必要的兼容性问题。

### 1. 四类典型 Windows 用户的最优架构决策矩阵

| 用户画像 | 推荐客户端与内核 | 推荐接管模式 | DNS 与 TUN 核心参数 | 关键配套配置 |
| :--- | :--- | :--- | :--- | :--- |
| **日常轻度办公与查阅资料** | **Clash Verge Rev**（Mihomo） | **系统代理模式**（不开 TUN） | 默认规则分流，无需提权 | 配合 UWP 回环豁免工具放行 Microsoft Store 与 Copilot |
| **全栈 / AI / 云原生开发者** | **Clash Verge Rev**（Mihomo）或 **v2rayN**（sing-box） | **WinTUN 服务模式**（或纯代理 + ZeroOmega） | `stack: mixed` + `fake-ip` + `dns-hijack` | 配置 Windows 11 `.wslconfig` 镜像网络、PowerShell `pon/poff` 与 Git 按域名代理 |
| **PC / 主机联机游戏玩家** | **Clash Verge Rev**（Mihomo） | **WinTUN 服务模式** + 进程分流 | 节点必须开启 `udp: true`；协议首选 **SS-2022 / TUIC v5** | 前置 `PROCESS-NAME` 放行 BT/下载软件直连；确认游戏服务器区域节点具备 Full Cone NAT |
| **企业内网 + 公司 VPN 办公** | **Clash Verge Rev**（Mihomo） | **系统代理**（首选）或 **精细排除网段 TUN** | 必须配置 `nameserver-policy` 与 `route-exclude-address` | 严格排除公司内网 IP 段与私域后缀，避免抢占企业 VPN 跃点 |

### 2. 将 Windows 主机作为局域网临时代理网关（手机 / Switch / PS5 接入）

在没有部署 OpenWrt 旁路软路由的家庭或酒店环境中，可以将运行着 Clash Verge Rev 或 v2rayN 的 Windows 电脑临时充当局域网代理入口，供同一 Wi-Fi 下的手机、平板或游戏机接入：

1. **开启客户端 `Allow LAN`（允许局域网连接）**：确认本地混合端口（如 `7897`）已绑定到 `0.0.0.0`，并在 Windows 终端通过 `ipconfig` 查清本机局域网 IPv4 地址（例如 `192.168.31.100`）。
2. **仅向私有局域网网段放行防火墙**：切勿在公共网络配置文件中放行全部入站流量，应在管理员 PowerShell 中限定仅允许“专用网络（Private）”子网访问该端口：

```powershell
New-NetFirewallRule -DisplayName "Allow LAN Proxy 7897" `
  -Direction Inbound `
  -Profile Private `
  -Action Allow `
  -Protocol TCP `
  -LocalPort 7897
```

3. **理解游戏主机 HTTP 代理的天然局限**：在 Nintendo Switch 或 PlayStation 5 的 Wi-Fi 设置中填入 `192.168.31.100:7897` 后，可以大幅加速游戏商店浏览与系统/游戏更新包下载（均走 HTTP/HTTPS TCP 流量），但**无法加速依赖 UDP 协议的实时联机对战**，NAT 类型通常仍停留在较严格级别。若需为游戏主机提供全协议 UDP 加速，需使用支持虚拟路由器转发的方案或在路由器层部署透明网关。

### 3. 远程桌面（RDP）、SMB 局域网共享与企业受管电脑（GPO）注意事项

- **RDP 远程桌面（TCP/UDP 3389）与局域网 NAS（SMB 445）保护**：当你从外部或局域网通过 Windows 远程桌面连接该主机时，如果主机的 WinTUN 意外劫持了局域网私有网段路由，极易导致开启 TUN 的瞬间远程桌面直接掉线失联。因此，任何需要远程维护的 Windows 主机，在开启 TUN 前务必在配置中显式加入 `route-exclude-address: [10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16]`，并在 `fake-ip-filter` 中排除局域网主机名与 `.local` 后缀，确保内网管理通道永远拥有最高直连优先级。
- **企业域控（AD / Intune GPO）受管电脑的边界**：在大型企业统一配发的 Windows 笔记本上，IT 部门可能通过组策略（GPO）锁定了 `Internet Settings` 注册表修改权限、禁用了非签名驱动加载（阻止 WinTUN 安装）或通过 EDR 终端检测软件审计所有未授权的本地代理监听进程。在此类受管终端上，切勿尝试强行提权或绕过企业安全基线；如确有合理研发查资料需求，应遵循企业信息安全合规流程，或严格在个人自有设备上部署跨境开发与学习环境。


