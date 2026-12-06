---
title: "Clash for Windows（CFW）停更深度复盘、供应链风险与无损迁移指南"
updatedAt: "2026-12-05"
readingTime: "约 22 分钟"
---

## 七、停更时间线、技术遗产与架构终结复盘

在 Windows 桌面代理客户端的发展史上，**Clash for Windows（简称 CFW）** 曾是事实上的行业标准。它由开发者 Fndroid 维护，凭借直观的图形界面、强大的 Parsers 订阅预处理机制以及深度集成的 Clash Premium 内核，在 2019 年至 2023 年间几乎定义了桌面端代理工具的交互范式。然而，2023 年 11 月 2 日，CFW 作者正式宣布项目永久停止更新，并彻底清空了 GitHub 仓库与全部历史 Releases 安装包；几乎在同一时期，原版 [Clash](/clients/clash/) 内核及 Clash Premium 闭源内核也宣告归档与下线。

许多存量用户存在一种典型误区：“我电脑上几年前装的 CFW 0.20.39 还能双击打开，机场订阅也能导入，为什么非要折腾迁移？”从工程与信息安全视角看，“还能启动”与“适合继续作为系统级网络入口”之间存在巨大的鸿沟。要理解这一点，必须先看清 CFW 的底层架构遗产。

### 7.1 双重闭源架构的历史包袱

CFW 并非纯粹的开源软件。它的核心由两层组件构成：上层是基于 **Electron + Vue** 构建的闭源图形前端，下层则是默认绑定的 **Clash Premium** 闭源二进制内核。这种架构在项目活跃期提供了极佳的“开箱即用”体验，但在项目永久停更后，立即暴露出三个不可逆的技术死结：

1. **内核冻结导致的协议断代**：Clash Premium 停留在 2023 年秋天的代码快照，此后代理生态爆发的新一代抗封锁协议（如 VLESS + Reality、Hysteria2、TUIC v5、Shadowsocks-2022 等）均无法被旧内核识别。即便手动替换第三方内核，CFW 前端界面也没有对应的配置字段解析器与状态展示逻辑。
2. **Electron 运行时的历史安全漏洞**：CFW 最终版本捆绑的是 2023 年以前的 Chromium 与 Node.js 运行时。浏览器内核与 V8 引擎每年都会修复大量高危远程代码执行（RCE）与内存越界漏洞。代理客户端在解析外部 YAML 订阅、加载远程规则或调用内置 Web 视图时，陈旧的 Electron 运行时本身就会扩大本地攻击面。
3. **特权服务（Service Mode）与虚拟网卡驱动失修**：为了在 Windows 上实现无需每次提权的 TUN 模式，CFW 引入了以 `SYSTEM` 高权限运行的 `Clash Core Service`，并依赖旧版 Wintun 驱动。随着 Windows 11 23H2/24H2 内核驱动签名策略与防火墙机制的演进，无人维护的高权限后台服务不仅容易引发断网与蓝屏兼容问题，更可能成为本地提权的潜在隐患。

### 7.2 厘清生态分叉：Clash、Clash Premium、CFW 与 Mihomo 的真实关系

很多老用户在迁移前最容易混淆的一件事，是把图形界面（GUI）与底层代理内核（Core）混为一谈。在讨论停更与平替时，必须严格区分以下四个完全不同的工程实体：

- **原版 Clash 开源内核**：由 Dreamacro 使用 Go 语言开发的经典开源规则代理内核，已于 2023 年 11 月正式归档（Archived）。它奠定了 YAML 配置格式与策略组模型，但原生不含 TUN 模式与部分高级规则集能力。
- **Clash Premium 闭源内核**：同样由 Dreamacro 维护的闭源免费发行版，独家提供了 TUN 模式、Script 脚本分流、Rule Providers 规则集和基础域名嗅探。它曾是 CFW 的默认心脏，随原版项目同步下线。
- **Clash for Windows（CFW）**：由独立开发者 Fndroid 编写的闭源跨平台桌面前端（尽管名字带 Windows，后期也曾发布 macOS/Linux 版本），本身不负责转发数据包，而是通过本地 REST API 调度底层的 Clash Premium 二进制文件。
- **Mihomo（原 Clash.Meta）开源内核**：由开源社区基于原版 Clash 分叉并深度重构的现代内核。它不仅以完全开源的方式补齐并超越了 Clash Premium 的 TUN 与规则集能力，还率先引入了 VLESS Reality、Hysteria2、TUIC v5、MRS 二进制规则集与现代 DNS 分流架构，成为当今 [Clash Verge Rev](/clients/clash-verge/)、Clash Meta for Android 等活跃客户端的共同基座。

这也解释了为什么**“手动把 Mihomo 二进制文件改名替换进 CFW 目录”并不是长期方案**：虽然早期部分极客曾尝试用 Mihomo 替换 CFW 目录下的 `clash-win64.exe`，但 CFW 的 Electron 前端从未针对 Mihomo 的新 API 字段、新协议展示结构、Sniffer 开关以及 `Rule Providers` 新接口做适配，强行套壳不仅容易导致前端面板报错、流量统计失真，也完全无法修复旧版 Electron 运行时的安全漏洞。

### 7.3 架构代际演进对比：CFW vs 现代开源平替

通过下面的架构对比图，可以直观看到 CFW 与当前主流继任者 [Clash Verge Rev](/clients/clash-verge/)（基于 Rust Tauri + 开源 [Mihomo](/clients/clash-meta/) 内核）在资源占用、代码透明度与内核演进能力上的本质差异：

