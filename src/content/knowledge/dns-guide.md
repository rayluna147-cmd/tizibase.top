---
title: "代理网络中的 DNS 污染、Fake-IP 与防泄露完整指南"
description: "通俗拆解 DNS 污染原理、DoH/DoT 加密解析、Clash/sing-box 中 Fake-IP 与 Redir-Host 模式的差异，以及如何排查 DNS 导致的国内网站变慢。"
category: "网络协议"
section: "knowledge"
keywords:
  - "DNS问题"
  - "DNS污染"
  - "Fake-IP是什么"
  - "DNS泄露"
directAnswer: "开启代理后若出现海外域名解析缓慢、流媒体地区识别错误或国内网站打不开，大概率与 DNS 配置有关。现代客户端（Clash Verge Rev / Mihomo / sing-box）默认启用的 Fake-IP 模式通过立即返回 198.18.0.0/15 虚拟地址并由代理远程解析，显著降低了首包延迟并减少了本地 DNS 污染。"
publishedAt: "2026-12-05"
updatedAt: "2026-12-05"
readingTime: "约 22 分钟"
featured: false
schemaType: "TechArticle"
faqs:
  - q: "看到日志里出现 198.18.0.x 这样的 IP 是不是中毒了？"
    a: "不是。198.18.0.0/15 是 RFC 2544 保留的基准测试网段，Clash/Mihomo 与 sing-box 在开启 Fake-IP 模式时会将其作为内部映射池使用，属于完全正常的机制。"
  - q: "为什么开启代理后浏览器访问淘宝、B 站反而变慢了？"
    a: "常见原因是 DNS 分流配置不当，导致国内域名被发送至海外 DNS（如 8.8.8.8）解析，失去了国内运营商的本地化 CDN 调度（ECS），将用户导向了海外或跨省边缘节点。"
  - q: "浏览器里开启 DoH（安全 DNS）和代理客户端冲突吗？"
    a: "会冲突。浏览器内置 DoH 会将 DNS 查询封装为 HTTPS 流量直接发出，绕过代理核心的 DNS 监听模块，导致基于域名的分流规则失效，甚至诱发 DNS 泄露。使用 Mihomo 或 sing-box 时建议关闭浏览器独立 DoH，交由代理核心统一托管。"
  - q: "开启 Fake-IP 后公司内网域名、NAS 或局域网设备打不开怎么办？"
    a: "将内网域名后缀（如 +.lan、+.local、+.corp.internal 等）加入 fake-ip-filter 白名单，并结合 nameserver-policy 将其指向局域网内网 DNS 服务器即可恢复真实 IP 解析。"
relatedLinks:
  - label: "TUN 模式与系统代理深度对比"
    href: "/knowledge/tun-vs-system-proxy/"
  - label: "客户端连接失败排查手册"
    href: "/troubleshooting/connection-failure/"
  - label: "ChatGPT / Claude / Cursor 访问指南"
    href: "/knowledge/ai-access-guide/"
---

在代理网络的完整链路中，用户往往把全部注意力放在“节点带宽有多大”“线路是 [BGP](/routes/bgp/) 还是专线”“协议是 VLESS Reality 还是 Hysteria2”上，却忽略了一个在每次网络请求建立之前就已决定成败的基础设施——**DNS（Domain Name System，域名解析系统）**。

在实际工程排障中，超过半数看似“节点断流”“网页首屏转圈三秒”“流媒体提示地区不可用”或“国内 App 图片加载失败”的疑难杂症，根源并不在代理节点本身的转发性能，而在于本地客户端的 DNS 解析架构存在逻辑缺陷：要么是明文查询遭遇抢答污染，要么是国内域名被错误送往海外 DNS 导致 CDN 调度彻底错位，要么是浏览器安全 DNS 与代理核心互相架空。

本文面向希望彻底吃透代理网络底层机制的读者与开发者，系统拆解 DNS 污染与劫持原理、加密解析协议选型、**Fake-IP 与 Redir-Host 的内存与报文级差异**、**Mihomo（原 Clash.Meta）与 sing-box 的生产级配置写法**、三大运营商 CDN 调度优化、操作系统级 DNS 冲突以及完整的排障决策树。

---

## 一、为什么代理环境特别容易遇到 DNS 问题

在普通直连网络中，DNS 的职责极其单一：应用程序调用操作系统的 `getaddrinfo()`，操作系统把域名发给路由器或运营商分配的默认 DNS 服务器，拿到 IP 地址后直接建立 TCP/UDP 连接。但在引入代理分流之后，网络拓扑变成了**“本地直连出口 + 远端海外代理出口”并存的双轨架构**，DNS 瞬间承担了三项相互制约的任务：

1. **防污染与防泄露**：海外被干扰的域名绝不能明文发往本地运营商 DNS，否则不仅拿不到正确 IP，还可能暴露访问意图。
2. **保本地 CDN 精准调度**：国内主流网站（电商、短视频、云盘、网银）高度依赖基于客户端出口 IP 的智能 DNS 调度（GeoDNS / EDNS Client Subnet），必须由国内就近 DNS 解析，才能命中同省同运营商的边缘缓存节点。
3. **配合规则引擎做分流决策**：当分流规则中存在 `GEOIP,CN,DIRECT` 或 `IP-CIDR` 规则时，代理核心往往需要知道目标域名对应的真实 IP 归属地，才能决定放行直连还是送入代理隧道。

这三项任务天然存在“不可能三角”般的张力。以下拓扑图展示了配置不当时的典型灾难路径与现代代理核心的闭环路径对比：

```text
【错误拓扑：明文本地解析 + 海外 DNS 混用】
应用发起请求 (example.com / taobao.com)
   │
   ├──▶ 发往本地运营商 UDP 53 ──▶ 海外域名遭中间设备抢答错误 IP ──▶ 连接超时 / RST
   │
   └──▶ 全部发往海外 8.8.8.8  ──▶ 国内域名缺失国内 ECS 定位 ──▶ 返回海外/跨网 CDN ──▶ 国内卡顿

【现代闭环拓扑：代理核心统一托管 DNS + 规则分流】
应用发起请求
   │
   ▼
代理核心内置 DNS 模块 (Mihomo / sing-box)
   ├──▶ 命中内网/国内规则 (geosite:cn / fake-ip-filter)
   │       └──▶ 国内加密 DNS (DoH/DoT) ──▶ 返回同省运营商最优 CDN IP ──▶ DIRECT 直连
   │
   └──▶ 命中海外/代理规则
           ├──▶ [Fake-IP 模式] 秒回 198.18.x.y 虚拟 IP ──▶ 隧道仅传原始域名 ──▶ 远端落地机就地解析
           └──▶ [Redir-Host 模式] 经代理隧道查海外 DoH ──▶ 返回远端就近 IP ──▶ 经代理节点连接
```

理解了这张双轨图，就能明白为什么单纯在网卡设置里填一个 `8.8.8.8` 或 `114.114.114.114` 永远无法在代理环境下获得理想体验：在双轨网络里，**DNS 本身也必须分流**，而且 DNS 的分流策略必须与流量出站规则严格对齐。

---

## 二、DNS 污染、劫持与加密传输协议底层机制

### 2.1 明文 UDP 53 为何如此脆弱

