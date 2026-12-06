---
title: "Clash 规则生态架构、YAML 规范演进与跨平台继承体系深度专论"
updatedAt: "2026-12-05"
readingTime: "约 22 分钟"
---

## 七、Clash 生态演进史与架构边界厘清（2018–2026）

在现代网络代理技术发展史中，Clash 早已超越单一开源软件的范畴，演变为一套以“声明式 YAML 配置 + 自顶向下规则分流 + 策略组调度”为核心的行业事实标准。然而，由于 2023 年底原版仓库的骤然删库事件，以及社区随后涌现的大量衍生内核与图形前端，大量新手甚至具备一定网络基础的运维人员，仍频繁将“原版 Clash”“Clash.Meta / Mihomo”“Clash Verge Rev”与“Clash for Windows”混为一谈。在深入配置语法与网络排障之前，必须先从软件工程与供应链视角，彻底厘清这些实体之间的边界。

### 1. 原版内核的兴起、闭源分支与 2023 年 11 月删库事件

原版 Clash 由开发者 Dreamacro 于 2018 年使用 Go 语言发起，其核心创新在于将传统代理工具的“单一节点切换 + PAC 脚本”范式，重构为基于 YAML 配置文件的规则路由引擎。随后，作者推出了两套并行发布的内核形态：完全开源的 Clash 社区版，以及以闭源二进制形式分发的 Clash Premium（高级版）。诸如 TUN 虚拟网卡、Rule-Providers 远程规则集、Script 规则引擎与 Relay 链式代理等关键企业级能力，最初均仅存在于闭源的 Clash Premium 中。

2023 年 11 月初，受外部环境与开源生态剧烈变动的影响，原版 `Dreamacro/clash` 仓库以及生态内最具代表性的桌面图形客户端 `Fndroid/clash_for_windows_pkg`（即 Clash for Windows，简称 CFW）相继宣布永久停止维护并彻底删除 GitHub 仓库与历史 Release。这一事件直接终结了原版 Clash 内核的生命周期：不仅所有未修复的安全漏洞与内存缺陷永久冻结，而且原版内核原生缺失对 VLESS、XTLS Reality、Hysteria2、TUIC v5、Shadowsocks 2022 等现代抗干扰传输协议的支持。

### 2. 四类核心实体的严格架构区分

当前仍在活跃演进的“Clash 生态”，实际上是由**协议规范、开源内核、图形前端、商业实现**四个层级解耦协作而成的体系。下表对最容易混淆的四类对象作出严格界定：

| 实体名称 | 架构层级 | 当前维护状态 | 核心定位与技术边界 | 典型适用建议 |
| :--- | :--- | :--- | :--- | :--- |
| **原版 Clash（Dreamacro）** | 底层代理内核（Go） | **已永久停更并删库**（2023.11） | 奠定 Clash YAML 规范与规则引擎架构，但已停止演进且缺乏现代协议支持。 | 仅作历史档案参考，严禁在新环境中部署旧版二进制文件。 |
| **Mihomo（原 Clash.Meta）** | 底层代理内核（Go） | **活跃维护**（MetaCubeX 团队） | 社区最主流的 Clash 继承内核，完全开源实现 TUN、Sniffer、MRS 规则集与全部现代协议栈。 | 作为桌面端、Android 端及 Linux 软路由的底层核心引擎运行。 |
| **Clash Verge Rev** | 跨平台桌面 GUI（Rust + Tauri） | **活跃维护**（开源社区） | 面向 Windows / macOS / Linux 的图形交互壳，默认内置并调度 Mihomo 内核，支持配置覆写。 | 当前桌面端最推荐的主力客户端，替代已停更的 CFW。 |
| **Clash for Windows（CFW）** | 桌面 GUI（Electron 闭源） | **已永久停更并删库**（2023.11） | 历史普及度极高的闭源桌面客户端，当前无官方源、无安全补丁、无法解析新协议节点。 | 存量用户应尽快完整卸载并平滑迁移至 [Clash Verge Rev](/clients/clash-verge/)。 |

需要特别强调的是，除上述 Clash 规则体系外，近年来以 Go 语言编写的新一代通用代理平台 [sing-box](/clients/sing-box/) 也形成了独立的 JSON 配置生态。两者并非“新旧替代”的零和关系：Clash / Mihomo 生态凭借庞大的商业订阅存量、直观的 YAML 可读性以及成熟的策略组交互体验，依然在个人桌面、移动端与家庭旁路由中占据主导地位；而 sing-box 则凭借高度模块化的出站/入站抽象与极致的跨平台统一内核特性，在高级自建与新一代跨端客户端中快速扩张。

### 3. 三大主流代理生态（Clash / sing-box / Xray）架构范式深层对照

在决定是否长期深耕 Clash YAML 生态之前，有必要将其与当前并行的另两大核心生态（sing-box 与 Xray-core）进行工程维度上的横向比对。三者在配置表达力、内存模型、订阅生态与客户端形态上存在本质差异：

| 工程维度 | Clash / Mihomo 生态 | sing-box 生态 | Xray-core 生态 |
| :--- | :--- | :--- | :--- |
| **配置语言与可读性** | YAML（缩进层级直观、支持锚点复用与注释，人工维护成本低） | JSON（结构严谨但冗长，原生不支持注释，通常依赖模板或工具生成） | JSON（配置项细碎，路由与策略分离，手工编写复杂分流较繁琐） |
| **规则集与内存模型** | 原生支持 `.mrs` 二进制规则集与 `rule-providers` 远程热更新，内存控制优秀 | 原生支持 `.srs` 二进制规则集，架构极致精简，多平台内存占用极低 | 依赖 `geosite.dat` / `geoip.dat` 全量文件，动态热更新能力较弱 |
| **策略组与交互生态** | 行业最完善的策略组体系（`select` / `url-test` / `fallback` / `load-balance`），Web 面板生态丰富 | 支持 `selector` 与 `urltest`，但桌面端统一交互面板生态仍在持续完善 | 核心本身无内置策略组概念，高度依赖前端 GUI（如 v2rayN）实现节点切换 |
| **商业订阅原生支持度** | **极高**（绝大多数服务商均将 Clash / Mihomo YAML 作为默认主力格式） | 逐步普及（部分新锐服务商开始提供原生 sing-box 订阅，存量仍常需转换） | 高（通用 Base64 节点列表天然兼容，但缺乏统一的分流规则下发标准） |
| **核心优势定位** | 个人桌面、移动端与家庭软路由的**全能规则分流首选** | 追求全平台单一内核统一架构的极客、自建与移动端轻量部署 | 服务端出站/入站前沿协议（如 XTLS-Vision、Reality）的原创发源地 |