```text
[已停更架构：Clash for Windows (CFW)]
┌──────────────────────────────────────────────────────────┐
│  闭源 Electron GUI (旧版 Chromium + Node.js 运行时)       │
│  ├── 内存常驻：约 150MB ~ 350MB（多视图下进一步膨胀）     │
│  ├── 订阅修改：Parsers (YAML/JS) + Mixin (独立于内核)    │
│  └── 漏洞状态：永久冻结，无上游安全补丁                   │
└───────────────────────────┬──────────────────────────────┘
                            │ Named Pipe / Local REST API
┌───────────────────────────▼──────────────────────────────┐
│  闭源 Clash Premium 内核（2023年11月冻结）                │
│  ├── 协议支持：SS / VMess / Trojan / Snell（无新协议）    │
│  └── 驱动接口：旧版 Wintun + 闭源 Service Mode 服务       │
└──────────────────────────────────────────────────────────┘

[现代开源架构：Clash Verge Rev + Mihomo (Clash.Meta)]
┌──────────────────────────────────────────────────────────┐
│  开源 Tauri GUI (Rust 后端 + 系统原生 WebView2 渲染)      │
│  ├── 内存常驻：约 30MB ~ 80MB（启动快、无冗余浏览器进程） │
│  ├── 订阅修改：Merge (YAML覆写) + Script (JS全局/单配)   │
│  └── 透明审计：全量源码公开，社区持续迭代与安全修复       │
└───────────────────────────┬──────────────────────────────┘
                            │ External Controller / IPC
┌───────────────────────────▼──────────────────────────────┐
│  开源 Mihomo 内核（原 Clash.Meta，持续活跃维护）          │
│  ├── 协议支持：VLESS Reality / Hysteria2 / TUIC / SS2022  │
│  ├── 规则引擎：MRS 二进制规则集 / GeoSite / 现代 Sniffer  │
│  └── 系统集成：新版 Wintun + 开源 Verge Service 提权服务  │
└──────────────────────────────────────────────────────────┘
```

因此，彻底告别 CFW 并非盲目追新，而是基于**协议可用性、系统安全性与长期可维护性**的理性工程决策。

---

## 八、搜索引擎假官网与二次打包供应链投毒解剖

自 CFW 官方仓库在 2023 年 11 月清空以来，围绕“Clash for Windows 下载”“CFW 汉化版”“CFW 官网最新安装包”形成的黑灰产供应链投毒已成为中文互联网代理圈最高发的安全事件之一。由于官方正版已不存在任何发布渠道，当前在主流搜索引擎中排名前列的所谓“CFW 官网”，几乎全部由第三方建站者甚至恶意攻击团伙控制。

### 8.1 假冒官网的典型特征与诱导路径

恶意站点通常会利用新用户的检索习惯，构建一套极具迷惑性的伪装体系：

- **高度仿冒的域名与界面**：注册包含 `clashforwindows`、`clash-windows`、`cfw-download`、`clashcn` 等关键词的 `.com`、`.net`、`.org` 或 `.cc` 域名，直接套用开源文档模板甚至高仿 GitHub Releases 页面样式，制造“官方镜像站”的错觉。
- **伪造版本号与“持续更新”假象**：CFW 官方最终公开版本号定格在 `0.20.39`。任何宣称提供 `0.21.x`、`0.22.x`、“2025/2026 最新复活版”、“内置免费高速节点特别版”或“全网独家汉化绿色版”的站点，均属于典型的二次打包或钓鱼分发源。
- **搜索引擎竞价与 SEO 寄生**：部分攻击者通过购买搜索广告位，或入侵高权重站点的二级目录发布下载页，确保在用户搜索“Clash 下载”时排在开源仓库之前。

### 8.2 二次打包客户端的常见攻击链条

代理软件天然具备极高的系统权限：它不仅接管全机网络流量，还往往以管理员身份安装虚拟网卡与系统服务。一旦用户运行了被投毒的 CFW 安装包，攻击者通常会在后台静默执行以下恶意行为：

| 攻击阶段 | 常见技术手段 | 对用户的直接危害 |
| :--- | :--- | :--- |
| **持久化驻留** | 注册伪装的系统服务、写入计划任务（Scheduled Tasks）或修改注册表 `Run` 启动项 | 即使卸载假 CFW，后台木马依然随开机自启 |
| **订阅与凭据窃取** | Hook 客户端配置加载函数，将导入的机场订阅 URL、节点密码加密回传至 C2 服务器 | 机场流量被盗刷、账号因多地异常 IP 登录被封禁 |
| **剪贴板与资产劫持** | 后台常驻进程监控 Windows 剪贴板，正则匹配加密货币地址（BTC/ETH/TRC20）并静默替换 | 转账资产直接打入攻击者钱包，且几乎无法追回 |
| **中间人流量劫持** | 利用管理员权限向 Windows `受信任的根证书颁发机构` 静默导入自签名 CA 证书 | 攻击者可解密本地 HTTPS 流量，窃取 Cookie、网银及交易所会话 |
| **恶意代理节点注入** | 在本地配置中硬编码隐藏代理规则，将特定金融或登录域名路由至攻击者控制的恶意出口 | 账号密码与双因素认证会话暴露于中间人节点 |

### 8.3 历史环境自查与风险排查清单

如果你此前曾从非官方 GitHub 渠道下载过所谓“汉化版”“绿色版”或“最新复活版”CFW，建议立即在管理员权限的 PowerShell 中执行以下基础核查，确认系统是否存在异常驻留与证书污染：

```powershell
# 1. 检查是否存在名称可疑的系统服务（重点排查非官方路径的代理服务）
Get-CimInstance Win32_Service | Where-Object {
    $_.Name -match "clash|proxy|cfw|mihomo" -or $_.PathName -match "clash"
} | Select-Object Name, State, StartMode, PathName | Format-Table -AutoSize

# 2. 检查开机计划任务中是否隐藏了异常脚本或伪装程序
Get-ScheduledTask | Where-Object {
    $_.TaskPath -notlike "\Microsoft\*" -and $_.State -ne "Disabled"
} | Select-Object TaskName, TaskPath, State | Format-Table -AutoSize

# 3. 审计当前用户与本机“受信任的根证书颁发机构”中最近安装的非微软/非标准证书
Get-ChildItem Cert:\LocalMachine\Root, Cert:\CurrentUser\Root |
    Where-Object { $_.Subject -notmatch "Microsoft|DigiCert|GlobalSign|Sectigo|ISRG|VeriSign|GeoTrust|Entrust|Baltimore|Comodo" } |
    Select-Object PSChildName, Subject, NotBefore, NotAfter | Format-Table -AutoSize

# 4. 检查注册表常见自启动项
Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run",
                 "HKLM:\Software\Microsoft\Windows\CurrentVersion\Run"
```