传统 DNS 协议（RFC 1035）诞生于互联网早期的信任环境，默认采用 **UDP 53 端口明文传输**，既没有身份认证，也没有载荷加密。当本地主机向境外 DNS（例如 `8.8.8.8:53`）发送一条明文 DNS 查询报文时，报文经过国际出口链路上的深度包检测（DPI）设备，会触发典型的**旁路抢答（Race Condition Spoofing）**：

- **伪造响应抢先抵达**：中间检测设备识别出查询报文中的敏感域名后，无需拦截原始请求，只需直接伪造一个源 IP 为 `8.8.8.8`、源端口为 `53`、Transaction ID 完全一致的 UDP 响应包，塞入一个无效或黑洞 IP，以更短的物理往返时间（RTT）发回给用户主机。
- **真响应被操作系统丢弃**：几十毫秒后，远端真正的 `8.8.8.8` 返回的正确响应才到达本地，但由于该 Transaction ID 对应的会话已被伪造包关闭，操作系统内核会直接丢弃后续到达的合法报文。
- **典型特征识别**：通过 `dig @8.8.8.8 <domain>` 排查时，若看到响应时间异常短（例如境外 IP 仅 10–30 ms 就返回）、返回结果明显属于非目标公司的无关网段，或重复查询多次返回完全随机的海外私有/无关地址，基本可判定遭遇了 UDP 53 抢答污染。

除跨境层面的污染外，国内部分宽带接入环境还存在**本地运营商劫持与透明重定向**：

- **53 端口透明代理**：即使你在系统网卡手动填写了 `223.5.5.5` 或 `1.1.1.1`，部分省级宽带网关仍会在路由层把所有目的端口为 UDP 53 的数据包强制重定向至运营商自建的本地 DNS 缓存集群。
- **缓存投毒与跨网调度**：部分地方缓存节点为了降低跨网结算成本，会对热门视频、下载域名返回非最优的缓存镜像，甚至在域名解析失败（NXDOMAIN）时劫持至广告或提示页面。
- **IPv6 AAAA 记录拖慢回退**：在双栈网络下，如果本地 DNS 返回了被污染或路由不可达的 IPv6 地址，浏览器和系统遵循 RFC 8305（Happy Eyeballs）或旧版串行逻辑时，往往会产生数百毫秒的连接尝试与回退抖动。

### 2.2 现代加密 DNS 协议全景对比（DoT / DoH / DoQ / DoH3）

为了解决 UDP 53 明文可窃听、可伪造的问题，IETF 与工业界陆续标准化了多种加密 DNS 传输协议。在 Mihomo 与 sing-box 配置中，合理选择加密协议直接影响解析速度与抗干扰能力：

| 协议名称 | 底层传输与端口 | 加密与认证机制 | 抗阻断与伪装能力 | 首包延迟特征 | 代理配置中的典型定位 |
| --- | --- | --- | --- | --- | --- |
| **DoU（传统 DNS）** | UDP / 53 | 无加密、无认证 | 极差（易被抢答与透明劫持） | 最低（1 RTT，无握手） | 仅适合作为**Bootstrap 引导 DNS**或局域网内网 DNS |
| **DoT（DNS over TLS）** | TCP / 853 | TLS 1.2 / 1.3 | 中等（853 端口特征明显，易被端口级封锁） | 较高（TCP + TLS 握手，长连接复用后降低） | 国内解析可选（如 `tls://dns.alidns.com:853`），海外直连易受阻 |
| **DoH（DNS over HTTPS）** | TCP / 443（HTTP/2） | TLS + HTTPS | **极强**（与普通 HTTPS 网页流量共用 443 端口） | 中等（支持 HTTP/2 多路复用，复用后极快） | **国内与海外远程解析的主力推荐协议** |
| **DoQ（DNS over QUIC）** | UDP / 853 | QUIC / TLS 1.3 | 中偏弱（UDP 853 在部分运营商存在 QoS 限速） | 极低（支持 0-RTT / 1-RTT，无队头阻塞） | 网络对 UDP 友好时可作为国内低延迟解析补充 |
| **DoH3（DNS over HTTP/3）** | UDP / 443 | QUIC + HTTP/3 | 强（伪装为常规 HTTP/3 流量，但仍受 UDP QoS 影响） | 极低（弱网丢包环境下优于 DoH/H2） | 高丢包移动网络下的进阶备选 |

> **关键工程结论**：加密 DNS 只能防止**传输途中被窃听或抢答篡改**，并不能让已经被封锁的海外 DNS IP 凭空恢复直连。例如，直接向 `https://dns.google/dns-query` 发起直连请求在国内大部分地区依然会被阻断或重置。因此，**海外加密 DNS 必须通过代理节点转发（即指定 `detour` 或配置规则让其走代理出站）**，而国内加密 DNS（如阿里 DoH、腾讯 DNSPod DoH）则必须明确走 `DIRECT` 直连。

### 2.3 EDNS Client Subnet（ECS）的隐私与性能双刃剑

在讨论 DNS 选型时，有一个极少被入门教程提及、却直接左右 CDN 速度与隐私边界的协议扩展——**EDNS Client Subnet（RFC 7871，简称 ECS）**。

传统 DNS 递归查询中，权威 DNS 服务器只能看到“向它发起查询的公共 DNS 服务器 IP”，看不到真实用户的 IP。例如，如果成都电信用户使用位于上海的公共 DNS 去解析某视频网站，权威 DNS 可能把用户误判为上海用户。为了解决这一偏差，ECS 允许递归 DNS 在向上游权威服务器转发请求时，附带用户 IP 地址的前缀网段（通常是 IPv4 的 `/24` 或 IPv6 的 `/56`），从而让权威 DNS 返回距离用户物理位置最近的 CDN 边缘节点。

然而，不同公共 DNS 服务商对 ECS 的态度截然不同，直接影响它们在代理配置中的适用场景：

- **Cloudflare DNS（`1.1.1.1`）**：出于严格的隐私保护立场，**默认完全禁用 ECS**，绝不向权威 DNS 传递用户的客户端子网信息。这意味着在海外节点上用 `1.1.1.1` 解析全球化大型站点（如 Cloudflare 自身、大型 Anycast 服务）完全没问题，但若在没有本地化分流的前提下用它解析高度依赖地域调度的区域 CDN，就容易出现跨区调度偏差。
- **Google Public DNS（`8.8.8.8`）**：**支持并默认传递 ECS**（自动截断为 `/24` 子网）。当你通过日本东京代理节点经由 `8.8.8.8` 解析海外流媒体或云服务时，Google 会将日本落地节点的 `/24` 网段传递给权威 DNS，有助于拿到更精准的东京本地 CDN；但如果你错误地把国内查询直接发往 `8.8.8.8`（且未走国内 DNS），依然可能因为跨境链路或权威 DNS 策略差异导致解析到海外节点。
- **阿里公共 DNS（`223.5.5.5`）与腾讯 DNSPod（`119.29.29.29`）**：深度适配国内电信、联通、移动的省网与城域网拓扑，完整支持面向国内权威 DNS 的 ECS 传递与本地缓存优化，是 `direct-nameserver` 与 `geosite:cn` 分流策略下无可替代的首选。