从上述对比可以清晰看出，Clash 生态的核心护城河并不局限于某一种传输协议，而在于它将“节点集合（Proxies）”“调度策略（Proxy Groups）”“分流规则（Rules）”与“DNS 策略”高度统一在一份人类可读、机器可热更新的声明式配置文件之中。这也是即便原版仓库在 2023 年 11 月彻底退出历史舞台，整个社区依然迅速在 MetaCubeX/mihomo 的旗帜下完成无痛接管与代际跃升的根本原因。

---

## 八、Clash 数据包处理管线与规则分流引擎深度解析

许多用户在遇到“国内网站变慢”“某些应用不走代理”或“DNS 泄露”时，往往只会盲目切换节点或修改全局模式，却不清楚单个网络请求在 Clash 内核内部究竟经历了哪些阶段。理解内核的数据包处理管线，是精准调优与根治疑难杂症的前提。

### 1. 全链路数据包流转拓扑

无论上层 GUI 是 [Clash Verge Rev](/clients/clash-verge/)、Stash 还是 Linux 无头模式下的 [Mihomo 内核](/clients/clash-meta/)，当设备发起一次 TCP 或 UDP 网络连接时，数据包在内核内部均严格遵循以下六级管线流转：

```text
+-------------------------------------------------------------------------+
| 应用层请求 (浏览器 / 终端 / 移动 App / 游戏客户端)                          |
+------------------------------------+------------------------------------+
                                     |
         +---------------------------+---------------------------+
         | 路径 A: 系统代理 (HTTP/SOCKS5)                         | 路径 B: 透明代理 (TUN / TProxy)
         v                                                       v
+------------------------------------+      +------------------------------------+
| Inbound: Mixed-Port (7890/7897)    |      | Inbound: Virtual NIC (WinTun/utun) |
| 直接携带域名 (CONNECT / SOCKS5)     |      | 仅携带目标 IP (需经 DNS/Sniffer)    |
+-----------------+------------------+      +-----------------+------------------+
                  |                                           |
                  +---------------------+---------------------+
                                        v
                   +-----------------------------------------+
                   | Stage 1: DNS 引擎 (Fake-IP / Redir-Host) |
                   | - 映射虚拟 IP (198.18.0.0/16) 到真实域名  |
                   | - 或由 Sniffer 嗅探 TLS SNI / HTTP Host  |
                   +--------------------+--------------------+
                                        v
                   +-----------------------------------------+
                   | Stage 2: Rule Matcher (规则分流引擎)     |
                   | - 自顶向下逐条匹配，首次命中即短路退出     |
                   | - 优先级: 进程/域名/Rule-Set -> IP/GeoIP |
                   +--------------------+--------------------+
                                        v
                   +-----------------------------------------+
                   | Stage 3: Proxy Group (策略组调度器)      |
                   | - Select / URL-Test / Fallback / LB     |
                   | - 决定最终出站节点或直连 (DIRECT/REJECT)  |
                   +--------------------+--------------------+
                                        v
                   +-----------------------------------------+
                   | Stage 4: Outbound Dialer (协议封装出站)  |
                   | - 封装为 VLESS Reality / Hysteria2 / SS |
                   | - 经物理网卡发往目标代理服务器或直连目标   |
                   +-----------------------------------------+
```

### 2. 规则匹配的“自顶向下短路”与 `no-resolve` 机制

Clash 规则引擎（`rules:` 区块）的执行逻辑严格遵循**自顶向下顺序扫描、首次命中即短路（Short-Circuit Evaluation）**原则。这意味着规则的排列顺序直接决定分流结果的正确性与性能开销：

1. **精准域名与进程规则必须前置**：诸如 `PROCESS-NAME`、`DOMAIN`、`DOMAIN-SUFFIX`、`DOMAIN-KEYWORD` 以及域名类 `RULE-SET` 仅在内存中执行哈希查表或前缀树（Trie）匹配，耗时在微秒级，且无需触发任何外部 DNS 解析。
2. **IP 类规则必须后置并谨慎使用 `no-resolve`**：当内核遇到 `IP-CIDR`、`IP-CIDR6` 或 `GEOIP` 规则时，如果当前连接携带的是**域名**（例如来自浏览器系统代理或 Fake-IP 还原出的域名），内核默认会**暂停匹配并向本地配置的 DNS 服务器发起一次真实 A/AAAA 解析**，拿到目标 IP 后再判断该 IP 是否落入规则网段。

这就是生产环境中最经典的性能与隐私陷阱：假设某条被屏蔽的海外域名未能命中前面的域名规则，继续向下流转到了 `GEOIP,CN,DIRECT`（且未加 `no-resolve`）。此时内核为了判断它是不是中国 IP，会被迫在本地触发一次 DNS 解析。如果本地 DNS 配置不当，不仅会额外增加数十毫秒的解析延迟，还会导致查询请求直接暴露给本地宽带运营商，引发典型的 DNS 污染或泄露。因此，**对于已知只需基于纯 IP 连接匹配、或位于代理兜底规则（`MATCH`）之前的 `IP-CIDR` / `GEOIP` 规则，若明确不希望其触发域名解析，必须显式追加 `,no-resolve` 参数**。但需注意，`GEOIP,CN,DIRECT` 如果用于兜底识别未收录进域名列表的国内网站，则不能盲目加 `no-resolve`，而应通过健康的 `dns` 分流策略（见 [DNS 解析与防泄露指南](/knowledge/dns-guide/)）来保障本地解析纯净度。