若在上述核查中发现来源不明的根证书、指向 `%TEMP%` 或 `%AppData%\Roaming\` 下随机命名 `.exe` 的自启动项，或发现无法解释的剪贴板篡改现象，单纯卸载客户端并不足以确保安全，最稳妥的做法是**备份个人文档后重装干净的 Windows 系统**，并立即重置所有机场订阅链接与重要网站密码。

### 8.4 被忽视的本地控制端口暴露面：`external-controller` 风险

除了恶意二次打包，存量 CFW 用户还面临一个常被忽略的本地网络安全风险——**无鉴权的本地 REST API 控制端口暴露**。Clash 内核通过 `external-controller`（通常监听在 `127.0.0.1:9090` 或随机端口）接收前端界面的配置重载、节点切换与连接查询指令。

在部分老旧 CFW 配置或开启了“允许局域网连接（Allow LAN）”且同时把控制地址改成 `0.0.0.0:9090` 的环境中，如果配置文件里没有设置强随机的 `secret:` 令牌，会产生两类高危风险：
- **局域网任意设备接管**：在咖啡厅、酒店或公司公共 Wi-Fi 下，同一子网内的其他主机可以直接向你的 `9090` 端口发送 `PUT /configs` 请求，强行将你的代理内核切换到攻击者控制的恶意配置文件，甚至读取你的本地连接日志。
- **浏览器跨站与 DNS Rebinding 攻击**：即便是绑定在 `127.0.0.1`，若未设置 `secret`，当你用浏览器访问恶意网页时，恶意脚本可能通过特定跨源或 DNS 重绑定技术探测本地控制端口。现代客户端（如 Clash Verge Rev）在设计上已经默认采用 Named Pipe / Unix Domain Socket 或强制生成随机 `secret` 来收紧本地控制面，这也是必须淘汰老旧 CFW 的重要安全原因之一。

在验证任何现代代理客户端安装包时，除了核对 GitHub Releases 官方页面公布的 SHA256 哈希，还可在 PowerShell 中运行 `Get-AuthenticodeSignature .\installer.exe` 检查数字签名状态，并将哈希值提交至多引擎安全查杀平台复核，避免任何来源不明的压缩包进入生产环境。

---

## 九、协议栈断代与现代机场订阅兼容性缺口

除了安全风险，推动存量 CFW 用户迁移的最直接现实痛点，是**现代机场订阅与自建节点在 CFW 中大面积报错或无法加载**。随着网络审查与流量识别技术的升级，主流中转机场与自建服务已全面向新一代传输协议演进，而冻结在 2023 年底的 Clash Premium 内核已经无法解析这些现代字段。

### 9.1 协议与核心特性兼容矩阵

下表系统对比了 CFW（Clash Premium 最终版）与现代开源生态核心（Mihomo / Clash Verge Rev 以及 [sing-box](/clients/sing-box/)）在协议栈、传输层与分流引擎上的代际差异：

| 技术维度 / 特性 | Clash for Windows（Clash Premium 最终版） | Clash Verge Rev（内置 Mihomo 内核） | sing-box 核心平台 |
| :--- | :--- | :--- | :--- |
| **Shadowsocks / AEAD** | 支持（不支持 SS-2022） | 完整支持（含 Shadowsocks-2022） | 完整支持（含 Shadowsocks-2022） |
| **VMess / Trojan** | 支持基础 TLS / WS / gRPC | 完整支持（含多种混淆与现代传输） | 完整支持 |
| **VLESS + XTLS Vision** | **不支持**（导入直接报错或忽略节点） | **完整原生支持** | **完整原生支持** |
| **VLESS + Reality** | **不支持**（无 Reality 握手与公钥解析） | **完整原生支持** | **完整原生支持** |
| **Hysteria2（QUIC 拥塞控制）** | **不支持**（仅极旧实验性支持 Hysteria1） | **完整原生支持** | **完整原生支持** |
| **TUIC v5** | **不支持** | **完整原生支持** | **完整原生支持** |
| **WireGuard 出站** | 实验性支持，字段不完整 | 完整支持（含多端点与保留字段） | 完整支持 |
| **uTLS 浏览器指纹伪装** | 仅部分协议支持早期指纹库 | 全面支持 `chrome`/`firefox`/`safari`/`randomized` | 全面支持 |
| **规则集格式（Rule Providers）** | 仅支持纯文本 `yaml` / `text`（加载慢、占内存） | 支持 **MRS 二进制规则集**（毫秒加载、极低内存） | 支持 **SRS 二进制规则集** |
| **域名嗅探（Sniffer）** | 功能简陋，对 TUN 模式回环与 QUIC 支持弱 | 完整支持 HTTP/TLS/QUIC 嗅探与强制覆盖目标 | 原生深度集成多协议嗅探 |
| **DNS 能力** | 基础 DoH/DoT，缺乏灵活的按域分流策略 | 支持 `nameserver-policy`、DoQ、DoH3、ECS | 支持多上游策略路由与 EDNS0 |

### 9.2 典型报错现象与底层成因拆解

当你在 CFW 中导入一份现代机场提供的标准 Clash Meta/Mihomo 订阅，或导入自己搭建的节点配置时，通常会遇到以下三类典型故障：

1. **配置加载失败：`unsupported proxy type: vless` 或 `hysteria2`**
   这是最常见的硬性中断。Clash Premium 内核在反序列化 YAML 配置文件的 `proxies:` 列表时，只要遇到无法识别的 `type` 字段，整个配置文件就会直接校验失败，导致界面弹出红框错误，甚至连同一个订阅里原本兼容的 Trojan/SS 节点也一并无法加载。
2. **字段解析异常：`unknown cipher: 2022-blake3-aes-128-gcm`**
   许多注重防重放攻击与低 CPU 开销的线路（如部分 [IEPL](/routes/iepl/) 或 [BGP 中转](/routes/bgp/) 服务）已逐步将老旧的 `aes-128-gcm` 升级为 **Shadowsocks-2022**。CFW 内核密码套件库中不存在 `2022-blake3-*` 算法，因此节点会直接报加密方式未知。
3. **规则集解析崩溃：`invalid rule type: GEOSITE` 或 `behavior: classical` 兼容异常**
   现代分流规则广泛采用 `GEOSITE,cn,DIRECT`、`GEOSITE,openai,AI` 或 `format: mrs` 来大幅缩减配置文件体积。CFW 内核仅认识传统的 `GEOIP` 与文本规则，遇到 `GEOSITE` 或 `RULE-SET` 引用 `.mrs` 二进制文件时会直接中断解析。

部分机场为了照顾极少数仍在死守 CFW 的老用户，不得不通过订阅转换后端（Subconverter）强行剔除 VLESS Reality 与 Hysteria2 节点、降级规则集。这意味着继续使用 CFW 不仅让你承担安全风险，还会让你在不知情的情况下**白白丢失机场订阅中体验最好、抗封锁能力最强的核心节点**。

---

## 十、从 CFW 到 Clash Verge Rev 的无损迁移全流程

对于习惯了 CFW 交互逻辑的 Windows 用户而言，[Clash Verge Rev](/clients/clash-verge/) 是目前迁移成本最低、功能衔接最平滑的开源继任者。它不仅完整保留了 Profiles（订阅配置）、Proxies（策略组面板）、Rules（规则查看）、Connections（连接审计）等核心视图，还将 CFW 中备受极客喜爱的 **Parsers** 与 **Mixin** 进化为了更清晰、更易维护的 **Merge（合并覆写）** 与 **Script（JavaScript 扩展脚本）** 体系。

下面按工程实施顺序，拆解一套零丢失、可回滚的完整迁移方案。

### 10.1 第一步：导出并审计 CFW 本地数据目录

在卸载 CFW 之前，切勿直接删除软件，务必先备份本地配置文件与自定义规则。CFW 的核心数据默认存储在以下路径：

```text
%USERPROFILE%\.config\clash\
├── config.yaml              # 当前生效的运行时合成配置（含 Mixin 合并结果）
├── Country.mmdb             # GeoIP 数据库
├── profiles\
│   ├── list.yml             # 订阅列表元数据（记录所有机场的原始订阅 URL！）
│   ├── 1698765432100.yml    # 各订阅对应的本地缓存配置
│   └── parsers.yml          # 用户自定义的 Parsers 预处理规则（重要！）
└── service\                 # Service Mode 服务相关文件
```

请重点打开 `%USERPROFILE%\.config\clash\profiles\list.yml`，将其中所有 `url:` 字段对应的原始机场订阅链接妥善保存到本地文本或密码管理器中；同时备份 `parsers.yml` 以及你在 CFW 设置中编写过的 Mixin 内容。

### 10.2 第二步：将 CFW Parsers 迁移为 Clash Verge Rev 的 Merge 与 Script

CFW 的 `Parsers` 允许用户在每次更新订阅时自动追加规则、修改策略组或注入参数。在 Clash Verge Rev 中，这一能力被拆分为两个更优雅的机制：

- **Merge（YAML 合并配置）**：适合纯声明式的字段覆写（如修改 DNS、追加几条分流规则、开启 Sniffer）。支持 `prepend-rules`（前置规则）、`append-rules`（后置规则）、`prepend-proxies` 等直观语法。
- **Script（JavaScript 全局扩展脚本）**：适合包含逻辑判断的复杂操作（如自动筛选香港/日本节点生成专属策略组、批量为所有节点开启 `udp: true`、按正则过滤掉包含“剩余流量/到期时间”的提示节点）。

#### 场景 A：纯规则追加与参数覆写（CFW YAML Parser → Verge Rev Merge）

假设你过去在 CFW 的 `Settings -> Profiles -> Parsers` 中使用了如下配置，用于把自定义开发域名走直连、把特定 AI 服务走指定策略组：

```yaml
# 【旧方案：CFW Parsers 示例】
parsers:
  - reg: ^https://.*$
    yaml:
      prepend-rules:
        - DOMAIN-SUFFIX,internal.company.com,DIRECT
        - DOMAIN-SUFFIX,anthropic.com,Proxy
        - DOMAIN-SUFFIX,claude.ai,Proxy
      append-rules:
        - IP-CIDR,192.168.0.0/16,DIRECT,no-resolve