在 sing-box 的高级配置中，你甚至可以通过 `client_subnet` 字段手动为特定上游 DNS 注入一个指定地区的网段（例如在本地宽带为冷门小运营商时，手动指定本省电信或联通的公共网段前缀），从而主动引导国内 CDN 分配更优的边缘入口。这种能力在优化复杂宽带环境时尤为实用。

---

## 三、Fake-IP 与 Redir-Host 底层架构深度拆解

在 Clash / Mihomo 与 sing-box 生态中，DNS 工作模式主要分为 **Redir-Host（真实 IP 模式）** 与 **Fake-IP（虚拟 IP 模式）**。很多用户只知道“听说 Fake-IP 更快”，却不清楚为什么偶尔会出现“ping 任何网站都是 `198.18.0.x`”“重启客户端后网页打不开”或“某些内网软件异常”的现象。只有把两者的内存状态机与报文流转彻底拆开，才能真正驾驭它们。

### 3.1 Redir-Host（Real-IP）完整工作时序

在 Redir-Host 模式下，客户端拿到应用发出的域名查询后，**必须先向上游真实 DNS 服务器完成查询，拿到真实的公网 IP，再返回给应用程序**：

```text
[应用程序]               [本地代理核心 (Redir-Host)]          [上游 DNS]          [远端代理节点]
    │                               │                              │                      │
    ├─ 1. DNS 查询: openai.com ────▶│                              │                      │
    │                               ├─ 2. 转发查询 (国内/加密DNS) ─▶│                      │
    │                               │◀─ 3. 返回真实 IP (耗时 20~150ms)                      │
    │                               │   (记录 真实IP <-> openai.com)                        │
    │◀─ 4. 返回真实 IP ─────────────┤                              │                      │
    │                               │                              │                      │
    ├─ 5. TCP SYN 目标真实 IP ─────▶│                              │                      │
    │                               ├─ 6. 反查映射还原域名，匹配规则                          │
    │                               ├─ 7. 建立代理隧道并发送域名/IP ───────────────────────▶│
    │                               │                              │                      ├─ 8. 连接目标
```

从时序图可以清晰看出 Redir-Host 的两大先天短板：

1. **首包延迟叠加（DNS RTT 阻塞）**：在应用发出真正的 TCP SYN 之前，必须苦等上游 DNS 返回结果。若此时海外域名走代理通道查询远程 DoH，本地建立连接前就先消耗了至少一个跨境 RTT。
2. **极易触发并发竞速或 DNS 泄露**：早期 Clash 配置为了在 Redir-Host 模式下既能解析国内又能解析海外，不得不引入 `nameserver` 与 `fallback` 并发查询机制——同一条海外域名查询同时发给国内 DNS 和海外 DNS，然后再用 `fallback-filter` 检查国内 DNS 返回的 IP 是否属于 `geoip:CN` 来决定采信哪一方。这意味着**你的海外敏感域名依然被明文或加密发往了国内 DNS 服务器**，本质上构成了 DNS 泄露。

### 3.2 Fake-IP 完整工作时序与 `198.18.0.0/15` 映射池

Fake-IP 的设计思想极其优雅，它把“域名解析”从本地前移到了**远端代理落地机**：

```text
[应用程序]               [本地代理核心 (Fake-IP)]                 [远端代理节点]          [目标网站]
    │                               │                                    │                     │
    ├─ 1. DNS 查询: openai.com ────▶│                                    │                     │
    │                               ├─ (不发起任何外部 DNS 请求！)         │                     │
    │                               ├─ 从 198.18.0.0/15 分配 198.18.0.42  │                     │
    │                               ├─ 写入内存表: 198.18.0.42 <-> openai.com                  │
    │◀─ 2. 秒回 198.18.0.42 (<1ms) ─┤                                    │                     │
    │                               │                                    │                     │
    ├─ 3. TCP SYN -> 198.18.0.42 ──▶│ (经 TUN 虚拟网卡或系统代理拦截)       │                     │
    │                               ├─ 4. 查表还原域名: openai.com         │                     │
    │                               ├─ 5. 命中 DOMAIN 规则 -> 走代理组      │                     │
    │                               ├─ 6. 隧道内直接携带原始域名 openai.com ─▶│                     │
    │                               │                                    ├─ 7. 落地机就地解析 DNS
    │                               │                                    ├─ 8. 建立真实连接 ────▶│
```

注意这个过程中发生的质变：
- **为什么选 `198.18.0.0/15`？** 该网段由 IETF RFC 2544 保留用于网络互联设备的基准测试，公网互联网上永远不会出现这个网段的合法路由，且与常见的 `10.0.0.0/8`、`172.16.0.0/12`、`192.168.0.0/16` 企业/家庭内网网段完全无冲突，包含约 131,070 个可用虚拟地址，足以支撑绝大多数桌面与路由器环境的并发映射。
- **远端就地解析（Remote DNS Resolution）的巨大红利**：当你的代理落地节点位于日本东京或新加坡时，由落地机直接向当地 DNS 解析 `chatgpt.com`、`netflix.com` 或 `github.com`，拿到的一定是**距离落地机物理最近、且归属地与落地机完全一致的 CDN 边缘节点**，彻底消除了“本地解析拿美国 IP、日本落地机跨洋去连美国服务器”的绕路悲剧。

### 3.3 Fake-IP vs Redir-Host 八维工程对比

| 评估维度 | Fake-IP 模式（现代默认推荐） | Redir-Host 模式（Real-IP） |
| --- | --- | --- |
| **本地首包 DNS 延迟** | 几乎为零（< 1 ms，内存直接分配） | 依赖上游 DNS RTT（通常 15–150 ms） |
| **海外域名防污染/防泄露** | **极强**（海外域名根本不离开本地 DNS 阶段，直接交远端解析） | 较依赖精细的 `nameserver-policy` / 规则分流，配置不当易泄露 |
| **CDN 就近调度精准度** | **最优**（国内走 `fake-ip-filter` 或本地解析，海外由落地机就地解析） | 代理流量若在本地解析，容易拿到非落地机所在地区的次优 CDN |
| **GeoIP / IP-CIDR 规则触发** | 遇到未加 `no-resolve` 的 IP 规则时，核心仍需临时向本地 DNS 解析真实 IP | 天然已有真实 IP，可直接匹配 GeoIP / IP-CIDR |
| **与 `ping` / `nslookup` 兼容性** | 较差（返回 `198.18.x.y`，且 ICMP ping 往往由内核本地伪造响应，不代表真实延迟） | **完全原生直观**（直接显示真实公网 IP 与真实 ICMP 延迟） |
| **内网 / 游戏 / 抓包工具兼容** | 需将内网域名、STUN、游戏联机域名加入 `fake-ip-filter` 白名单 | 天然兼容，无需维护白名单 |
| **重启/休眠后的缓存残留风险** | 存在（若不开启持久化 `store-fake-ip`，重启后旧映射失效，浏览器需刷新 DNS 缓存） | 极低（真实 IP 在 TTL 内通常依然有效） |
| **配合 TUN 模式的综合体验** | **黄金搭档**（Clash Verge Rev / sing-box 默认最佳实践） | 适合对网络诊断直观性有强需求、或内网环境极复杂的开发者 |

### 3.4 一个常被忽略的细节：Fake-IP 下 `no-resolve` 的防泄露意义

很多用户以为只要开了 `enhanced-mode: fake-ip`，就绝对不会发生本地 DNS 泄露。这是一个危险的误区。