### 3. Fake-IP 与 Redir-Host 的底层权衡

在 TUN 虚拟网卡或软路由透明代理模式下，应用发起请求前必先调用系统 DNS 获取 IP。Clash 生态为此设计了两种截然不同的 DNS 增强模式（`enhanced-mode`）：

| 对比维度 | `fake-ip` 模式（默认推荐） | `redir-host` 模式（传统模式） |
| :--- | :--- | :--- |
| **核心工作原理** | 内核拦截 DNS 请求后，**零等待**直接从保留网段（如 `198.18.0.0/16`）分配一个虚拟 IP 返回给应用，同时在内存 LRU 表中记录 `虚拟 IP <-> 真实域名` 映射。连接建立时直接还原域名并由远端节点解析。 | 内核拦截 DNS 请求后，必须先向上游 DNS 发起真实查询并将真实 IP 返回给应用；连接建立时再根据内存缓存反查该 IP 对应的域名。 |
| **解析延迟与防污染** | **极低延迟、彻底防本地污染**。境外域名全程不在本地解析，完全交由代理节点出站端执行远端 DNS 解析，同时天然保留 CDN 节点就近调度优势。 | 本地必须先完成 DNS 解析才能建立连接，增加了至少 1 个 RTT 的首包延迟；若上游 DNS 配置失误，极易拿到被污染的假 IP。 |
| **局域网与应用兼容性** | 部分强依赖真实 IP 校验的应用（如 STUN/NAT 穿透、局域网 NAS/打印机、部分游戏反作弊、Tailscale/ZeroTier、NTP 时间同步）可能异常，**必须维护完备的 `fake-ip-filter` 白名单**。 | 应用拿到的是真实公网/内网 IP，与传统网络栈兼容性极佳，几乎不与 P2P、游戏联机或内网穿透工具冲突。 |
| **典型适用场景** | 个人桌面端日常上网、AI 开发、流媒体解锁、对首包响应速度敏感的绝大多数现代网络环境。 | 复杂企业内网环境、强依赖真实 IP 回环的特殊业务、或无法维护白名单的遗留终端设备。 |

### 4. UDP 转发机制、NAT 穿透与 Sniffer 嗅探器的协同逻辑

在现代互联网流量中，TCP 已不再是唯一主角：HTTP/3（QUIC）、实时音视频通话（WebRTC / Discord / Telegram 语音）、在线游戏联机以及 DNS 查询本身均重度依赖 UDP 传输。然而，许多用户在 Clash 生态中经常遭遇“网页秒开但语音断线、游戏无法匹配或 YouTube 进度条长时间卡顿”的问题，其根源往往出在 UDP 转发链路与域名嗅探机制的配合失当上：

1. **端到端 `udp: true` 校验**：节点配置文件中必须显式声明 `udp: true`（在多数现代机场订阅中默认开启，但部分旧版 Shadowsocks 或中转转发规则可能未开放 UDP 端口映射）。即便客户端配置了 `udp: true`，只要整条传输链路中的任意一环（本地系统代理不支持 UDP、运营商防火墙阻断 UDP、中转机未转发 UDP 或落地节点服务端未启用 UDP Relay）存在短板，所有 UDP 数据包都会静默丢弃。值得注意的是，常规 Windows/macOS **系统代理（HTTP 代理）本身仅能承载 TCP 流量**，若希望桌面端游戏、语音软件或 QUIC 流量走代理，必须切换至 TUN 虚拟网卡模式或让应用原生支持 SOCKS5 UDP Associate（详见 [TUN 模式与系统代理原理对比](/knowledge/tun-vs-system-proxy/)）。
2. **NAT 类型（Full-Cone vs Symmetric）对联机的影响**：在游戏主机（如 Nintendo Switch、PS5）或 P2P 语音场景中，NAT 类型直接决定能否与远端玩家建立直连通道。若上游节点协议本身基于 TCP 隧道模拟 UDP 封装且服务端仅支持对称型 NAT（Symmetric NAT），主机测速往往显示 `NAT Type D` 甚至无法组队；只有当落地节点与内核完整支持 Full-Cone NAT 映射时，才能获得流畅的联机体验。
3. **Sniffer 嗅探器如何补救纯 IP 直连应用的分流盲区**：部分客户端应用（如 Telegram 桌面端、某些内置 DoH 的浏览器、硬编码 IP 的移动 App）会绕过操作系统的默认 DNS 解析器，直接向硬编码的公网 IP 发起 TLS 或 QUIC 连接。在这种场景下，即便开启了 Fake-IP 模式，内核接到的也只是一串裸 IP，导致基于 `DOMAIN-SUFFIX` 或 `RULE-SET` 的域名分流规则全部失效。Mihomo 内核引入的 `sniffer` 模块会在连接握手瞬间深度读取首包明文元数据——对于 HTTPS 读取 TLS ClientHello 中的 **SNI（Server Name Indication）**，对于 HTTP 读取请求头中的 **Host**，对于 HTTP/3 读取 QUIC 初始包中的 SNI——随后借助 `override-destination: true` 将连接目标还原为真实域名并重新送入规则引擎匹配。不过，对于使用自定义非标准 TLS 握手或证书绑定极严的少数私有协议（如部分智能家居网关、苹果推送服务 `+.push.apple.com`），则需通过 `skip-domain` 显式放行，防止嗅探改写目标引发握手失败。

### 5. 逻辑组合规则（`AND` / `OR` / `NOT`）与精细化路由控制

传统原版 Clash 的单条件规则在面对复杂网络场景时常常捉襟见肘（例如“仅拦截发往海外 443 端口的 UDP QUIC 流量，但放行国内视频网站与 UDP 游戏端口”）。在现代 Mihomo 继承规范中，内核完整支持布尔逻辑组合规则与子规则表（`sub-rules`），使单条规则具备了近乎防火墙级的精准表达能力：