```

在 **Clash Verge Rev** 中，无需再写晦涩的正则匹配头。只需进入 `订阅（Profiles）` 页面，点击右上角（或左侧全局扩展区域）的 **全局扩展覆写配置（Global Merge）**，右键选择“编辑文件”，直接写入以下标准 YAML：

```yaml
# 【新方案：Clash Verge Rev 全局 Merge 覆写】
prepend-rules:
  - DOMAIN-SUFFIX,internal.company.com,DIRECT
  - DOMAIN-SUFFIX,anthropic.com,Proxy
  - DOMAIN-SUFFIX,claude.ai,Proxy

append-rules:
  - IP-CIDR,192.168.0.0/16,DIRECT,no-resolve

# 顺便启用 Mihomo 现代域名嗅探，大幅提升 TUN 模式与分流准确度
sniffer:
  enable: true
  parse-pure-ip: true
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
```

#### 场景 B：动态脚本处理（CFW JS Parser → Verge Rev Script）

如果你过去在 CFW 中用 JavaScript 动态修改订阅（例如自动注入自定义 DNS、强制所有节点开启 UDP 转发、或自动提取日本/新加坡节点组成低延迟测速组），在 Clash Verge Rev 中打开 **全局扩展脚本（Global Script）**，填入标准的 `main(config)` 函数即可。下面是一个经过工程验证、可直接复用的迁移模板：

```javascript
// 【新方案：Clash Verge Rev 全局扩展脚本（JS）】
function main(config) {
  // 1. 确保基础数组存在，防止空配置报错
  if (!config.proxies) config.proxies = [];
  if (!config["proxy-groups"]) config["proxy-groups"] = [];
  if (!config.rules) config.rules = [];

  // 2. 批量为所有代理节点开启 UDP 支持（确保游戏、语音、QUIC 正常）
  config.proxies.forEach((proxy) => {
    proxy.udp = true;
  });

  // 3. 过滤出名称包含“日本”或“JP”的节点，动态构建一个自动测速分组
  const jpNodes = config.proxies
    .filter((p) => /日本|JP|Tokyo|Osaka/i.test(p.name))
    .map((p) => p.name);

  if (jpNodes.length > 0) {
    config["proxy-groups"].unshift({
      name: "🇯🇵 日本低延迟自动",
      type: "url-test",
      proxies: jpNodes,
      url: "https://www.gstatic.com/generate_204",
      interval: 300,
      tolerance: 50,
    });
  }

  // 4. 在规则最顶部注入高优先级自定义规则
  const customRules = [
    "PROCESS-NAME,Tailscale.exe,DIRECT",
    "DOMAIN-SUFFIX,openai.com,🇯🇵 日本低延迟自动",
    "DOMAIN-SUFFIX,chatgpt.com,🇯🇵 日本低延迟自动",
  ];
  config.rules = [...customRules, ...config.rules];

  // 5. 统一覆写为防泄露、支持 DoH 的现代 Mihomo DNS 架构
  config.dns = {
    enable: true,
    ipv6: false,
    "enhanced-mode": "fake-ip",
    "fake-ip-range": "198.18.0.1/16",
    "fake-ip-filter": [
      "*.lan",
      "*.local",
      "localhost.ptlogin2.qq.com",
      "+.msftconnecttest.com",
      "+.msftncsi.com",
      "ntp.*.com",
      "time.*.com",
    ],
    "default-nameserver": ["223.5.5.5", "119.29.29.29"],
    nameserver: [
      "https://doh.pub/dns-query",
      "https://dns.alidns.com/dns-query",
    ],
    "proxy-server-nameserver": [
      "https://doh.pub/dns-query",
      "https://dns.alidns.com/dns-query",
    ],
    "respect-rules": true,
    "nameserver-policy": {
      "geosite:cn,private": [
        "https://doh.pub/dns-query",
        "https://dns.alidns.com/dns-query",
      ],
      "geosite:geolocation-!cn": [
        "https://dns.cloudflare.com/dns-query",
        "https://dns.google/dns-query",
      ],
    },
  };

  return config;
}
```

> **工程提示**：在 Clash Verge Rev 中，`Merge` 与 `Script` 既可以绑定到“全局”，也可以右键单个订阅单独绑定。建议将通用 DNS、Sniffer 和个人直连域名放在全局，而将针对某个特定机场节点名称正则的脚本绑定到该单条订阅，避免多机场切换时出现策略组名称冲突。

### 10.3 第三步：CFW Mixin 字段向 Mihomo 现代字段的映射对照

许多老用户的 CFW Mixin 中包含不少已经废弃或行为发生变化的旧字段。直接把旧 Mixin 原封不动粘贴到 Clash Verge Rev 的覆写中，往往会导致 Mihomo 内核启动报错。下表列出最常见的字段变更映射：

| CFW / Clash Premium 旧写法 | Mihomo / Clash Verge Rev 现代写法 | 说明与排坑要点 |
| :--- | :--- | :--- |
| `tun: { stack: gvisor }` | `tun: { stack: mixed }` | Mihomo 下 `mixed`（TCP 走 system、UDP 走 gvisor）兼顾高吞吐与兼容性 |
| `dns: { fallback: [...] }` | `respect-rules: true` + `nameserver-policy` | 现代 Mihomo 推荐直接按分流规则与 `geosite` 分流 DNS，彻底消除海外域名本地解析污染 |
| `experimental: { ignore-resolve-fail: true }` | 无需配置（已废弃） | 保留旧 `experimental` 无效字段可能触发警告或校验失败 |
| `cfw-bypass: [...]` | 在 Verge Rev 设置 -> 系统代理 -> 绕过列表配置 | `cfw-*` 前缀属于 CFW 前端私有指令，Mihomo 内核不识别 |
| `cfw-latency-url: ...` | 在 Verge Rev 设置 -> 测试链接配置 | 同样属于前端私有指令，需在图形界面设置中配置 |
| `profile: { store-selected: true }` | Verge Rev 内置持久化策略组记忆 | 依然兼容，但无需在每个订阅中重复手写 |

### 10.4 第四步：验证迁移结果

完成订阅导入与覆写后，切勿急着卸载 CFW，按以下四步执行验证：
1. 在 Clash Verge Rev 中彻底退出 CFW（确保托盘图标消失，避免 7890 端口冲突）。
2. 启动 Clash Verge Rev，在“代理”面板对节点执行一次延迟测试，确认 VLESS Reality、Hysteria2 等新协议节点均已正常显示且可测出有效延迟。
3. 开启“系统代理”或安装“服务模式（Service Mode）”后开启“虚拟网卡模式（TUN）”。
4. 打开“连接（Connections）”面板，分别访问国内网站（如 `baidu.com`）与海外网站，确认规则列分别命中 `DIRECT` 与预期代理策略组，且无大量 `DNS lookup failed` 报错日志。

---

## 十一、Windows 系统代理残留清理与网络栈复位指南

在卸载 CFW 或从 CFW 切换到其他客户端的过程中，Windows 用户最常遭遇的灾难性故障是：**卸载完 CFW 后，整台电脑突然“彻底断网”**——微信、QQ 或许还能发消息，但 Chrome/Edge 浏览器全部报 `ERR_PROXY_CONNECTION_FAILED`，Microsoft Store 与 Windows Update 无法连接，Git/npm/pip 终端命令全部超时。

### 11.1 断网的四大底层根源

这种现象并非网卡损坏，而是 CFW 在非正常退出或直接卸载时，遗留了系统级网络接管状态：

1. **WinINet 注册表代理开关未归零**：CFW 开启“System Proxy”本质上是修改了当前用户的注册表项 `HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings`，将 `ProxyEnable` 设为 `1`，并将 `ProxyServer` 指向 `127.0.0.1:7890`。如果 CFW 在开启系统代理的状态下崩溃、被强制杀进程或直接卸载，系统依然把所有浏览器流量发往已经无人监听的 `7890` 端口。
2. **环境变量残留**：部分用户曾手动在系统环境变量中写入 `HTTP_PROXY` / `HTTPS_PROXY` 指向 CFW 端口，导致终端工具持续连接死端口。
3. **CFW Service Mode 高权限服务残留**：CFW 安装的 `Clash Core Service` 不会随绿色版文件夹删除而自动注销，残留服务可能继续占用后台端口或与 Clash Verge Rev 的 `verge-service` 冲突。
4. **旧版 Wintun / TAP 虚拟网卡路由残留**：开启 TUN 模式异常退出后，Windows 路由表可能残留指向虚拟网卡的默认路由（`0.0.0.0/0`），导致真实物理网卡的出口数据包被黑洞吞噬。

### 11.2 一键式 PowerShell 深度清理与网络栈复位脚本

请以 **管理员身份运行 Windows PowerShell**，逐段执行以下命令，彻底清除 CFW 的所有系统级网络残留：

```powershell
# ============================================================
# 第一步：清理 WinINet 系统代理注册表（解决浏览器 ERR_PROXY_CONNECTION_FAILED）
# ============================================================
$regPath = "HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings"
Set-ItemProperty -Path $regPath -Name ProxyEnable -Value 0
Remove-ItemProperty -Path $regPath -Name ProxyServer -ErrorAction SilentlyContinue
Remove-ItemProperty -Path $regPath -Name AutoConfigURL -ErrorAction SilentlyContinue