假设你的分流规则顺序如下：
```yaml
rules:
  - DOMAIN-SUFFIX,openai.com,AI
  - IP-CIDR,192.168.0.0/16,DIRECT      # 未加 no-resolve！
  - GEOIP,CN,DIRECT
  - MATCH,PROXY
```
当你访问一个未出现在前面 `DOMAIN` 规则里的冷门海外域名 `rare-overseas-site.org` 时：
1. 代理核心先通过 Fake-IP 拿到域名 `rare-overseas-site.org`。
2. 规则引擎自上而下匹配：未命中 `openai.com`。
3. 走到 `IP-CIDR,192.168.0.0/16,DIRECT` 时，由于规则**没有标注 `no-resolve`**，且当前连接只知道域名、不知道真实 IP，核心为了判断该域名解析后的 IP 是否落在 `192.168.0.0/16` 内，**不得不临时触发一次本地 DNS 解析**！
4. 如果你的默认 `nameserver` 写的是国内 DNS，这条海外域名就在这一瞬间被送去了国内 DNS，造成了隐蔽泄露与额外延迟。

**工程铁律**：在 Mihomo / Clash 规则集中，所有位于 `MATCH` 之前的纯 `IP-CIDR` / `IP-CIDR6` 规则，只要不是专门用于依据公网 IP 归属地做分流的，**一律加上 `,no-resolve` 参数**（例如 `IP-CIDR,192.168.0.0/16,DIRECT,no-resolve`）。这样当流量携带域名时，规则引擎会直接跳过该 IP 规则，避免无意义的本地反查。

---

## 四、Mihomo（原 Clash.Meta）生产级 DNS 配置深度剖析

需要注意的是，原版 Clash 仓库已归档停止维护，目前桌面端 [Clash Verge Rev](/clients/clash-verge/)、移动端 Clash Meta for Android 以及软路由 OpenClash / Nikki 广泛采用的是 **Mihomo（原 Clash.Meta）内核**。Mihomo 在 DNS 模块上引入了 `proxy-server-nameserver`、`direct-nameserver`、`respect-rules`、`nameserver-policy` 等极具工程价值的特性，彻底淘汰了早期粗糙的“全量并发 + fallback 过滤”写法。

以下是一份经过生产验证、兼顾**国内极速 CDN、海外零泄露、内网兼容与防死循环**的 Mihomo DNS 完整配置参考：

```yaml
profile:
  store-selected: true
  store-fake-ip: true   # 关键：将 Fake-IP 映射持久化到 cache.db，防止重启/休眠后旧连接失效

sniffer:
  enable: true
  parse-pure-ip: true   # 对直接连 IP 的流量也尝试通过 TLS SNI / HTTP Host 嗅探还原域名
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

dns:
  enable: true
  listen: 0.0.0.0:1053
  ipv6: false           # 若本地宽带无稳定 IPv6 或机场落地不支持 IPv6，建议关闭以减少 AAAA 回退延迟
  enhanced-mode: fake-ip
  fake-ip-range: 198.18.0.1/16
  use-hosts: true
  use-system-hosts: true
  respect-rules: true   # 让 DNS 上游连接本身也遵守 rules 路由表（配合 proxy-server-nameserver 使用）

  # 1. 引导 DNS（Bootstrap）：必须填纯 IP，专门用于解析下方 DoH/DoT 服务器的域名本身
  default-nameserver:
    - 223.5.5.5
    - 119.29.29.29

  # 2. 代理节点域名专用解析器：确保机场节点域名（如 hk1.example.net）永远走国内直连解析，防止死循环
  proxy-server-nameserver:
    - https://223.5.5.5/dns-query
    - https://120.53.53.53/dns-query

  # 3. 直连出站域名解析器：当规则判定某域名走 DIRECT 时，使用国内加密 DNS 获取就近 CDN
  direct-nameserver:
    - https://223.5.5.5/dns-query
    - https://120.53.53.53/dns-query

  # 4. 默认上游 DNS（用于未命中 nameserver-policy 的海外/代理查询，受 respect-rules 约束走代理）
  nameserver:
    - https://1.1.1.1/dns-query
    - https://dns.google/dns-query

  # 5. 精确域名分流策略：按 geosite 或后缀直接指定上游，彻底避免国内外 DNS 互相污染
  nameserver-policy:
    "geosite:private":
      - system
    "geosite:cn,steam@cn,category-games@cn":
      - https://223.5.5.5/dns-query
      - https://120.53.53.53/dns-query
    # 若有公司内网域名，可在此显式指向内网 DNS：
    # "+.corp.internal":
    #   - 10.0.0.53

  # 6. Fake-IP 白名单：以下域名不返回 198.18.x.y，而是返回真实 IP
  fake-ip-filter:
    # 局域网与 mDNS 设备发现
    - "*.lan"
    - "*.local"
    - "*.home.arpa"
    - "localhost.ptlogin2.qq.com"
    # 系统网络连通性检测（防止 Windows/macOS 误报“无 Internet 访问”）
    - "dns.msftncsi.com"
    - "www.msftncsi.com"
    - "www.msftconnecttest.com"
    - "captive.apple.com"
    - "connectivitycheck.gstatic.com"
    # NTP 时间同步（部分时钟客户端拒绝 198.18 段响应）
    - "time.*.com"
    - "time.*.gov"
    - "time.*.edu.cn"
    - "ntp.*.com"
    - "+.pool.ntp.org"
    # STUN / WebRTC / 语音与游戏联机
    - "+.stun.*.*"
    - "+.stun.*.*.*"
    - "+.xboxlive.com"
    - "xbox.*.microsoft.com"
    - "+.battlenet.com.cn"
    - "+.nintendo.net"
    # 国内微信/QQ/音乐软件校验
    - "+.weixin.qq.com"
    - "music.163.com"
    - "*.music.163.com"
    - "y.qq.com"
```

### 4.1 关键字段的防踩坑工程解析

1. **为什么 `default-nameserver` 只能填 IP，不能填 `https://dns.alidns.com/dns-query`？**
   这是一个典型的“鸡生蛋”引导问题：如果 `nameserver` 里写的是域名形式的 DoH（如 `dns.alidns.com` 或 `dns.google`），Mihomo 启动时连 `dns.alidns.com` 的 IP 都不知道，就无法向它发起 HTTPS 连接。`default-nameserver` 专门用来把上游 DNS 的域名翻译成 IP，因此必须是纯 IP（如 `223.5.5.5`、`119.29.29.29`）。如果上游直接写成 IP 形式的 DoH（如 `https://223.5.5.5/dns-query`、`https://1.1.1.1/dns-query`，证书 SAN 包含该 IP），则连引导查询的耗时都能省去。
2. **为什么开启 `respect-rules: true` 时必须配置 `proxy-server-nameserver`？**
   开启 `respect-rules` 后，Mihomo 自身的 DNS 请求也会经过 `rules` 路由表——这样发往 `https://dns.google/dns-query` 的请求才能自动走代理出站，避免直连被阻断。但假如机场订阅里的节点服务器地址是域名（例如 `jp01.node-example.org`），在代理隧道尚未建立前，如果解析节点域名也去走代理规则，就会陷入**“要连代理必须先解析节点域名，而解析节点域名又要走代理”的死锁**。显式声明 `proxy-server-nameserver` 强制节点域名始终由国内加密 DNS 直连解析，一劳永逸打破死锁。