- **精准屏蔽境外 HTTP/3（QUIC）降级防卡顿**：当本地宽带对 UDP/443 存在晚高峰 QoS 限速时，可直接配置 `AND,((NETWORK,UDP),(DST-PORT,443),(NOT,((GEOIP,CN)))),REJECT`。浏览器收到 ICMP/拒绝响应后会在数十毫秒内无感降级为标准 TCP TLS 1.3 连接，既彻底消除 YouTube 进度条长时间转圈，又不会误伤国内音视频或海外联机游戏使用的其他 UDP 端口。
- **进程与目标联合绑定**：在开发环境中，若希望仅让特定命令行工具（如 `git.exe` 或 `curl`）访问 `github.com` 时走独立的高速开发节点，而浏览器访问普通站点仍走默认组，可使用 `AND,((PROCESS-NAME,git.exe),(DOMAIN-SUFFIX,github.com)),Dev-Proxy` 实现零干扰隔离。
- **子规则集（`sub-rules`）降低全局遍历开销**：当某台设备存在大量仅针对单一进程或特定入站端口的专属分流策略时，可先通过一条顶层 `SUB-RULE,(NETWORK,UDP),udp-routing` 将 UDP 流量导入独立的子规则表，避免海量 TCP 网页请求每次都冗余遍历数十条仅对 UDP 有效的判断条件，从而进一步降低高并发场景下的 CPU 匹配开销。

---

## 九、生产级 Clash / Mihomo YAML 完整配置剖析与模块化范式

为了直观展示现代 Clash 生态（基于 Mihomo 内核规范）的工程最佳实践，下文给出一份可直接落地的生产级配置骨架，涵盖入站并发优化、双栈防泄露、分流 DNS、Sniffer 嗅探、远程策略组与 `.mrs` 二进制规则集。

```yaml
# ==========================================
# 基础入站与性能控制参数（Mihomo 内核规范）
# ==========================================
mixed-port: 7897                  # 统一混合端口，同时承接 HTTP 与 SOCKS5
allow-lan: false                  # 仅本机使用时建议关闭，局域网共享时改为 true
bind-address: "127.0.0.1"
mode: rule                        # 日常必须保持 rule 分流模式
log-level: warning                # 生产环境避免 info/debug 带来的高磁盘与 CPU 消耗
ipv6: false                       # 无明确 IPv6 代理需求时建议关闭，防止 AAAA 泄漏绕过分流
unified-delay: true               # 统一延迟测速：剔除 TCP/TLS 握手噪声，更真实反映节点响应
tcp-concurrent: true              # 开启 TCP 并发连接，同时向多解析 IP 发起握手并取最快者
find-process-mode: strict         # 精准进程匹配模式，支持 PROCESS-NAME 规则
global-client-fingerprint: chrome # 统一 TLS 客户端指纹，降低特征识别概率

profile:
  store-selected: true            # 持久化用户手动选择的策略组节点
  store-fake-ip: true             # 持久化 Fake-IP 映射，避免重启客户端后已开连接失效

# ==========================================
# 域名嗅探器（修复纯 IP 连接与透明代理域名丢失）
# ==========================================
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

# ==========================================
# 防污染分流 DNS 引擎
# ==========================================
dns:
  enable: true
  ipv6: false
  listen: 127.0.0.1:1053
  enhanced-mode: fake-ip
  fake-ip-range: 198.18.0.1/16
  respect-rules: true             # 允许 DNS 查询本身遵循 rules 分流（防止境外 DoH 被阻断）
  fake-ip-filter:
    - "*.lan"
    - "*.local"
    - "localhost.ptlogin2.qq.com"
    - "+.stun.*.*"
    - "+.stun.*.*.*"
    - "time.*.com"
    - "ntp.*.com"
    - "+.msftconnecttest.com"
    - "+.msftncsi.com"
  default-nameserver:             # 仅用于解析下方 DoH/DoT 域名，必须为纯 IP
    - 223.5.5.5
    - 119.29.29.29
  proxy-server-nameserver:        # 专门解析机场节点服务器域名，确保国内解析最快最稳
    - https://223.5.5.5/dns-query
    - https://1.12.12.12/dns-query
  nameserver:                     # 默认上游加密 DNS（境外/通用）
    - https://dns.cloudflare.com/dns-query
    - https://dns.google/dns-query
  nameserver-policy:              # 国内域名强制走国内加密 DNS，保障国内 CDN 就近接入
    "geosite:cn,private":
      - https://223.5.5.5/dns-query
      - https://1.12.12.12/dns-query

# ==========================================
# 远程节点订阅集合（Proxy Providers）
# ==========================================
proxy-providers:
  PrimarySub:
    type: http
    url: "https://example.invalid/api/v1/client/subscribe?token=REPLACE_ME"
    interval: 3600
    path: ./providers/primary.yaml
    health-check:
      enable: true
      url: https://www.gstatic.com/generate_204
      interval: 300

# ==========================================
# 策略组调度架构（Proxy Groups）
# ==========================================
proxy-groups:
  - name: "Proxy-Main"
    type: select
    proxies:
      - "Auto-HK"
      - "Auto-JP"
      - "Auto-US"
      - "Fallback-Core"
      - DIRECT

  - name: "AI-Services"
    type: select
    proxies:
      - "Auto-US"
      - "Auto-JP"
      - "Auto-SG"

  - name: "Auto-HK"
    type: url-test
    use: [PrimarySub]
    filter: "(?i)(港|HK|Hong Kong)"
    url: "https://www.gstatic.com/generate_204"
    interval: 300
    tolerance: 50                 # 延迟差值小于 50ms 不切换，防止频繁抖动断连

  - name: "Auto-JP"
    type: url-test
    use: [PrimarySub]
    filter: "(?i)(日|JP|Japan|Tokyo|Osaka)"
    url: "https://www.gstatic.com/generate_204"
    interval: 300
    tolerance: 60

  - name: "Auto-SG"
    type: url-test
    use: [PrimarySub]
    filter: "(?i)(新|SG|Singapore)"
    url: "https://www.gstatic.com/generate_204"
    interval: 300
    tolerance: 60

  - name: "Auto-US"
    type: url-test
    use: [PrimarySub]
    filter: "(?i)(美|US|United States)"
    url: "https://www.gstatic.com/generate_204"
    interval: 300
    tolerance: 80

  - name: "Fallback-Core"
    type: fallback
    use: [PrimarySub]
    filter: "(?i)(IEPL|IPLC|专线|HK|SG)"
    url: "https://www.gstatic.com/generate_204"
    interval: 180

# ==========================================
# 二进制 MRS 规则集（极低内存占用与热更新）
# ==========================================
rule-providers:
  private-domain:
    type: http
    behavior: domain
    format: mrs
    url: "https://github.com/MetaCubeX/meta-rules-dat/raw/meta/geo/geosite/private.mrs"
    path: ./ruleset/private.mrs
    interval: 86400
  ai-domain:
    type: http
    behavior: domain
    format: mrs
    url: "https://github.com/MetaCubeX/meta-rules-dat/raw/meta/geo/geosite/category-ai-!cn.mrs"
    path: ./ruleset/ai.mrs
    interval: 86400
  cn-domain:
    type: http
    behavior: domain
    format: mrs
    url: "https://github.com/MetaCubeX/meta-rules-dat/raw/meta/geo/geosite/cn.mrs"
    path: ./ruleset/cn.mrs
    interval: 86400
  cn-ip:
    type: http
    behavior: ipcidr
    format: mrs
    url: "https://github.com/MetaCubeX/meta-rules-dat/raw/meta/geo/geoip/cn.mrs"
    path: ./ruleset/cn-ip.mrs
    interval: 86400

# ==========================================
# 自顶向下短路分流规则
# ==========================================
rules:
  - RULE-SET,private-domain,DIRECT
  - RULE-SET,ai-domain,AI-Services
  - RULE-SET,cn-domain,DIRECT
  - RULE-SET,cn-ip,DIRECT,no-resolve
  - MATCH,Proxy-Main
```