# 通知 Windows 系统立即刷新网络设置（无需重启浏览器）
$signature = @'
[DllImport("wininet.dll", SetLastError = true, CharSet=CharSet.Auto)]
public static extern bool InternetSetOption(IntPtr hInternet, int dwOption, IntPtr lpBuffer, int dwBufferLength);
'@
$wininet = Add-Type -MemberDefinition $signature -Name WinINet -Namespace Native -PassThru
$wininet::InternetSetOption([IntPtr]::Zero, 39, [IntPtr]::Zero, 0) | Out-Null # INTERNET_OPTION_SETTINGS_CHANGED
$wininet::InternetSetOption([IntPtr]::Zero, 37, [IntPtr]::Zero, 0) | Out-Null # INTERNET_OPTION_REFRESH

# ============================================================
# 第二步：重置 WinHTTP 代理与排查残留环境变量
# ============================================================
netsh winhttp reset proxy

# 检查用户级与系统级是否残留 HTTP_PROXY / HTTPS_PROXY / ALL_PROXY
[Environment]::GetEnvironmentVariables("User") | Format-Table -AutoSize
[Environment]::GetEnvironmentVariables("Machine") | Format-Table -AutoSize
# 如发现指向 127.0.0.1:7890 的变量，可按需取消下面注释执行清理：
# [Environment]::SetEnvironmentVariable("HTTP_PROXY", $null, "User")
# [Environment]::SetEnvironmentVariable("HTTPS_PROXY", $null, "User")