3. **`store-fake-ip: true` 的重要性**：
   很多用户抱怨“电脑合盖休眠再打开，或者重启 Clash Verge Rev 后，浏览器里原本开着的网页全部报 `ERR_CONNECTION_TIMED_OUT`”。根因在于：浏览器和操作系统自身缓存了之前分配的 `198.18.0.58`，但代理核心重启后内存里的 Fake-IP 映射表被清空重建了，新表里根本没有 `198.18.0.58` 这条记录（或者已被分配给了别的域名）。开启 `store-fake-ip: true` 后，映射关系会持久化写入本地缓存文件，重启后依然无缝衔接。

### 4.2 协议嗅探（Sniffer）如何与 DNS 协同兜底及其边界

在前面的 Mihomo 与 sing-box 配置中，我们都启用了 `sniffer`（协议嗅探）。它的核心职责是**弥补 DNS 劫持无法覆盖的盲区**。在真实网络中，有大量应用程序并不会老老实实走系统 DNS：
- 部分移动端 App（如社交媒体、短视频、即时通讯工具）内置了 HTTPDNS，直接通过 HTTPS 向自家调度服务器拿到真实 IP 后发起直连 TCP/UDP；
- 部分终端工具、容器或老旧游戏客户端硬编码了公网 IP，根本不发起 DNS 查询；
- 浏览器在未关闭安全 DNS 时，也会直接向目标真实 IP 建立连接。

当这些“绕过 DNS、直连 IP”的数据包到达代理核心的 TUN 虚拟网卡时，由于核心没有在 DNS 阶段见过对应的域名，所有 `DOMAIN-SUFFIX` / `GEOSITE` 规则原本都会失效。开启 `sniffer` 后，代理核心会在连接建立的最初几个报文里读取明文特征：
- 对 **HTTP（80/8080 等端口）**：提取请求头中的 `Host:` 字段；
- 对 **TLS（443/8443 等端口）**：提取 ClientHello 握手包中的 **SNI（Server Name Indication）** 字段；
- 对 **QUIC（UDP 443）**：解密初始包（Initial Packet，使用标准固定盐值）提取其中的 TLS ClientHello SNI。

提取到真实域名后，代理核心会将其重新送入规则引擎匹配，从而把原本漏网的流量拉回正确的分流轨道。但协议嗅探并非万能，使用时必须注意三个工程边界：
1. **必须配合 `skip-domain` 避开特殊私有协议**：像苹果推送服务（`+.push.apple.com`）或部分物联网设备（如 `Mijia Cloud`）虽然复用 443 端口并携带看似标准的 TLS 握手，但底层存在严格的连接绑定或非标扩展，强行覆写目标地址（`override-destination: true`）可能导致 iOS/macOS 推送延迟或智能家居离线，因此需要显式跳过。
2. **对非 TLS 加密协议无能为力**：SSH、自定义二进制游戏协议、裸 TCP 长连接没有 HTTP Host 也没有 TLS SNI，嗅探器无法还原域名，这类流量仍需依靠 DNS 阶段的精准分流或 `IP-CIDR` / `PROCESS-NAME` 规则兜底。
3. **面对 ECH（Encrypted Client Hello）的局限**：随着新一代 TLS 扩展 ECH 的逐步普及，ClientHello 中的真实目标 SNI 会被公钥加密，外层只暴露一个公共载体域名（如 `cloudflare-ech.com`）。此时嗅探器只能看到外层域名而无法识别真实目标，这也进一步印证了**从源头管好 DNS 阶段（关闭浏览器独立 DoH、由代理核心统一接管 DNS）**远比事后依赖嗅探更可靠。

---

## 五、sing-box 现代 DNS 引擎架构与 JSON 配置实战

作为新一代通用代理核心平台，**sing-box**（需要明确区分：sing-box 是代理核心/平台，而非某种传输协议）在 DNS 架构上比传统 Clash 更加模块化与显式化。sing-box 没有隐晦的 `fallback-filter` 魔法，而是直接把 DNS 模块设计成了一套完整的**“服务器池（`servers`）+ DNS 路由表（`rules`）+ 兜底策略（`final`）”**模型。

以下展示一份贴合 sing-box 1.11+ 现代规范的 DNS 与 Fake-IP 配置范式（省略了庞大的 `outbounds` 节点明细，聚焦核心联动逻辑）：

```json
{
  "experimental": {
    "cache_file": {
      "enabled": true,
      "store_fakeip": true
    }
  },
  "dns": {
    "servers": [
      {
        "tag": "dns_remote",
        "address": "https://1.1.1.1/dns-query",
        "detour": "proxy"
      },
      {
        "tag": "dns_direct",
        "address": "https://223.5.5.5/dns-query",
        "detour": "direct"
      },
      {
        "tag": "dns_local",
        "address": "local",
        "detour": "direct"
      },
      {
        "tag": "dns_fakeip",
        "address": "fakeip"
      }
    ],
    "rules": [
      {
        "outbound": "any",
        "server": "dns_direct"
      },
      {
        "clash_mode": "direct",
        "server": "dns_direct"
      },
      {
        "clash_mode": "global",
        "server": "dns_fakeip"
      },
      {
        "rule_set": "geosite-private",
        "server": "dns_local"
      },
      {
        "rule_set": "geosite-cn",
        "server": "dns_direct"
      },
      {
        "query_type": ["A", "AAAA"],
        "server": "dns_fakeip",
        "rewrite_ttl": 1
      }
    ],
    "fakeip": {
      "enabled": true,
      "inet4_range": "198.18.0.0/15",
      "inet6_range": "fc00::/18"
    },
    "final": "dns_remote",
    "independent_cache": true,
    "strategy": "prefer_ipv4"
  },
  "route": {
    "rules": [
      {
        "action": "sniff"
      },
      {
        "protocol": "dns",
        "action": "hijack-dns"
      },
      {
        "ip_is_private": true,
        "outbound": "direct"
      },
      {
        "rule_set": ["geosite-cn", "geoip-cn"],
        "outbound": "direct"
      }
    ],
    "final": "proxy"
  }
}
```

### 5.1 sing-box DNS 设计的四大工程亮点

1. **按需精准下发 Fake-IP（只对海外域名发虚拟 IP）**：
   观察上面 `dns.rules` 的匹配顺序：凡是命中 `geosite-private`（局域网）与 `geosite-cn`（国内域名）的请求，都会在进入 `dns_fakeip` 规则之前就被提前拦截，直接交由 `dns_local` 或 `dns_direct` 返回**真实 IP**！只有未命中国内/内网规则的海外域名，才会落入 `query_type: ["A", "AAAA"]` 规则并分配 Fake-IP。这种设计既享受了海外域名零首包延迟与零泄露的好处，又让绝大多数国内网站、国内网银、国内游戏的连接直接使用真实 IP，兼容性极高。
2. **`outbound: "any"` 防节点解析死循环**：
   在 sing-box 中，`outbound: "any"` 等价于 Mihomo 的 `proxy-server-nameserver`，它专门匹配代理出站节点自身的域名解析请求，强制走 `dns_direct` 直连，彻底避免启动死锁。