### 1. 策略组算法选型与风控副作用

策略组（`proxy-groups`）是 Clash 体系最具生产力的设计之一，但在高敏感业务（如 AI 订阅付费、海外银行网银、跨境电商店铺后台）中，错误选择策略组类型往往会直接触发账号风控：

- **`select`（手动选择）**：最适合固定落地场景。在访问对 IP 漂移极度敏感的账号体系时，应将业务规则绑定到独立的 `select` 策略组，锁定单一纯净节点，避免后台自动测速导致的出口 IP 突变。
- **`url-test`（自动测速优选）**：通过定时向 `generate_204` 探针发包评估延迟。生产配置中**务必设置合理的 `tolerance`（容差阈值，通常 50–100ms）**。若不设容差，两个节点延迟在 42ms 与 44ms 之间微小波动就会触发频繁切换，导致 WebSocket 长连接、SSH 会话或正在下载的大文件反复中断。
- **`fallback`（故障转移）**：严格按照节点排列顺序优先使用第一个健康节点，仅当主节点探针超时失效时才自动顺延至备用节点。对于手头拥有“主用专线 + 备用直连”的用户，`fallback` 的会话稳定性显著优于 `url-test`。
- **`load-balance`（负载均衡）**：分为 `consistent-hashing`（按目标主域名哈希固定分配节点）与 `round-robin`（按连接轮询）。**严禁对登录态网站、AI 平台或流媒体服务使用 `round-robin`**，因为同一页面的不同 API 请求若从不同国家出口发出，几乎必然触发 Cloudflare 盾或账号异常封禁。若确需利用多节点叠加多线程下载带宽，也仅应针对下载器或特定无状态 CDN 启用 `consistent-hashing`。

### 2. `.mrs` 二进制规则集 vs 传统文本规则的工程代差

早期 Clash 配置习惯在单份 YAML 中硬编码上万行 `DOMAIN-SUFFIX`，或挂载数十兆的文本型 `rule-providers` 与全量 `geosite.dat`。随着移动端与嵌入式软路由内存瓶颈凸显，MetaCubeX 生态引入了 `.mrs`（Mihomo Rule-Set）二进制规则格式：

| 指标维度 | 单文件内联 Rules | YAML/Text 远程 Rule-Provider | 全量 `geosite.dat` | `.mrs` 二进制规则集（推荐） |
| :--- | :--- | :--- | :--- | :--- |
| **冷启动解析耗时** | 较慢（需逐行解析正则与 YAML AST） | 慢（万级规则启动可达数秒） | 中等（需加载整包索引） | **极快（毫秒级反序列化直接加载）** |
| **常驻内存占用** | 高（字符串对象碎片化严重） | 高（文本切片与 GC 压力大） | 偏高（数十 MB 级常驻） | **极低（前缀树压缩，十万级规则仅数 MB）** |
| **规则维护与热更新** | 极差（需整份订阅重写） | 良好（按 `interval` 定时拉取） | 一般（需全量替换单文件） | **极佳（按需模块化拆分、独立定时热更新）** |
| **内核版本要求** | 全部 Clash 系内核 | Clash Premium / Mihomo | Mihomo 内核 | Mihomo 内核（v1.18+ 完整稳定支持） |

### 3. 多订阅聚合、正则清洗与倍率分层治理范式

在实际生产使用中，资深用户往往同时持有两套及以上订阅（例如一套高稳定专线作为主力、一套按量计费的大流量低倍率订阅作为备用或下载通道）。如果不加治理直接全量堆砌节点，策略组下拉列表会充斥诸如“剩余流量：XX GB”“官网地址：xxx”“到期时间”等无意义的假节点，甚至在自动测速组中误将 3 倍或 5 倍计费的高倍率专线选为日常大文件下载出口，导致流量额度迅速耗尽（关于流量倍率与计费机制的拆解可参考 [流量计算与倍率机制说明](/knowledge/traffic-and-multiplier/)）。