# ============================================================
# 第三步：停止并彻底删除 CFW 残留的系统服务
# ============================================================
$cfwServiceNames = @("Clash Core Service", "clash-core-service")
foreach ($svc in $cfwServiceNames) {
    if (Get-Service -Name $svc -ErrorAction SilentlyContinue) {
        Stop-Service -Name $svc -Force -ErrorAction SilentlyContinue
        sc.exe delete "$svc"
        Write-Host "已清理残留服务: $svc" -ForegroundColor Green
    }
}

# ============================================================
# 第四步：重置 DNS 缓存、Winsock 与 TCP/IP 协议栈（彻底修复路由异常）
# ============================================================
ipconfig /flushdns
netsh winsock reset
netsh int ip reset
```

执行完第四步的 `netsh winsock reset` 与 `netsh int ip reset` 后，**请重启一次 Windows 系统**。重启后，你的物理网卡路由表、WinINet 代理状态与系统服务列表将恢复到完全干净的基线状态，此时再全新安装 Clash Verge Rev 或其他现代客户端，即可彻底杜绝“端口冲突”“TUN 无法启动”或“断网残留”等疑难杂症。

### 11.3 迁移与清理后高频故障排查速查表

即便严格按照步骤执行了清理，不同 Windows 版本（Windows 10 LTSC、Windows 11 23H2/24H2）以及第三方安全软件环境仍可能触发几类典型报错。遇到异常时，可按以下排查矩阵快速定位根因：

| 故障现象 / 报错信息 | 高概率底层根因 | 标准化排查与修复动作 |
| :--- | :--- | :--- |
| **新客户端启动报 `bind: address already in use`** | 旧 CFW 后台进程仍在驻留，或 `Clash Core Service` 未卸载，持续占用了 `7890`/`9090` 端口；也可能是 Windows Hyper-V 保留端口区间冲突 | 运行 `netstat -ano \| findstr :7890` 定位 PID 并终止残留进程；在 Verge Rev 中将混合端口改为高位端口（如 `7897` 或 `17890`） |
| **开启 TUN 模式失败，提示 `Failed to create TUN` 或服务未就绪** | 未安装 Verge Rev 自带的服务模式（Service Mode），或杀毒软件（如部分国产安全卫士）拦截了 `wintun.dll` 驱动加载 | 先在系统设置中点击“服务模式 -> 安装”，确认 `verge-service` 处于 Running 状态；若仍失败，检查杀毒软件隔离区是否误报拦截了 `mihomo.exe` 或 `wintun.dll` |
| **首次启动新客户端卡在下载 `GeoIP.dat` / `GeoSite.dat`** | 新安装的客户端尚未建立代理通路，却试图直连 GitHub 拉取数据库文件导致超时 | 先关闭“自动更新 Geo 数据库”或临时使用机场的普通节点建立连接，再手动触发一次 Geo 数据库更新；也可在有网环境下载后手动放入 Verge Rev 配置目录 |
| **开启代理后部分国内网站打开极慢或提示“地区限制”** | 迁移过来的旧规则集过时，未包含国内新域名，或 `DNS` 配置中 `respect-rules` 未生效导致国内域名解析到了海外 CDN IP | 检查日志面板中该域名的命中规则；在全局覆写中启用 `nameserver-policy`，确保 `geosite:cn` 明确走阿里/腾讯 DoH，同时刷新本地 DNS 缓存 |
| **关闭客户端后部分 Electron 软件（如 VS Code、Discord）仍无法联网** | 软件启动时缓存了旧的系统代理环境变量或 Chromium 内部网络栈尚未收到 `INTERNET_OPTION_REFRESH` 通知 | 彻底退出并重启对应客户端；对于 VS Code，检查设置中的 `http.proxy` 是否曾手动硬编码了 CFW 的 `127.0.0.1:7890` |
| **开启 TUN 后局域网打印机、NAS（如 `192.168.1.x`）无法访问** | `fake-ip-filter` 漏掉了局域网 `.local` / `.lan` 域名，或路由表把私有网段流量送进了虚拟网卡 | 在 `rules` 最顶部保留 `IP-CIDR,192.168.0.0/16,DIRECT,no-resolve` 与 `IP-CIDR,10.0.0.0/8,DIRECT,no-resolve`，并在 `tun` 下显式开启 `auto-route: true` 与私有网段排除 |

---

## 十二、多场景平替选型决策矩阵与长期维护建议

虽然 Clash Verge Rev 在交互习惯上最贴近 CFW，但 Windows 平台的现代开源代理生态已经非常多元。不同的使用习惯、硬件配置与协议需求，对应着不同的最优平替方案。

### 12.1 Windows 平台主流开源平替决策矩阵

| 推荐平替客户端 | 底层内核 | 核心技术优势 | 最适合的用户画像 | 需要注意的局限 |
| :--- | :--- | :--- | :--- | :--- |
| **[Clash Verge Rev](/clients/clash-verge/)** | Mihomo（原 Clash.Meta） | 开源免费、Rust Tauri 极低内存占用、Merge/Script 覆写强大、与 CFW 逻辑无缝衔接 | 绝大多数原 CFW 用户、依赖多机场 YAML 策略组切换的日常与办公人群 | 纯自建且只有单条 VLESS/Hysteria2 链接时，需手动组装 YAML 或用转换工具 |
| **[v2rayN](/clients/v2rayn/)** | Xray-core + sing-box 双核（亦可扩展 Mihomo） | 老牌开源极客工具、直接导入分享链接（`vless://`、`hy2://`）、自定义路由直观 | 自建 VPS 节点用户、同时管理大量单节点与订阅、习惯轻量经典界面的开发者 | 界面偏向传统工具风格，对机场复杂 Clash 策略组视图的直观度不如 Verge Rev |
| **[sing-box](/clients/sing-box/)（CLI / 图形前端）** | sing-box 原生核心 | 性能与内存控制业界顶尖、统一 JSON 配置模型、跨 Windows/Linux/macOS/移动全端 | 运维工程师、WSL2 深度用户、追求极简脚本自动化与统一跨平台配置的技术人员 | 原生官方 Windows 端以命令行为主，编写 JSON 规则存在一定学习门槛 |
| **Mihomo 内核 + Web 面板（如 Metacubexd）** | Mihomo 纯内核 | 零 GUI 进程开销、可通过 `nssm` 或计划任务注册为后台静默服务，浏览器远程管控 | 长期挂机服务器、低内存老旧设备、局域网共享代理主机 | 无系统托盘快捷开关，需要通过浏览器面板切换节点 |