3. **`rewrite_ttl: 1` 的防缓存残留妙用**：
   将 Fake-IP 响应的 TTL 改写为 1 秒，能大幅缩短操作系统与浏览器对 `198.18.x.y` 的本地缓存时间，即使切换配置或网络环境变更，也能迅速刷新，极少出现“切完节点网页卡死”的情况。
4. **`action: "sniff"` 与 `action: "hijack-dns"` 的解耦**：
   sing-box 将协议嗅探与 DNS 劫持作为显式的路由动作（Rule Actions）写在 `route.rules` 顶部。当 TUN 虚拟网卡收到发往任意目标 53 端口的 DNS 流量时，`hijack-dns` 会无缝将其接管进内部 DNS 引擎，即使某些顽固程序硬编码了 `8.8.8.8:53` 或 `114.114.114.114:53`，也无法绕过分流体系。

---

## 六、三大运营商与跨网 CDN 调度优化策略

很多用户在开启代理后发现“看 YouTube 4K 飞快，但刷淘宝、B 站、小红书甚至微信发图却慢如蜗牛”，这几乎都是**DNS 与国内三大运营商（电信、联通、移动）CDN 调度错位**造成的。

### 6.1 为什么海外 DNS 会毁掉国内访问体验

国内大型互联网服务商在全国 31 个省市的电信、联通、移动各自机房部署了数以千计的边缘 CDN 节点。当你查询 `upos-sz-mirrorcos.bilivideo.com` 或 `img.alicdn.com` 时，权威 DNS 服务器会根据**发起查询的递归 DNS 出口 IP（或携带的 EDNS Client Subnet 子网信息）**来判断你的归属省份与运营商：

- **正确调度**：广东电信用户 -> 经 `223.5.5.5`（携带本地子网）解析 -> 返回广东电信机房 CDN -> 延迟 8 ms，跑满千兆宽带。
- **错误调度**：广东电信用户 -> 域名被发往 `8.8.8.8` 或新加坡代理节点解析 -> 权威 DNS 认为你在美国或新加坡 -> 返回海外回源节点或北方联通节点 -> 跨网跨省拥塞，延迟飙升至 180 ms 以上，视频频繁缓冲。

### 6.2 电信、联通、移动宽带的 DNS 选型矩阵

| 运营商环境 | 常见 DNS 痛点 | 推荐国内加密 DNS 策略 | 进阶调优建议 |
| --- | --- | --- | --- |
| **中国电信** | 部分省市对 UDP 53 存在透明缓存；跨网访问移动/联通 CDN 丢包明显 | 阿里 DoH（`https://223.5.5.5/dns-query`）为主，腾讯 DNSPod DoH（`https://120.53.53.53/dns-query`）为辅 | 优先确保 `geosite:cn` 走国内 DoH；若宽带本身无公网 IPv6 优化，建议代理核心内将 `ipv6` 设为 `false` |
| **中国联通** | 北方联通与南方电信互联带宽在晚高峰偶发拥塞；部分地区对 DoQ (UDP 853) 有轻微限速 | 腾讯 DNSPod DoH 与阿里 DoH 双冗余，优先使用基于 TCP 443 的 DoH | 若发现特定国内站点被调度至非联通节点，可在软路由端配合本地运营商 DNS 作为 `direct` 备选 |
| **中国移动** | 宽带内网 NAT 层级深（CGNAT），对跨网（移动访问电信源站）极其敏感，极依赖本网缓存 | 阿里/腾讯 DoH 配合 `system`（本地移动 DNS）用于本省视频/网盘大流量域名 | 切忌关闭国内域名分流；移动宽带用户一旦将国内域名送入海外 DNS，跨网丢包体感会比电信/联通更剧烈 |

### 6.3 软路由（OpenWrt / MosDNS / AdGuard Home）与终端代理级联的陷阱

不少极客用户在家里部署了 OpenWrt 旁路由或主路由，同时电脑上又开着 Clash Verge Rev 或 sing-box，结果反而出现解析变慢甚至断网。核心冲突在于**双重 Fake-IP 嵌套**：

- **致命反模式**：软路由开启了 Fake-IP，电脑上的客户端也开启了 Fake-IP。电脑发出请求，软路由先回了一个 `198.18.0.x`，电脑端代理看到目标已经是 IP 了，规则引擎无法按域名分流，或者双方的虚拟 IP 映射表互相覆盖，导致彻底瘫痪。
- **正确级联原则**：**整个局域网链路中，只允许存在一层 Fake-IP**。如果软路由已经承担了全局透明代理与分流，终端设备应关闭本地代理客户端；如果终端设备需要独立控制代理策略（例如开发者电脑需要单独切 AI 节点），则应将终端设备的 IP 加入软路由的绕过名单（Bypass），或者在软路由仅做纯净 DNS 分流（MosDNS 返回真实 IP），由终端客户端独享 Fake-IP。

### 6.4 企业内网 Split-DNS、家庭 NAS 与 WSL2 / Docker 环境的 DNS 适配

对于工程师群体而言，最大的 DNS 痛点往往不在日常浏览网页，而在**办公内网、家庭实验室（Homelab）以及本地开发容器环境**：

1. **企业内网 Split-DNS（分裂视图域名）**：
   许多中大型企业拥有内部私有后缀（如 `*.corp.example.com`、`*.internal`），这些域名在公网 DNS 上根本查不到，只能由公司内网 DNS（如 `10.10.0.53`）解析出 `10.x.x.x` 或 `172.16.x.x` 的内网地址。在开启 Fake-IP 后，必须完成“三步闭环配置”：
   - 第一步：将该企业后缀加入 `fake-ip-filter`，确保返回真实内网 IP 而非 `198.18.x.y`；
   - 第二步：在 `nameserver-policy` 中将该后缀显式指向公司内网 DNS（如 `"+.corp.example.com": [10.10.0.53]`）；
   - 第三步：在 `rules` 顶部添加 `DOMAIN-SUFFIX,corp.example.com,DIRECT` 以及 `IP-CIDR,10.0.0.0/8,DIRECT,no-resolve`，确保解析完成后流量直接走物理网卡直连，绝不送往海外代理节点。
2. **家庭局域网 NAS 与自定义本地域名**：
   很多用户通过路由器 DHCP 静态分配或内网 DNS 给 NAS 绑定了 `nas.lan`、`proxmox.home.arpa` 等域名。除了在 `fake-ip-filter` 中放行 `*.lan`、`*.local`、`*.home.arpa` 外，还可以在 Mihomo 配置的 `hosts:` 区块直接写入静态映射（例如 `nas.lan: 192.168.1.100`），并确保 `dns.use-hosts: true`，既零延迟又彻底免疫局域网 DNS 波动。
3. **Windows WSL2 与 Docker Desktop 的 DNS 断联陷阱**：
   在 Windows 宿主机开启代理 TUN 模式后，WSL2 子系统内部经常出现 `Temporary failure in name resolution`（完全无法解析域名）。原因在于 WSL2 默认通过虚拟交换机向宿主机动态生成的 NAT 网关 IP（`/etc/resolv.conf` 中的 `nameserver 172.x.x.1`）转发 DNS，而宿主机的 TUN 路由或防火墙策略可能拦截了来自 WSL 虚拟网段的 53 端口入站包。
   *成熟解法*：在 Windows 11 22H2 及以上版本中，在用户目录 `C:\Users\<用户名>\.wslconfig` 内启用镜像网络模式（`networkingMode=mirrored`）与 `dnsTunneling=true`，让 WSL2 与宿主机共享同一网络栈与 DNS 隧道，即可直接无痛继承宿主机的 Mihomo / sing-box 分流与 Fake-IP 能力。