在现代 Clash / Mihomo 配置范式中，可通过 `proxy-providers` 结合 `filter` 与 `exclude-filter` 正则表达式实现零人工干预的自动化节点治理：
- **无效信息节点全局剔除**：在策略组或 Provider 层级使用 `exclude-filter: "(?i)(剩余|流量|到期|官网|套餐|重置|测试|维护|群组|频道|expire|traffic)"`，彻底将服务商下发的公告伪节点隔离出测速与选择视野。
- **高倍率节点独立隔离**：通过 `exclude-filter: "(?i)(x2|x3|x5|2x|3x|5x|2\.0|3\.0|倍率|专线Plus)"` 将高倍率节点从日常 `Auto-HK` / `Download` 组中剔除，仅在专门的高优先级 `Work-Urgent` 或 `AI-Services` 策略组中按需放行，从根本上杜绝后台系统更新或云盘同步偷跑高倍率流量。
- **YAML 锚点（Anchor & Alias）消除重复配置**：当需要维护 5 个以上地区 `url-test` 组或 10 个以上 `rule-providers` 时，可利用 YAML 原生锚点语法（如 `u: &u { type: url-test, url: "https://www.gstatic.com/generate_204", interval: 300, tolerance: 50 }`，下方以 `<<: *u` 继承）将配置文件体积压缩一半以上，同时确保全局健康检查参数高度一致、一改全改。

---

## 十、多端跨平台继承生态矩阵与选型决策树

原版 Clash 退场后，各操作系统平台均已形成清晰、稳定且长期维护的继承生态。合理选择客户端，核心在于坚持“**内核开源活跃 + 前端与系统特性深度契合 + 杜绝来路不明的二次打包**”三项原则。

### 1. 全平台活跃继承客户端全景矩阵

| 运行平台 | 首选主力客户端 | 底层内核 | 开源 / 授权形态 | 核心优势与适用人群 |
| :--- | :--- | :--- | :--- | :--- |
| **Windows / macOS / Linux** | **[Clash Verge Rev](/clients/clash-verge/)** | Mihomo | 开源免费（GPL-3.0） | Rust + Tauri 架构内存极低，原生支持 Windows Service Mode TUN、全局 Merge/Script 覆写，体验最平滑承接原 CFW。 |
| **Windows / macOS / Linux** | **Mihomo Party / Clash Nyanpasu** | Mihomo | 开源免费 | 提供更丰富的图形化规则编辑、覆写管理或轻量交互，适合偏好不同 UI 哲学的进阶桌面用户。 |
| **Android** | **Clash Meta for Android（CMFA）** | Mihomo | 开源免费（GPL-3.0） | 安卓端原汁原味的 Clash 规则体验，完整支持 `.mrs`、分应用代理（黑/白名单）与新版协议栈。 |
| **iOS / iPadOS / macOS** | **[Stash](/clients/stash/)** | 独立自研（兼容 Clash 规范） | 商业付费买断 | 苹果生态原生 Swift 编写，几乎 100% 兼容标准 Clash YAML 与覆写规则，支持 MITM 与脚本重写。 |
| **OpenWrt 软路由 / Linux** | **OpenClash / Nikki / 纯 Mihomo** | Mihomo | 开源免费 | 适合局域网透明代理，让智能电视、游戏主机（PS5/Switch/Xbox）与 IoT 设备无需单独安装客户端即可分流。 |

对于仅在 iPhone 上需要最轻量化体验且不打算编写复杂 YAML 覆写的用户，亦可参考 [Shadowrocket（小火箭）](/clients/shadowrocket/)；对于偏好独立单文件与多核切换的 Windows 老牌用户，也可对照 [v2rayN](/clients/v2rayn/)。关于多设备之间的订阅隔离与灾备配置，可进一步查阅 [多设备代理与灾备策略指南](/guides/multi-device-backup-strategy/)。

### 2. 订阅转换工作流与隐私安全边界

并非所有自建节点或服务商都原生输出符合个人偏好的 Clash YAML（例如部分仅提供通用 Base64 节点列表，或自带的规则组过于臃肿）。此时用户常借助订阅转换工具（如 Subconverter 或 Sub-Store）将原始节点链接动态渲染为定制化的 Clash 配置。

在这一环节存在一个极易被忽视的**凭据泄露风险**：你的订阅 URL 中通常直接包含账户鉴权 Token 或节点 UUID/密码。如果将订阅链接粘贴到搜索引擎上随意找到的“免费公共在线订阅转换后端”，该后端服务器的运维者（乃至未加密传输链路的中间人）在技术上完全能够记录你的原始订阅地址、窃取流量额度甚至注入恶意 `rules`（例如将特定网银或交易所域名劫持至钓鱼节点）。

**工程级安全规范建议**：
1. 优先直接使用服务商后台原生提供的 Clash / Mihomo 订阅链接，并通过客户端本地的 Merge / Script 覆写功能重构规则与策略组，**完全消除对第三方转换后端的依赖**。
2. 若确有合并多份订阅、去重或重命名节点的强需求，应优先使用 **Sub-Store 本地化/自托管实例**（运行在自有 VPS、Docker 或本地 Node 环境中），绝不将主力付费订阅提交给不受信任的公共转换站。更多订阅格式与安全细节可参见 [订阅链接原理与使用指南](/knowledge/subscription-guide/)。

### 3. 场景化配置决策矩阵