### 12.2 告别 CFW 后的长期安全卫生规范

完成客户端迁移只是第一步。代理工具处于操作系统网络栈的咽喉位置，建立长期的安全维护习惯远比单纯更换软件更重要：

1. **严守单一官方下载源**：无论选择 Clash Verge Rev、v2rayN 还是 sing-box，**只从其官方 GitHub 仓库的 Releases 页面下载安装包**，彻底屏蔽搜索引擎中的中文“官网”“高速下载站”与网盘合集包。下载完成后，养成在 PowerShell 中用 `Get-FileHash <安装包路径> -Algorithm SHA256` 核对官方发布页校验值的习惯。
2. **遵循最小权限原则使用 TUN 模式**：日常仅浏览网页或使用支持系统代理的软件时，优先使用“系统代理”模式；仅在需要接管终端 CLI、游戏客户端、UWP 应用或 Docker/WSL 流量时再开启 TUN 模式。对于内网办公电脑，开启 TUN 前务必将企业内网网段（如 `10.0.0.0/8`、`172.16.0.0/12`）与企业域名加入 `fake-ip-filter` 与直连规则，防止内网 VPN 或单点登录异常。
3. **定期审计订阅链接与覆写脚本**：不要随意复制来路不明的第三方“神级覆写脚本”或远程 JS 配置，因为 JavaScript 扩展脚本在客户端上下文中执行，恶意的远程脚本完全有能力篡改路由规则或注入隐蔽出站节点。所有纳入 `Global Script` 的代码都应自己逐行读懂。
4. **保持内核与 Geo 数据库周期性更新**：每隔 1 至 2 个月关注一次 Mihomo 或 sing-box 核心的稳定版更新，及时同步 `geoip.dat`、`geosite.dat` 与规则集，既能第一时间获得新协议与抗干扰优化，也能确保国内直连分流表持续准确，避免误将国内大流量网站拖入代理通道消耗带宽。

---

## 十三、开发者与企业办公场景下的迁移排坑实录

对普通网页浏览用户而言，从 CFW 切换到 Clash Verge Rev 往往十分钟即可完成；但对于重度依赖终端、容器、虚拟机与企业内网 VPN 的软件工程师及办公用户，迁移过程中常会遇到几类极具隐蔽性的网络故障。下面逐一给出底层成因与标准化解法。

### 13.1 告别 CFW 时代的 TAP 模式与 UWP 回环豁免

在 CFW 早期版本中，许多用户习惯通过“TAP Device”安装 OpenVPN TAP-Windows 虚拟网卡来实现全局接管，并频繁点击内置的 `UWP Loopback` 工具为 Microsoft Store、OneNote、Xbox 应用开启回环豁免。迁移到现代客户端后，这两项历史操作都需要更新认知：

- **彻底卸载旧版 TAP-Windows 虚拟网卡**：现代 Mihomo 与 sing-box 均已全面转向由 WireGuard 团队维护的高性能三层驱动 **Wintun**。如果电脑里仍残留当年 CFW 安装的 `Clash TAP-Windows Adapter V9`，它不仅会拖慢 Windows 网络接口枚举速度，还可能与新版 Wintun 的自动路由产生跃点数（Metric）争抢。请在“设备管理器 -> 网络适配器”中卸载旧的 TAP 虚拟网卡，并在 Clash Verge Rev 中通过官方 Service Mode 启用标准的 Wintun TUN 模式。
- **UWP 应用联网的现代解法**：如果使用传统“系统代理”模式，Windows UWP 沙箱默认禁止应用访问 `127.0.0.1` 回环地址，仍需使用系统回环豁免工具（Clash Verge Rev 在设置中同样保留了“UWP 工具”入口）；但只要开启了现代 **TUN 模式**，流量是在 IP 层被虚拟网卡直接拦截，不再经过 `127.0.0.1` 代理端口，因此绝大多数 UWP 应用与微软商店无需任何回环豁免即可直接正常联网。