---

## 七、浏览器 DoH 与操作系统级 DNS 冲突排查

即使你的 Mihomo 或 sing-box 配置堪称教科书级别，依然有可能被**浏览器和操作系统的“自作聪明”**彻底架空。

### 7.1 浏览器内置安全 DNS（DoH）为何会破坏分流

Chrome、Edge、Firefox 等现代浏览器默认或引导用户开启“使用安全 DNS（Secure DNS）”，并指定 Cloudflare (`1.1.1.1`) 或 Google (`8.8.8.8`) 作为提供商。一旦开启：

1. 浏览器不再调用操作系统的 DNS 接口，也不再向代理核心的 `53` / `1053` 端口发送 DNS 查询。
2. 浏览器直接把 DNS 查询打包成 HTTPS 请求发往 `https://cloudflare-dns.com/dns-query`（TCP 443 端口）。
3. 拿到目标网站的真实 IP 后，浏览器直接对该 IP 发起连接。
4. 此时代理核心截获到的只是一个光秃秃的 IP 地址，根本没有经过 DNS 模块，**所有 `DOMAIN`、`DOMAIN-SUFFIX`、`GEOSITE` 规则全部落空**（除非开启了 `sniffer` 嗅探才可能通过 TLS SNI 挽救 HTTPS 流量，但对非 TLS/ECH 流量依然无能为力）。
5. 更糟的是，如果浏览器开启了 **ECH（Encrypted Client Hello）**，连 TLS SNI 都被加密了，嗅探器也无法还原真实域名。

**标准处置动作**：
- **Chrome**：设置 -> 隐私和安全 -> 安全 -> 关闭“使用安全 DNS”（或仅保留“使用您当前的服务提供商”而非第三方自定义 DoH）。
- **Edge**：设置 -> 隐私、搜索和服务 -> 安全性 -> 关闭“使用安全的 DNS 指定如何查找网站的网络地址”。
- **Firefox**：设置 -> 隐私与安全 -> 启用基于 HTTPS 的 DNS -> 选择“关闭”。

把加密解析的职责统一交回给 Mihomo / sing-box 的 DNS 模块，才能保证“加密”与“分流”兼得。

### 7.2 Windows / macOS / Linux 三大系统的底层 DNS 陷阱

不同操作系统在接管 DNS 时存在各自的内核特性，排查问题时必须心中有数：

- **Windows（智能多宿主名称解析 SMHNR）**：
  Windows 10/11 默认启用 **Smart Multi-Homed Name Resolution**。当电脑同时存在物理网卡（Wi-Fi/以太网）和代理创建的 [TUN 虚拟网卡](/knowledge/tun-vs-system-proxy/) 时，Windows 会**同时向所有网卡配置的 DNS 服务器并发发送 DNS 请求**，谁先回复就用谁！这意味着即使 TUN 网卡设置了劫持 DNS，Windows 仍可能顺手把海外域名明文发给物理网卡上的运营商 DNS，造成严重的 **Windows 特有 DNS 泄露**。
  *缓解方式*：现代 Clash Verge Rev / Mihomo 与 sing-box 在开启 TUN 时会配合 `auto-route` / 防火墙策略或低 Metric 路由优先级接管 53 端口流量，但若在企业域控或复杂多网卡环境下仍测出泄露，可通过组策略（`计算机配置 -> 管理模板 -> 网络 -> DNS 客户端 -> 关闭智能多宿主名称解析`）彻底禁用该行为。
- **macOS（`mDNSResponder` 与多接口作用域）**：
  macOS 使用 `mDNSResponder` 管理解析，可通过终端命令 `scutil --dns` 查看当前生效的 Resolver 列表。注意观察 `scoped queries` 部分：如果连接了企业 VPN、iCloud Private Relay（专用代理）或开启了系统自带的“限制 IP 地址跟踪”，苹果的网络框架可能会绕过代理核心的 DNS 接管。在代理环境下建议关闭 iCloud Private Relay，避免双重隧道与 DNS 路由打架。
- **Linux（`systemd-resolved` 与 `/etc/resolv.conf` 覆盖）**：
  在 Ubuntu/Debian/Arch 等发行版中，`/etc/resolv.conf` 通常是指向 `/run/systemd/resolve/stub-resolv.conf`（`127.0.0.53`）的软链接。若使用 sing-box / Mihomo 的 TUN 模式，需确保 `auto_route` 与 `systemd-resolved` 的 `resolvectl status` 路由域（`~.`）协同一致，防止 NetworkManager 在 DHCP 续租时悄悄覆写 DNS 配置导致断网。

---

## 八、DNS 泄露检测与系统化故障排查决策树

### 8.1 如何科学验证自己是否存在 DNS 泄露

很多新手打开某个 DNS 泄露测试网站（如 `browserleaks.com/dns` 或 `ipleak.net`），看到页面上出现了一个国外陌生 ISP 的名字就惊慌失措，以为泄露了。其实判断标准非常简单：

- **正常（无泄露）**：测试结果中只显示**你当前所选海外代理落地节点所在国家/地区**的 DNS 服务器（例如你连了日本东京节点，测出的 DNS 位于日本，或者是 Cloudflare/Google 的日本边缘节点）。
- **真泄露（存在风险）**：测试结果中出现了**中国大陆的电信/联通/移动 DNS**，或者出现了你本地宽带所在省份的运营商节点。

命令行快速自检方法：
```bash
# 1. 在终端测试海外域名解析，观察返回的 IP 类型与耗时
# 若开启 Fake-IP，预期应瞬间返回 198.18.x.y
nslookup openai.com

# 2. 对比测试国内域名（若在 sing-box 或 fake-ip-filter 中放行，应返回真实国内 IP）
nslookup www.baidu.com

# 3. 检查本机当前生效的 DNS 配置
# Windows PowerShell:
Get-DnsClientServerAddress -AddressFamily IPv4
# macOS:
scutil --dns | head -n 40
# Linux:
resolvectl status
```

### 8.2 进阶实战：通过客户端日志与 `curl` 逐跳验证 DNS 分流

当怀疑某个特定网站（例如某个冷门海外学术库或国内冷门银行站点）存在 DNS 解析错位时，不要盲猜，可以按以下三步在 60 秒内完成精准定性：

1. **开启客户端连接与日志监控**：在 Clash Verge Rev 的“连接”面板中搜索该目标域名，观察两条核心指标——**“链（Chain）”**（确认最终走了 `DIRECT` 还是海外节点）以及**“目标地址（Host / Destination）”**（确认是原始域名、Fake-IP 还是已被解析出的公网 IP）。如果看到国内网站的目标地址是海外 IP，或者海外网站走了 `DIRECT`，说明分流或 DNS 策略已错位。
2. **剥离本地 DNS 变量进行对比测试**：使用 `curl -v` 观察连接建立时的实际解析地址与 TLS 握手耗时：
   ```bash
   # 观察完整 DNS 解析、TCP 连接与 TLS 握手耗时分解
   curl -w "dns:%{time_namelookup}s connect:%{time_connect}s tls:%{time_appconnect}s total:%{time_total}s\n" \
        -o /dev/null -s https://www.bilibili.com
   ```
   如果 `time_namelookup` 高达 0.5 秒以上，说明本地 DNS 上游存在超时回退或被运营商阻断；如果 `time_namelookup` 低于 0.005 秒（Fake-IP 秒回），但 `time_connect` 极慢，则问题出在代理节点线路或 CDN 调度而非本地解析阶段。