| 典型用户场景 | 推荐入站模式 | DNS 策略要点 | 策略组与分流建议 |
| :--- | :--- | :--- | :--- |
| **日常网页浏览与办公** | 系统代理（Rule 模式） | 默认分流即可 | 保持国内直连、海外走 `Auto-HK` 或 `Auto-SG` 延迟优选组。 |
| **AI 开发（Claude/OpenAI/IDE/CLI）** | **TUN 模式**（接管终端与 IDE） | Fake-IP + `respect-rules: true` | 为 AI 域名单独建立 `select` 策略组，锁定美/日/新纯净低风控节点，严禁负载均衡；详见 [AI 工具访问指南](/knowledge/ai-access-guide/)。 |
| **跨境流媒体（Netflix/Disney+/YouTube）** | 系统代理或软路由透明代理 | 必须开启 Fake-IP 防止本地 CDN 调度错位 | 按平台拆分独立 `select` 组，优先绑定具备原生解锁能力的落地节点；详见 [流媒体解锁原理指南](/knowledge/streaming-guide/)。 |
| **多终端家庭局域网与游戏主机** | 软路由 TUN / TProxy 透明代理 | 为主机/STUN/联机域名加入 `fake-ip-filter` | 联机游戏务必关闭 QUIC 干扰或为游戏节点开启 `udp: true` Full-Cone NAT 支持。 |

### 4. 不同属性 IP 落地与 Clash 策略组的风控分层调度

规则分流的终点是出口节点的 IP 质量。在评估或编排 Clash 策略组落地点时，必须严格区分三组容易被营销话术混为一谈的 IP 属性概念，并据此建立独立的业务策略组：

1. **原生 IP（Native IP）与广播 IP（Broadcast IP）**：原生 IP 指的是该 IP 地址段的注册地（WHOIS / RIR 记录）与当前实际广播部署的机房物理地理位置完全一致；广播 IP 则是将其他国家或地区注册的 IP 段通过 BGP Anycast 或路由宣告广播至目标机房。许多流媒体平台（如 Netflix 非自制剧、Disney+、AbemaTV）与区域金融服务会交叉核验 IP 的地理数据库归属，广播 IP 极易出现“物理在香港却被识别为新加坡或美国”的归属地错位。在 Clash 中，应将已验证的原生落地节点单独归入 `Streaming-Media` 策略组。
2. **机房 IP（Datacenter IP）与住宅/家宽 ISP IP（Residential / Home ISP IP）**：机房 IP 归属于云计算商或托管数据中心 ASN，带宽充沛且成本低廉，但容易被 AI 平台、跨境电商、TikTok 或反爬系统标记为高风险数据中心流量；住宅/家宽 ISP IP 归属于当地民用宽带运营商（ASN 类型为 ISP），信誉度极高，适合高风控注册、账号养护与 AI 深度调用。借助 Mihomo 的 `dialer-proxy` 链式代理能力，可以在 Clash 策略中实现“高速机房专线作为前跳入口 + 纯净静态住宅 ISP 作为最终落地”的黄金组合。
3. **静态 IP（Static IP）与动态 IP（Dynamic IP）**：静态 IP 长期固定不变，适合绑定企业白名单、海外网银登录与固定身份认证；动态 IP 会周期性轮换，有助于分散单一 IP 的并发请求风控压力，但不适合需要长期固定登录地特征的敏感账号。切勿把高价值业务与日常刷视频、BT 下载混放在同一个 `url-test` 策略组中，否则不仅浪费纯净 IP 带宽，还容易因混用行为拉低静态出口的信誉分。

---

## 十一、供应链安全审计、常见误区与边缘故障排查树

### 1. 后删库时代的供应链安全审计清单

2023 年 11 月原版 Clash 与 CFW 删库后，中文互联网迅速滋生了大量高仿“Clash 官网”“Clash for Windows 2025/2026 中文最新官方版”站点。这些站点常通过搜索引擎竞价广告或 SEO 霸屏诱导下载，其分发的安装包中频繁出现剪贴板加密货币地址劫持、浏览器 Cookie 窃取、静默植入代理后门等恶意行为。

在任何设备上部署 Clash 生态软件前，必须严格执行以下四步供应链审计：
1. **核验唯一官方源码仓库**：仅从对应开源项目的官方 GitHub Releases 页面下载（如 `clash-verge-rev/clash-verge-rev`、`MetaCubeX/mihomo`），iOS 端仅通过非大陆区官方 App Store 核对开发者实体下载。
2. **校验文件哈希（SHA256）**：下载安装包后，在 PowerShell（`Get-FileHash <文件> -Algorithm SHA256`）或 macOS/Linux 终端（`shasum -a 256 <文件>`）中比对 Release 页面附带的校验值。
3. **审查外部控制器（External Controller）暴露面**：检查配置文件中的 `external-controller` 字段。除非明确在受控局域网内调试，否则必须绑定 `127.0.0.1:9090` 而非 `0.0.0.0:9090`，且务必配置高强度 `secret` 密钥，防范网页通过 DNS Rebinding 或 CSRF 攻击静默篡改本机路由规则。
4. **警惕配置文件注入风险**：切勿直接导入陌生社群分享的“免费白嫖配置文件”，尤其需警惕其中隐藏的 `hosts` 劫持、恶意 `script` 脚本或将敏感域名指向未知节点的隐蔽规则。

### 2. 三大运营商宽带环境下的底层适配差异

即便使用完全相同的 Clash 配置，在中国电信、中国联通、中国移动三大基础运营商网络下，实际连接质量也会因国际出口路由与 QoS 策略呈现显著差异：
- **中国电信（163 / CN2）**：普通 163 骨干网在晚高峰（20:00–23:30）国际方向丢包率高，此时若节点为普通直连线路，建议在 Clash 中开启 `tcp-concurrent: true` 并优先选择基于 QUIC 的 Hysteria2 协议或经过国内 BGP 中转/专线入口的节点。
- **中国联通（4837 / 9929）**：普通 4837 线路在日美方向表现相对均衡，但在部分省份对跨省 UDP 大流量存在限速。若观察到 Hysteria2 测速极快但实际下载断流，应在策略组中准备基于 TCP + TLS（如 VLESS Reality 或 Trojan）的备用节点。
- **中国移动（CMI）**：移动宽带普遍部署多层 CGNAT 且 IPv6 普及率最高，同时部分省市对非标准端口 UDP/QUIC 存在严格限速或丢包。移动用户尤其需要关注**关闭 Clash 的 `ipv6: false`**（避免本地原生 IPv6 流量绕过代理直接触发阻断），并优先选用端口为 443 的 TLS 伪装协议。关于延迟、丢包与路由质量的量化分析，可参考 [延迟、丢包与路由质量解析](/knowledge/latency-packet-loss/) 及 [网络诊断实验室](/lab/)。