### 13.2 WSL2、Docker Desktop 与终端开发工具的代理衔接

许多开发者在 CFW 时代习惯把代理端口硬编码在 `~/.bashrc`、`~/.gitconfig` 或 `~/.ssh/config` 中（例如 `127.0.0.1:7890`）。迁移到 Clash Verge Rev 后，请注意其默认混合端口（Mixed Port）通常为 **`7897`**（可在设置中手动改回 `7890` 以兼容旧脚本，但前提是确认 CFW 已彻底停止）。

针对 **WSL2（Windows Subsystem for Linux）**，最容易踩坑的是跨子系统代理连通性：
1. **Windows 11 22H2 及以上推荐开启镜像网络（Mirrored Mode）**：在 `%USERPROFILE%\.wslconfig` 中添加如下配置后，WSL2 与宿主机共享回环网络接口，在开启 Clash Verge Rev 的 TUN 模式或开启 `autoProxy` 后，Linux 子系统内的 `apt`、`curl`、`git`、`cargo` 均可无缝直通，无需再手动获取宿主机虚拟网关 IP 或关闭 Windows 防火墙。

```ini
# 文件路径：%USERPROFILE%\.wslconfig
[wsl2]
networkingMode=mirrored
dnsTunneling=true
autoProxy=true
```

2. **旧版 NAT 模式下的防火墙放行**：若因环境限制必须保留 WSL2 的 NAT 模式，除了在 Clash Verge Rev 中开启“允许局域网连接（Allow LAN）”，还必须在 Windows Defender 防火墙中为 `mihomo.exe`（或 `verge-mihomo.exe`）放行来自 `vEthernet (WSL)` 虚拟交换机子网的入站 TCP 流量，否则 WSL2 中 `curl` 会一直卡在 `Connection timed out`。
3. **Git over SSH 走代理的端口同步**：对于通过 `ssh.github.com:443` 或原生 `22` 端口拉取代码的场景，记得同步更新 `~/.ssh/config` 中的 `ProxyCommand` 端口号：

```text
Host github.com
  Hostname ssh.github.com
  Port 443
  User git
  ProxyCommand connect -H 127.0.0.1:7897 %h %p
```

### 13.3 企业内网 VPN 与现代 TUN 模式的路由冲突排查

在公司内网环境中同时使用企业 VPN（如 Cisco AnyConnect、GlobalProtect、FortiClient、深信服 EasyConnect 或公司自建 WireGuard）与个人代理客户端时，开启 TUN 模式极易触发路由表打架——表现为连上公司 VPN 后外网全断，或开启 TUN 后内网 GitLab/Jira/OA 全部无法打开。

其底层原因在于：**企业 VPN 客户端和 Mihomo TUN 模式都会向 Windows 路由表注入高优先级的默认路由（`0.0.0.0/0` 或分半路由 `0.0.0.0/1` + `128.0.0.0/1`），并抢占系统主 DNS 服务器配置。** 解决这类冲突的标准工程策略如下：

1. **优先采用“系统代理 + 浏览器分流”共存方案**：在必须开启企业全隧道 VPN 的工作时段，关闭代理客户端的 TUN 模式，仅开启“系统代理”，并将企业内网域名后缀（如 `*.corp.local`、`*.company.internal`）以及私有网段（`10.*`、`172.16.*`、`192.168.*`）完整填入系统代理绕过列表（Bypass List）。这样企业内部客户端与内网流量继续走企业 VPN 隧道，浏览器访问外部资料则走代理端口，两者互不干扰。
2. **必须同时使用 TUN 时的排除规则**：如果确实需要开启 TUN，请在 Clash Verge Rev 的全局覆写（Merge）中明确配置 `tun.route-exclude-address` 将公司内网网段排除在虚拟网卡接管之外，同时在 `dns.nameserver-policy` 中将公司内部域名的 DNS 解析指向企业内网 DNS 服务器 IP，避免 Mihomo 将公司内网域名错误地送往公共 DoH 服务器导致解析失败（NXDOMAIN）。
3. **快速定位路由抢占的诊断命令**：当发生双隧道冲突时，可在 PowerShell 中运行 `route print -4` 查看 `0.0.0.0` 目标对应的接口 IP 与跃点数（Metric），再配合 `Resolve-DnsName internal.company.com` 检查域名是否被错误解析为 `198.18.x.x`（Fake-IP 段）。如果内网域名返回了 `198.18.x.x`，将其加入 `dns.fake-ip-filter` 即可立竿见影地恢复内网服务访问。

### 13.4 多机场订阅聚合与旧版策略组平滑过渡

不少 CFW 资深用户过去会在本地维护三到五份不同机场的订阅（例如一份主打 [IEPL 专线](/routes/iepl/) 的低延迟主力机场，一份主打 [住宅/原生 IP](/ip/native/) 解锁流媒体的备用机场），并在 CFW 中手动来回切换 Profile。迁移到基于 Mihomo 内核的 Clash Verge Rev 后，可以借此机会升级为更现代的 **`proxy-providers`（代理集合）多订阅聚合架构**：通过一份统一的本地 YAML 配置同时拉取多家服务商的节点集合，在策略组中直接实现“主力专线自动故障转移至备用 BGP 节点”的 `fallback` 容灾链路，再也不必在主力线路突发波动时手动去切换整个配置文件。

Clash for Windows 曾是一个时代的优秀工具，但它的历史使命已在 2023 年 11 月画上句号。理解其停更背后的架构局限、认清假官网供应链投毒的现实威胁，并通过规范的步骤完成配置迁移、系统残留清理与开发办公环境适配，才能让你的 [Windows 桌面网络环境](/platforms/windows/) 真正迈入安全、高速、可持续演进的现代开源代理时代。