3. **检查规则触发顺序是否引发意外反查**：将 Mihomo 日志级别临时调至 `debug`，重新访问目标域名，观察日志中是否出现类似 `[DNS] resolve xxx.com from 223.5.5.5` 的记录。如果一个理应走代理的海外域名在日志里触发了国内 DNS 查询，几乎可以 100% 锁定为“规则列表中某条 `IP-CIDR` 未加 `no-resolve`，或该域名被误写进了 `fake-ip-filter` / `nameserver-policy` 的国内分组”。

### 8.3 六大高频 DNS 故障排查矩阵

当代理环境出现异常时，可按以下决策表逐项定位，避免盲目重装客户端或频繁更换机场订阅：

| 故障现象 | 最可能根因 | 快速验证手段 | 标准修复动作 |
| --- | --- | --- | --- |
| **1. 国内网站（淘宝/B 站/知乎）加载极慢或图片裂开** | 国内域名误走海外 DNS，导致 CDN 调度到海外/跨网节点 | 查看客户端“连接/日志”面板，确认国内域名命中了 `DIRECT` 还是 `PROXY`；检查其解析 IP 归属地 | 在 Mihomo 中配置 `nameserver-policy` 让 `geosite:cn` 走阿里/腾讯 DoH；在 sing-box 中确认 `geosite-cn` 规则排在 `dns_fakeip` 之前 |
| **2. 节点已切至日本/美国，但 Netflix / ChatGPT 仍报地区不支持** | 存在本地 DNS 泄露，或浏览器开启了独立 DoH 绕过分流 | 访问 DNS 泄露检测站，看是否出现大陆运营商 DNS；检查浏览器“安全 DNS”开关 | 关闭浏览器内置 DoH；切换至 Fake-IP 模式；确认规则中 `IP-CIDR` 均带有 `no-resolve`；参考 [AI 平台防风控指南](/knowledge/ai-access-guide/) |
| **3. 开启 TUN + Fake-IP 后，公司 OA、内网 GitLab 或 NAS 无法访问** | 内网域名被分配了 `198.18.x.y` 虚拟 IP，但远端节点或直连出口无法理解内网主机名 | `nslookup oa.company.local` 若返回 `198.18.x.y` 即可确诊 | 将 `+.company.local` 等内网后缀加入 `fake-ip-filter`，并在 `nameserver-policy` 中将其指向公司内网 DNS 服务器 |
| **4. 电脑休眠唤醒或重启客户端后，已打开的网页全部超时** | 客户端内存中的 Fake-IP 映射表重置，但操作系统/浏览器仍缓存旧的 `198.18.x.y` | 新开隐私窗口可访问，或执行 `ipconfig /flushdns` 后立刻恢复 | 在 Mihomo 中开启 `profile.store-fake-ip: true`；在 sing-box 中开启 `cache_file.store_fakeip: true` 并设 `rewrite_ttl: 1` |
| **5. 客户端启动后所有节点均超时，日志提示无法解析节点域名** | `respect-rules` 与节点解析形成死循环，或 `default-nameserver` 被污染/不可达 | 查看内核日志是否出现 `lookup xxx.node.com: i/o timeout` | 显式配置 `proxy-server-nameserver`（sing-box 用 `outbound: "any"`）走纯国内 DoH；确保 `default-nameserver` 填写可靠纯 IP |
| **6. 开启代理后部分网页先卡顿 3–5 秒再突然打开** | IPv6 AAAA 记录解析返回了不可达地址，触发双栈超时回退；或上游 DoT/DoQ 端口被运营商限速 | 用 `curl -4 -I` 与 `curl -6 -I` 对比耗时 | 在客户端 DNS 配置中将 `ipv6: false`（sing-box 设 `strategy: "prefer_ipv4"`），并将上游加密协议统一切换为 TCP 443 的 DoH |

---

## 九、总结：构建零焦虑 DNS 架构的五条黄金法则

回顾全文，解决代理网络中的 DNS 疑难杂症并不需要玄学参数，只需要坚守五条清晰的工程边界：

1. **模式选择**：日常桌面与移动端首选 **Fake-IP 模式 + 持久化缓存（`store-fake-ip`）**，把海外域名的真实解析权交给远端落地节点，兼得最低首包延迟与最优海外 CDN。
2. **协议选择**：国内解析优先使用纯 IP 形式的 DoH（如 `https://223.5.5.5/dns-query`、`https://120.53.53.53/dns-query`），海外解析通过代理隧道走 DoH，彻底告别明文 UDP 53 抢答。
3. **内外分治**：利用 `nameserver-policy`（Mihomo）或 `dns.rules`（sing-box）严格隔离 `geosite:cn`、`geosite:private` 与海外域名，杜绝“国内外 DNS 并发竞速”带来的隐蔽泄露。
4. **打破死锁**：永远为代理节点域名单独指定国内直连解析通道（`proxy-server-nameserver` / `outbound: "any"`），并为非归属地判定的 `IP-CIDR` 规则加上 `no-resolve`。
5. **消除干扰**：关闭浏览器内置第三方 DoH、避免软路由与终端同时开启双重 Fake-IP，让单一代理核心完整接管 DNS 生命周期。

### 9.1 上线前 30 秒 DNS 健康自检清单

在完成一次新的客户端部署或机场订阅覆写配置后，建议按以下清单快速核对一遍，即可提前规避绝大多数隐性故障：

- [ ] **持久化已开**：Mihomo 已设置 `profile.store-fake-ip: true`（或 sing-box 已开启 `cache_file.store_fakeip: true`），避免休眠唤醒后浏览器大面积超时；
- [ ] **引导无环路**：`default-nameserver` 全为纯 IP，`proxy-server-nameserver`（或 sing-box `outbound: "any"`）明确走国内直连加密 DNS；
- [ ] **内外不混流**：`geosite:cn` 与局域网后缀明确指向国内 DoH / 本地 DNS，海外查询通过代理隧道走 DoH 或由远端落地机就地解析；
- [ ] **规则无反查**：`rules` 中所有非地域判定用途的 `IP-CIDR` / `IP-CIDR6` 均已附加 `,no-resolve` 参数；
- [ ] **端侧无冲突**：Chrome / Edge / Firefox 的独立第三方安全 DNS 已关闭，macOS 未开启 iCloud Private Relay，局域网内不存在双重 Fake-IP 嵌套。

掌握这套完整的 DNS 架构逻辑后，建议继续阅读 [TUN 模式与系统代理深度对比](/knowledge/tun-vs-system-proxy/)，理解代理核心如何在操作系统网络层截获数据包并与 DNS 模块协同工作；若遇到具体节点握手失败或断流问题，也可结合 [客户端连接失败排查手册](/troubleshooting/connection-failure/) 进行全链路定位。