### 3. 高频边缘故障排查决策树

当 Clash 生态客户端出现“能测出延迟但网页打不开”“部分应用失联”等非典型故障时，可按以下排查树逐层定位（基础断连排查亦可同步对照 [连接失败排障指南](/troubleshooting/connection-failure/)）：

| 异常现象 | 底层根因定位 | 精准修复方案 |
| :--- | :--- | :--- |
| **开启代理后国内网站变慢、视频加载卡顿** | 1. 误切至 `Global` 全局模式；<br>2. `nameserver-policy` 未将国内域名指向国内加密 DNS，导致国内 CDN 被解析到海外节点。 | 切回 `Rule` 规则模式；在 `dns` 区块配置 `geosite:cn` 走阿里/腾讯 DoH，并确认 `cn-domain` 规则位于 `MATCH` 之前。 |
| **测速有绿色延迟数值，但浏览器全线超时** | 1. 本地系统时间误差超过 90 秒（导致 VMess/SS-2022/TLS 校验失败）；<br>2. 本地存在多款代理/VPN 工具抢占系统代理端口或路由表。 | 校准操作系统 NTP 自动时间同步；关闭浏览器内多余的 SwitchyOmega 等代理插件或残留 VPN，检查 `127.0.0.1` 监听端口是否一致。 |
| **开启 TUN 模式后局域网打印机、NAS 或微信语音异常** | 相关内网域名或 STUN 穿透域名被分配了 `198.18.x.x` Fake-IP，破坏了局域网直连或 P2P 握手。 | 将对应域名（如 `*.lan`、`+.stun.*.*`、内网后缀）加入 `dns.fake-ip-filter`，并确保 `PRIVATE` 规则位于规则表最顶部。 |
| **访问海外敏感站点触发“当前地区不可用”或频繁跳盾** | 1. WebRTC 或 IPv6 泄漏了真实国内公网 IP；<br>2. 策略组误用了 `round-robin` 负载均衡或低容差 `url-test` 导致 IP 频繁切换。 | 关闭 Clash IPv6 转发并在浏览器限制 WebRTC；将该站点绑定至独立的 `select` 策略组并锁定单一纯净落地节点。 |
| **导入新订阅报错 `unsupported proxy type`** | 客户端仍在调用已停更的原版 Clash 内核，无法解析 `vless`、`hysteria2` 或 `tuic` 字段。 | 彻底淘汰旧版客户端（含 CFW），切换至内置最新 [Mihomo 内核](/clients/clash-meta/) 的 [Clash Verge Rev](/clients/clash-verge/)。 |

### 4. 利用连接表（Connections）与日志实现 30 秒精准排障

面对“某个网站打不开”或“分流未按预期生效”的问题，最高效的排障手段绝不是反复重启客户端，而是直接打开客户端的**连接（Connections）监控面板**（或 Web 控制台如 Metacubexd 的连接页），在搜索框中输入目标域名关键字，重点审阅以下五个实时字段：

1. **Host / SniffHost（目标主机与嗅探主机）**：如果该列只显示一串裸 IP（如 `104.21.x.x:443`）且未显示还原后的域名，说明客户端既没有走 Fake-IP，也没有触发 Sniffer 嗅探，因此所有 `DOMAIN-SUFFIX` 规则都会被跳过；此时需检查应用是否自带 DoH 或内核是否开启了 `sniffer`。
2. **Type / Network（入站类型与传输协议）**：观察请求来自 `HTTP`、`SOCKS5` 还是 `TUN`，以及底层协议是 `TCP` 还是 `UDP`。如果某应用在列表里**完全找不到任何连接记录**，说明该应用绕过了系统代理（或被本地防火墙/其他 VPN 拦截），此时应开启 TUN 模式验证。
3. **Rule / RulePayload（命中规则与载荷）**：这是定位分流错误的“铁证”。例如访问某 AI 平台时若发现命中了 `GEOIP,CN` 或 `Proxy-Main` 而非预期的 `AI-Services`，说明对应规则排序靠后被上方更宽泛的规则截胡，或者规则集尚未覆盖其新增的 API 子域名。
4. **Chains（代理链路）**：自右向左展示请求实际经过的策略组与最终落地节点（如 `HK-Node-01 <- Auto-HK <- Proxy-Main`）。若发现链路末尾显示 `DIRECT` 却访问海外被阻断，或显示了高延迟的错误节点，即可一眼确认根因。
5. **Upload / Download（实时上传与下载字节数）**：如果某条连接的 `Upload` 有几百字节（已发出 ClientHello 握手包），但 `Download` 始终停留在 `0 B` 直至超时断开，通常意味着目标节点端口不通、协议特征被运营商干扰、系统时间偏差或远端防火墙静默丢包，此时应立即更换传输协议或排查节点健康状态。

### 5. 生态演进结语

回顾 Clash 生态从 2018 年至今的演进轨迹，真正经久不衰的并非某一个具体仓库的代码，而是其“配置即代码（Configuration as Code）”的分流哲学。在原版内核成为历史之后，以 MetaCubeX/Mihomo 为核心底座、以 Clash Verge Rev 与 Stash 等现代客户端为交互前沿的社区体系，不仅完整继承了 YAML 规则生态的资产，还通过 `.mrs` 二进制规则集、全协议栈支持与内存安全优化，将这套体系推向了更高的工程成熟度。对于使用者而言，理解数据管线、守住供应链安全底线、善用覆写与规则模块化，远比盲目追逐某款“网红客户端”更具长期价值。
