---
title: "Mihomo（原 Clash.Meta）核心引擎深度架构：协议栈、MRS 规则、无头守护与 REST API 运维"
updatedAt: "2026-12-05"
readingTime: "约 22 分钟"
---

## 七、Mihomo（原 Clash.Meta）内核定位、架构设计与现代协议栈全景

在当前开源代理技术版图中，**Mihomo（原名 Clash.Meta）**是由 MetaCubeX 开源社区团队主导维护的新一代 Go 语言代理核心引擎。2023 年 11 月原版 Dreamacro/clash 与闭源桌面端 [Clash for Windows](/clients/clash-for-windows/) 永久停更删库后，Clash.Meta 正式更名为 Mihomo，全面接过 Clash YAML 规则生态的底层大旗，成为当今跨平台桌面客户端（如 [Clash Verge Rev](/clients/clash-verge/)）、Android 客户端（Clash Meta for Android）以及 Linux 服务器与 OpenWrt 软路由透明网关最核心的动力引擎。

### 1. 严格厘清内核、图形壳与通用平台的工程边界

对于初涉网络代理运维的技术人员而言，明确 Mihomo 的架构定位至关重要：

- **Mihomo 是纯粹的命令行内核（Core / Engine）**：它不包含任何原生桌面窗口或托盘图标，编译产物为单一的静态链接 Go 二进制可执行文件（支持 `amd64`、`arm64`、`armv7`、`mips`、`riscv64` 等全谱系 CPU 架构），通过读取 `config.yaml` 启动本地代理监听与透明网关，并暴露 RESTful HTTP API 供外部 Web 控制台或 GUI 前端调用。
- **与图形客户端的关系**：普通桌面用户无需手动下载 Mihomo 二进制文件，直接安装内置并自动调度 Mihomo 内核的 [Clash Verge Rev](/clients/clash-verge/) 即可；只有 Linux 无头服务器运维、家庭软路由（OpenWrt / Debian 旁路由）部署者、容器化代理网关架构师或需要深度定制内嵌核心的开发者，才需要直接面向 Mihomo 二进制文件与 systemd 守护进程进行编排。
- **与 sing-box 的平行关系**：Mihomo 与 [sing-box](/clients/sing-box/) 同属 Go 语言构建的现代高性能代理内核，两者均完整支持前沿传输协议与二进制规则集。区别在于 Mihomo 深度扎根于 YAML 声明式配置规范与极其成熟的策略组/商业订阅生态；而 sing-box 则主打全平台统一 JSON 抽象规范。两者均与底层传输协议（Shadowsocks、VMess、VLESS、Trojan、Hysteria2 等）保持严格解耦——内核是“多协议调度引擎”，而非某一种单一传输协议。

### 2. 现代传输协议栈工程全景对比

原版 Clash 退出历史舞台前最大的技术短板，是拒绝合入 VLESS Reality、Hysteria2 与 TUIC 等新一代抗干扰传输协议。Mihomo 彻底补齐了这一代差，单内核即可统一调度几乎全部主流与前沿协议。下表从传输层机制、抗主动探测能力、弱网吞吐、CPU 加解密开销及适用场景五个维度对 Mihomo 内置协议栈进行横向解剖：

| 协议名称 | 底层传输与加密特征 | 抗主动探测 / 隐蔽性 | 高丢包弱网表现 | CPU 开销与多路复用 | 工程选型建议 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **VLESS + XTLS-Vision / Reality** | TCP + 无自签证书的真实站点 TLS 1.3 指纹借用（偷取目标站证书与握手特征） | **极强**（无需购买域名与申请证书即可完美伪装真实大型海外网站） | 良好（依赖底层 TCP BBR 拥塞控制） | 极低（Vision 流控减少双层 TLS 嵌套开销） | 自建节点与高抗封锁场景的当前**TCP 协议首选**，尤其适合对 UDP 限速严苛的中国移动与部分省市电信宽带。 |
| **Hysteria2** | UDP（基于 QUIC 协议）+ 自研 Brutal 恒定速率拥塞控制算法 | 强（支持伪装成标准 HTTP/3 服务与密码校验，失败回落正常网页） | **极强**（在 10%–20% 晚高峰国际丢包下仍可榨干带宽） | 中等（用户态 QUIC 封装对低端路由器 CPU 有一定压力） | 晚高峰高丢包直连线路（如普通电信 163 直连美西/欧洲）的**弱网提速神器**；需防范运营商 UDP QoS。 |
| **TUIC v5** | UDP（QUIC）+ 原生 0-RTT 握手与标准 BBR 拥塞控制 | 强（标准 QUIC 特征，支持 UDP Relay 原生透传） | 优秀（原生支持双向 UDP 转发，延迟抖动极低） | 中等（相比 Hysteria2 更温和，不易触发运营商突发限速） | 追求极低首包延迟、游戏联机与语音通话的均衡型 QUIC 协议方案。 |
| **Shadowsocks 2022（AEAD-2022）** | TCP / UDP + 现代 `2022-blake3-aes-128-gcm` 或 `chacha20-poly1305` | 中等（强制严格时间戳防重放攻击，但缺乏完整 TLS 外层特征） | 良好（协议头极简，有效载荷占比最高） | **极低**（具备 AES-NI 硬件加速指令集时几乎零 CPU 负载） | 专线（IEPL / IPLC）或国内 BGP 入口中转场景的**最高效率传输协议**，不建议裸连穿越敏感公网边界。 |
| **Trojan** | TCP + 标准 TLS 1.3（认证失败时无缝回落至真实 Nginx/Caddy 网站） | 强（全流量呈现标准 HTTPS 特征） | 良好 | 低 | 兼容性极广、商业机场普及率极高的稳健型 TCP 协议。 |
| **WireGuard** | UDP 三层加密隧道（Noise 协议框架） | 弱（握手包特征固定，易被深度包检测识别） | 优秀 | 极低 | 极适合作为 **链式代理后跳落地（如连接纯净住宅/原生 IP 落地机或 Cloudflare WARP）**，不建议公网直连。 |
| **AnyTLS** | TCP + 改进型 TLS 填充与会话复用机制（针对 TLS-in-TLS 长度特征缓解） | 强（专门针对固定包长指纹分析进行动态填充优化） | 良好 | 低 | 面向前沿抗指纹研究与新一代自建中转线路的演进协议。 |

### 3. 链式代理（`dialer-proxy`）与多跳落地架构

在原版 Clash Premium 时代，用户若想实现“国内高速专线入口 -> 海外纯净静态住宅 IP 落地”，只能依赖笨重且不支持策略组嵌套的 `relay` 策略组。Mihomo 创新性地在节点定义层级引入了 **`dialer-proxy`** 字段，允许任意出站节点直接指定另一个**单节点或动态策略组**作为其底层 TCP/UDP 拨号通道：

```text
+----------------+       第一跳：高速稳定传输 (VLESS/SS-2022)       +--------------------+
| 本机 / 软路由   | ============================================> | 前跳中转策略组      |
| Mihomo 内核    |   (走国内 BGP / IEPL / 低延迟香港或日本节点)      | (Auto-HK / Auto-JP)|
+----------------+                                               +---------+----------+
                                                                           |
                                       第二跳：隧道内嵌套拨号 (dialer-proxy) |
                                                                           v
+----------------+       最终目标看到的出口 IP：独享纯净静态住宅 IP   +--------------------+
| 目标高风控服务  | <============================================ | 纯净原生/住宅落地机  |
| (AI / 银行/流媒)|   (完全规避共享机房 IP 滥用与 Cloudflare 盾)     | (SOCKS5 / WG / SS) |
+----------------+                                               +--------------------+
```

通过这种解耦设计，运维者既可以严格隔离**机房 IP（Datacenter IP）**与**住宅/家宽 ISP IP（Residential ISP IP）**、**原生 IP（Native IP）**与**广播 IP（Broadcast IP）**，又能在前跳节点偶发波动时借助 `url-test` 或 `fallback` 策略组自动无缝切换传输通道，而最终目标站点看到的出口 IP 始终保持恒定不变。

### 4. 多路复用（Smux）、uTLS 指纹伪装与 MTU 传输层深层调优

在 Mihomo 的节点出站参数中，存在三项经常被滥用或误解的高级传输层开关，理解其底层机理才能避免“越调越慢”的反效果：

1. **多路复用（`smux`，支持 `h2mux` / `yamux` / `smux`）的适用边界**：多路复用的本质是将浏览器并发打开的数十条短 TCP 连接复用进同一条持久化底层隧道中，从而大幅减少高延迟线路上的重复 TCP/TLS 握手开销，对高并发小文件网页加载（如浏览图库、代码仓库、高频 API 调用）具有明显加速效果。然而，多路复用同样存在经典的 **队头阻塞（Head-of-Line Blocking）** 副作用：当底层单一 TCP 隧道在晚高峰发生丢包重传时，复用在其上的所有子流都会同步停滞。更重要的是，**严禁对 VLESS + XTLS-Vision 以及基于 QUIC 的 Hysteria2 / TUIC 协议开启 `smux`**——前者依赖原生单流零拷贝流控机制，后者在 QUIC 传输层本身就具备更先进的无队头阻塞多流复用能力，强行叠加 `smux` 只会破坏协议特征或导致连接彻底失败。
2. **客户端 TLS 指纹模拟（`client-fingerprint` / uTLS）**：传统 Go 语言标准库 `crypto/tls` 发出的 ClientHello 握手包具有极其固定的密码套件顺序与扩展指纹（JA3 / JA4 指纹），极易被高级深度包检测系统一眼识别为“非浏览器程序流量”。Mihomo 内置 uTLS 库，通过配置 `global-client-fingerprint: chrome`（或在单节点级别指定 `firefox` / `safari` / `randomized`），可在 TLS 握手阶段精确模拟主流现代浏览器的扩展顺序与曲线参数，显著提升 VLESS Reality、Trojan 与 WebSocket + TLS 线路的长期存活率。
3. **MTU 分片与 MSS 钳制（TCP MSS Clamping）**：在 PPPoE 拨号宽带（标准 MTU 为 1492）或多层隧道嵌套（如 WireGuard 落地叠加 TUN 虚拟网卡）环境中，若虚拟网卡默认 MTU 保持 1500 或 9000，大尺寸数据包在经过运营商网关时极易因“禁止分片（DF）”标志触发 ICMP 黑洞丢包，表现为“能 Ping 通、小网页能开，但上传图片、Git Push 或加载大视频瞬间卡死”。在 Mihomo 的 `tun` 或 `wireguard` 节点定义中将 `mtu` 保守下调至 `1280`–`1400` 区间，往往能瞬间消除这类隐蔽的传输层黑洞故障。

---

## 八、Mihomo DNS 引擎、Sniffer 嗅探器与 MRS 二进制规则集深度剖析

Mihomo 之所以能够在复杂网络环境下实现“零 DNS 泄露、国内 CDN 就近解析、海外零污染、十万级规则仅占数 MB 内存”，核心归功于其三大自研子系统：多层分流 DNS 引擎、多协议 Sniffer 嗅探器以及 MRS 二进制规则引擎。

### 1. 多层 DNS 解析管线与 `respect-rules` 破局机制

传统代理配置中最令人头疼的死循环被称为“DNS 引导鸡生蛋问题”：如果为了防污染把上游 DNS 设为 `https://dns.cloudflare.com/dns-query`，那么第一次解析 `dns.cloudflare.com` 自身该问谁？如果该 DoH 服务器本身在本地网络被阻断，又该如何让解析请求本身走代理？

Mihomo 通过将 DNS 服务器按职责拆分为五个完全独立的层级，彻底终结了这一困扰：

```text
                         +------------------------------------+
                         | 应用层 / TUN 53 端口发起域名查询     |
                         +-----------------+------------------+
                                           |
              +----------------------------+----------------------------+
              | 是否查询代理节点服务器自身域名？                            | 是否查询加密 DNS 域名？
              v (是)                                                     v (是)
+-----------------------------------+                       +-----------------------------------+
| proxy-server-nameserver           |                       | default-nameserver (必须纯 IP)     |
| 专用于解析机场节点域名，走国内 DoH  |                       | 仅用于引导解析 DoH/DoT 主机名       |
+-----------------------------------+                       +-----------------------------------+
                                           | (普通业务域名查询)
                                           v
                         +------------------------------------+
                         | 命中 fake-ip-filter 白名单？         |
                         +--------+------------------+--------+
                                  | (否：常规域名)    | (是：局域网/STUN/NTP)
                                  v                  v
               +-----------------------------+  +----------------------------------+
               | 立即返回 198.18.x.x Fake-IP  |  | 按 nameserver-policy 精确分流     |
               | (零等待，连接时交远端节点解析) |  | - geosite:cn -> direct-nameserver|
               +-----------------------------+  | - 其他域名 -> nameserver (可走代理)|
                                                +----------------------------------+
```

其中，Mihomo 独具工程价值的 **`respect-rules: true`** 开关（需同时配合 `proxy-server-nameserver` 使用）允许 `nameserver` 中的境外加密 DNS（如 Cloudflare DoH 或 Google DoT）的查询请求**严格遵循 `rules` 分流表经由代理节点发出**。这意味着即便本地宽带运营商完全阻断了 `1.1.1.1` 与 `8.8.8.8` 的直连端口，Mihomo 依然可以通过代理隧道稳定完成全部境外 DNS 解析，从物理层杜绝本地宽带 DNS 泄露与投毒（延展阅读：[DNS 解析与防泄露完整指南](/knowledge/dns-guide/)）。

### 2. Sniffer 嗅探器工作原理与防误杀策略

在 Linux 透明网关（TProxy）或桌面 TUN 模式下，大量底层客户端（如硬编码 IP 的即时通讯工具、内置独立 DoH 的浏览器、Docker 容器内部请求）不会经过 Mihomo 的 53 端口 DNS 监听器，导致数据包进入内核时仅携带裸 IP 地址。此时如果缺少域名信息，基于 `DOMAIN-SUFFIX` 或 `RULE-SET` 的精细分流会全部失效。

Mihomo 的 `sniffer` 模块会在数据包进入规则引擎前执行**非侵入式首包协议嗅探**：
- **TLS 流量（默认 443 / 8443 端口）**：解析 TLS ClientHello 握手帧中的明文扩展字段 **SNI（Server Name Indication）**，还原真实目标主机名。
- **HTTP 流量（默认 80 / 8080–8880 端口）**：读取 HTTP 请求头中的 `Host:` 字段。
- **QUIC 流量（UDP 443 / 8443 端口）**：解包 QUIC Initial 加密帧（利用规范公开的初始盐值）提取内嵌的 TLS SNI。

嗅探成功后，若开启 `override-destination: true`，内核会直接用嗅探到的真实域名覆写连接目标并重新送入规则引擎匹配，从而完美修复纯 IP 连接的分流盲区。但在生产运维中，务必配合 `skip-domain`（如 `Mijia Cloud`、`+.push.apple.com`）与 `skip-src-address` 保护对证书域名强校验或采用私有伪装 TLS 握手的特定物联网/系统推送服务，避免因改写目标引发连接中断。

### 3. MRS（Mihomo Rule-Set）二进制规则集架构与编译实操

在传统 Clash 配置中，引入 5 万条国内域名与广告拦截规则往往意味着数十兆的 YAML/Text 文本解析耗时以及上百兆的 Go 堆内存常驻占用，在 256MB–512MB 内存的 ARM 软路由或老旧树莓派上极易触发 Linux OOM Killer 强杀进程。

MetaCubeX 推出的 **`.mrs`（Mihomo Rule-Set）** 是一种专为高速匹配与极限内存压缩设计的二进制规则格式：
- **底层数据结构**：针对 `domain` 行为，将海量域名编译为高度压缩的反向前缀树（Domain Trie）与确定性有限自动机；针对 `ipcidr` 行为，将百万级 IPv4/IPv6 网段合并归约为有序紧凑的区间数组，查询时间复杂度低至 $O(\log N)$ 或常数级。
- **工程收益量化**：相比同等规模的 YAML 文本规则集，`.mrs` 文件体积缩小 70%–85%，反序列化冷启动耗时从数秒骤降至数毫秒，Go 运行时堆内存占用压低至传统文本规则的 1/10 以下。
- **自定义规则编译命令**：运维团队不仅可直接引用社区维护的 `meta-rules-dat` 预编译 `.mrs` 规则，还能利用 Mihomo 内核自带的子命令，将企业内部维护的私有域名/IP 列表一键编译为二进制 `.mrs` 分发给全网节点：

```bash
# 将纯文本域名列表（每行一条如 +.corp.internal）编译为二进制 .mrs 规则集
mihomo convert-ruleset domain text ./corp-domains.txt ./corp-domains.mrs

# 将 YAML 格式的 IP-CIDR 规则集编译为二进制 .mrs
mihomo convert-ruleset ipcidr yaml ./corp-ips.yaml ./corp-ips.mrs
```

### 4. 多入站端口隔离（`listeners`）与多业务环境分流架构

在跨境运营、自动化测试、多账号浏览器环境隔离（如指纹浏览器或独立 Chrome Profile）以及多容器微服务部署中，经常出现一个刚性需求：**同一台主机上的不同应用程序，需要同时、互不干扰地通过不同国家或不同属性的固定出口 IP 访问完全相同的目标域名**。如果仅依赖传统的全局 `mixed-port: 7890` 与基于目标域名的 `rules` 分流表，根本无法区分两个访问同一网站的不同浏览器实例。

Mihomo 原生引入的 **`listeners`（多入站监听器）** 与 `IN-NAME` 规则完美解决了这一企业级隔离诉求。运维者可以在同一份 `config.yaml` 中声明多个独立监听端口，并利用 `proxy` 字段直接将指定入站端口硬绑定到某一个落地节点或专属策略组，完全绕过全局分流规则表：

- 例如：将本地 `127.0.0.1:10801`（SOCKS5 入站）直接硬绑定至美国静态住宅落地节点，专门喂给跨境业务浏览器实例 A；
- 将本地 `127.0.0.1:10802`（Mixed 入站）硬绑定至日本原生 IP 策略组，专门喂给浏览器实例 B 或本地开发测试脚本；
- 而默认的 `7890` 端口与 TUN 虚拟网卡依然服务于宿主机日常办公的常规 Rule 规则分流。

这种“**单内核多端口、按入站硬隔离**”的架构，既避免了在同一台机器上同时拉起五六个独立代理进程的端口冲突与内存浪费，又能确保各个高敏感业务账号之间的出口 IP、DNS 解析上下文与会话链路 100% 物理隔离，互不串流。

### 5. Fake-IP 持久化存储（`cache.db`）与双栈 IPv6 代理的工程边界

在长期运行的无头网关环境中，开启 `profile.store-fake-ip: true` 是一项极易被忽略却价值极高的稳定性参数。Mihomo 默认从 RFC 2544 保留的基准测试网段 `198.18.0.0/16` 中动态分配虚拟地址给局域网终端。如果未开启持久化存储，每当软路由重启 Mihomo 服务或重载配置时，内存中的 `虚拟 IP <-> 真实域名` 映射表会被瞬间清空；而局域网内的手机、电视或浏览器往往仍然缓存着重启前拿到的 `198.18.x.x` 记录并继续向该地址发包，导致内核无法反查原始域名而触发大面积短时“断网感”，必须等待终端 DNS TTL 过期或手动开关飞行模式才能恢复。启用 `store-fake-ip: true` 后，Mihomo 会将映射表实时落盘至工作目录下的 `cache.db`（bbolt 嵌入式键值数据库），重启进程后毫秒级恢复全部存量映射，实现局域网设备无感平滑重连。

另一项在家庭与企业双栈网络中极易踩坑的边界在于 **IPv6 与 `dns.ipv6` 的一致性控制**。当前中国移动、中国电信与中国联通家庭宽带已大面积下发原生公网 IPv6 前缀。如果宿主机或路由器开启了 IPv6 路由通告，而代理节点本身不支持 IPv6 出站（或 Mihomo 仅代理了 IPv4），却在配置中误将 `dns.ipv6` 设为 `true`，局域网终端就会收到海外网站的真实 AAAA 记录并直接尝试经由运营商原生 IPv6 链路直连海外，最终触发连接超时或阻断，呈现“明明走了代理却打不开部分海外大站”的诡异现象。因此，在无头网关上必须遵循**双栈对称铁律**：要么确认上游节点、中转线路与本地透明代理防火墙均完整打通 IPv6 链路后再双双开启 `ipv6: true` 与 `dns.ipv6: true`；要么在单栈 IPv4 代理架构下果断将两者同步设为 `false`，由 Mihomo 直接拦截并过滤非必要的 AAAA 响应，引导全网应用稳定回落至 IPv4 代理隧道。

---

## 九、生产级无头配置（`config.yaml`）与 systemd 守护进程标准化部署

在 Linux 服务器、Docker 宿主机或家庭 Debian/Ubuntu 旁路由上部署无头（Headless）Mihomo 网关时，追求的不是花哨的界面，而是**数月不重启的零内存泄漏稳定性、最小权限安全隔离与防路由环路可靠性**。

### 1. 无头透明代理网关生产级 `config.yaml` 全量模板

以下配置适用于 Linux 旁路由或服务器常驻节点，完整包含 REST API 安全认证、TUN 自动路由防环路、多层 DNS、链式落地 `dialer-proxy` 示例与 `.mrs` 规则集：

```yaml
# /etc/mihomo/config.yaml — 生产级无头 Linux / 旁路由配置模板
mixed-port: 7890
tproxy-port: 7893                 # 如采用 nftables TProxy 透明代理时启用
allow-lan: true                   # 作为局域网旁路由网关时必须开启
bind-address: "*"
mode: rule
log-level: warning
ipv6: false                       # 旁路由若无完整 IPv6 代理链路，建议关闭以防 AAAA 泄漏
unified-delay: true
tcp-concurrent: true
global-client-fingerprint: chrome
keep-alive-interval: 30
find-process-mode: off            # 旁路由转发局域网流量时无需查询本机进程，关闭可省 CPU

# ==========================================
# 安全加固的外部控制接口与内嵌 Web 面板
# ==========================================
external-controller: 127.0.0.1:9090    # 严禁无密码绑定 0.0.0.0 暴露公网；局域网访问请经反向代理或 SSH 隧道
secret: "CHANGE_TO_32_CHAR_RANDOM_TOKEN"
external-ui: /etc/mihomo/ui            # 本地托管 Metacubexd 或 Zashboard 静态面板目录
external-controller-cors:
  allow-origins:
    - "http://127.0.0.1:9090"
  allow-private-network: false

profile:
  store-selected: true
  store-fake-ip: true

# ==========================================
# TUN 透明路由模式（免手动编写复杂 iptables/nftables 规则）
# ==========================================
tun:
  enable: true
  stack: mixed
  auto-route: true
  auto-redirect: true             # Linux 5.x+ 内核启用 nftables 自动重定向加速 TCP 转发
  auto-detect-interface: true
  strict-route: true
  dns-hijack:
    - "any:53"
    - "tcp://any:53"
  route-exclude-address:
    - 192.168.0.0/16
    - 10.0.0.0/8
    - 172.16.0.0/12
    - 100.64.0.0/10

# ==========================================
# Sniffer 与多层防污染 DNS
# ==========================================
sniffer:
  enable: true
  force-dns-mapping: true
  parse-pure-ip: true
  override-destination: true
  sniff:
    HTTP: { ports: [80, 8080-8880], override-destination: true }
    TLS:  { ports: [443, 8443] }
    QUIC: { ports: [443, 8443] }
  skip-domain:
    - "Mijia Cloud"
    - "+.push.apple.com"

dns:
  enable: true
  ipv6: false
  listen: 0.0.0.0:1053
  enhanced-mode: fake-ip
  fake-ip-range: 198.18.0.1/16
  respect-rules: true
  default-nameserver:
    - 223.5.5.5
    - 119.29.29.29
  proxy-server-nameserver:
    - https://223.5.5.5/dns-query
    - https://1.12.12.12/dns-query
  direct-nameserver:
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
    - "+.stun.*.*"
    - "+.stun.*.*.*"
    - "time.*.com"
    - "ntp.*.com"
    - "+.msftconnecttest.com"
    - "+.msftncsi.com"

# ==========================================
# 节点与链式纯净落地演示（dialer-proxy）
# ==========================================
proxy-providers:
  UpstreamTransit:
    type: http
    url: "https://example.invalid/subscribe?token=REPLACE_ME"
    interval: 3600
    path: ./providers/transit.yaml
    health-check: { enable: true, url: "https://www.gstatic.com/generate_204", interval: 300 }

proxies:
  - name: "US-Residential-Static-Landing"
    type: socks5
    server: 203.0.113.10
    port: 10808
    username: "landing_user"
    password: "STRONG_PASSWORD"
    udp: true
    dialer-proxy: "Auto-Transit"  # 自动经由下方高速中转策略组拨号连接静态住宅落地

proxy-groups:
  - name: "Proxy-Main"
    type: select
    proxies: ["Auto-Transit", "US-Residential-Static-Landing", DIRECT]
  - name: "AI-Clean-Exit"
    type: select
    proxies: ["US-Residential-Static-Landing", "Auto-Transit"]
  - name: "Auto-Transit"
    type: url-test
    use: [UpstreamTransit]
    exclude-filter: "(?i)(剩余|流量|到期|官网|x2|x3|倍率)"
    url: "https://www.gstatic.com/generate_204"
    interval: 300
    tolerance: 60

rule-providers:
  private: { type: http, behavior: domain, format: mrs, url: "https://github.com/MetaCubeX/meta-rules-dat/raw/meta/geo/geosite/private.mrs", path: ./ruleset/private.mrs, interval: 86400 }
  ai:      { type: http, behavior: domain, format: mrs, url: "https://github.com/MetaCubeX/meta-rules-dat/raw/meta/geo/geosite/category-ai-!cn.mrs", path: ./ruleset/ai.mrs, interval: 86400 }
  cn:      { type: http, behavior: domain, format: mrs, url: "https://github.com/MetaCubeX/meta-rules-dat/raw/meta/geo/geosite/cn.mrs", path: ./ruleset/cn.mrs, interval: 86400 }
  cn-ip:   { type: http, behavior: ipcidr, format: mrs, url: "https://github.com/MetaCubeX/meta-rules-dat/raw/meta/geo/geoip/cn.mrs", path: ./ruleset/cn-ip.mrs, interval: 86400 }

rules:
  - RULE-SET,private,DIRECT
  - AND,((NETWORK,UDP),(DST-PORT,443),(NOT,((GEOIP,CN)))),REJECT
  - RULE-SET,ai,AI-Clean-Exit
  - RULE-SET,cn,DIRECT
  - RULE-SET,cn-ip,DIRECT,no-resolve
  - MATCH,Proxy-Main
```

### 2. 最小权限安全加固的 `systemd` 守护进程部署

在 Linux 生产主机上，**严禁直接以 `root` 用户裸跑代理内核**。遵循 Linux Capabilities 最小权限原则，应为 Mihomo 创建无登录 Shell 的专用低权限系统用户，仅授予其创建虚拟网卡与绑定特权端口所需的精确能力集，并结合 Go 内存软限制（`GOMEMLIMIT`）防止异常流量突发导致宿主机内存耗尽：

```bash
# 1. 创建无登录权限的专用服务用户与配置目录
sudo useradd -r -s /usr/sbin/nologin -d /etc/mihomo mihomo
sudo mkdir -p /etc/mihomo/ui /etc/mihomo/providers /etc/mihomo/ruleset
sudo chown -R mihomo:mihomo /etc/mihomo
sudo chmod 600 /etc/mihomo/config.yaml

# 2. 开启 Linux 内核 IPv4 转发（作为局域网旁路由网关必需）
echo "net.ipv4.ip_forward = 1" | sudo tee /etc/sysctl.d/99-mihomo-forward.conf
sudo sysctl --system

# 3. 校验配置文件语法（每次变更配置上线前务必先执行 -t 预检）
sudo -u mihomo /usr/local/bin/mihomo -t -d /etc/mihomo
```

随后编写 `/etc/systemd/system/mihomo.service` 守护单元文件：

```ini
[Unit]
Description=Mihomo (MetaCubeX) Core Proxy Daemon
After=network-online.target nss-lookup.target
Wants=network-online.target

[Service]
Type=simple
User=mihomo
Group=mihomo
# 仅授予网络管理与绑定低位端口能力，拒绝完整 root 权限
AmbientCapabilities=CAP_NET_ADMIN CAP_NET_BIND_SERVICE CAP_NET_RAW
CapabilityBoundingSet=CAP_NET_ADMIN CAP_NET_BIND_SERVICE CAP_NET_RAW
NoNewPrivileges=true
# 针对 256MB-512MB 软路由或轻量 VPS 的 Go 垃圾回收内存上限约束
Environment="GOMEMLIMIT=128MiB"
Environment="GOGC=50"
ExecStart=/usr/local/bin/mihomo -d /etc/mihomo
ExecReload=/bin/kill -HUP $MAINPID
Restart=on-failure
RestartSec=5s
LimitNOFILE=65536
MemoryMax=256M

[Install]
WantedBy=multi-user.target
```

执行 `sudo systemctl daemon-reload && sudo systemctl enable --now mihomo` 即可启动后台常驻服务。若需实时查看内核运行日志，执行 `journalctl -u mihomo -f -n 100` 即可。

### 3. Linux 旁路由防环路与路由标记（`routing-mark`）关键细节

在 Linux 透明代理网关（尤其是同时部署了手动 `nftables` TProxy 规则的场景）中，最致命的运维事故是**流量回环（Routing Loop）**：Mihomo 自己向外发出的加密代理数据包如果被 `nftables` 再次截获并送回 `tproxy-port`，CPU 会在瞬间飙升至 100% 且整个局域网彻底断网。

规避回环有两条铁律：
1. **TUN 模式优先利用内置防环路**：在配置中开启 `tun.auto-route: true` 与 `tun.auto-detect-interface: true`（或在多网卡宿主机上通过 `interface-name: eth0` 显式绑定物理出口网卡），Mihomo 会自动通过策略路由表与 `SO_BINDTODEVICE` 绕过虚拟网卡。
2. **TProxy 模式必须结合 `routing-mark` 放行**：在 `config.yaml` 顶层配置 `routing-mark: 6666`（十进制标记），并在 `nftables` 的 `output` 链最顶部写入 `meta mark 6666 return`，确保所有由 Mihomo 进程发出的外联数据包直接穿透防火墙直达物理网卡，彻底杜绝自激环路。

### 4. Docker 容器化部署与 OpenWrt 软路由生态适配要点

除了裸机 systemd 部署外，Mihomo 在家庭实验室与企业边缘网关中还广泛存在两种典型形态：Docker 容器化网关与 OpenWrt 软路由插件集成。两者在网络命名空间与防火墙交互上有着截然不同的工程注意事项：

- **Docker 容器化部署（推荐 `metacubex/mihomo` 官方镜像）**：若仅向局域网或同宿主机容器提供 `7890` 混合代理端口，使用常规 `bridge` 网络映射端口并挂载 `/etc/mihomo:/root/.config/mihomo` 即可，安全隔离度最高。但若需要容器内的 Mihomo 充当整台宿主机或局域网的 **TUN 透明网关**，则必须同时满足四项前提条件：① 使用 `network_mode: host` 共享宿主机网络栈；② 在 `cap_add` 中显式授予 `NET_ADMIN` 权限；③ 将宿主机的 `/dev/net/tun:/dev/net/tun` 字符设备映射进容器；④ 配置 `restart: unless-stopped` 并在环境变量中注入 `GOMEMLIMIT`，避免容器异常退出或内存膨胀拖垮宿主机。
- **OpenWrt 软路由生态（OpenClash 与 Nikki 对比）**：在 OpenWrt 22.03 及更新版本全面转向 **`fw4`（nftables）** 防火墙引擎后，传统重度依赖旧版 `iptables`（`fw3`）兼容层的插件往往容易在规则重载时引发端口转发冲突或 DNS 劫持残留。当前社区中，**OpenClash** 功能最为大而全、文档存量丰富，但脚本逻辑相对厚重；而新一代专为现代 OpenWrt `fw4` 与 Mihomo 内核原生设计的轻量插件（如 **Nikki / MihomoTProxy**）则直接基于原生 `nftables` 表构建 TProxy 与 TUN 规则，启动速度更快、内存更省且与 OpenWrt 原生防火墙规则耦合度更低。无论选择哪类软路由前端，都应牢记：**不要在主路由上同时启用多个抢占 53 端口的 DNS 转发器（如 AdGuard Home + SmartDNS + OpenClash 叠罗汉）**，链路每多一层嵌套，排障复杂度与 DNS 环路风险便呈指数级上升，通常仅保留“Mihomo 内置分流 DNS + 精简 `.mrs` 规则集”即可达成最优的稳定与延迟平衡。

---

## 十、RESTful API 运维自动化、Web 面板安全与低内存内核调优

脱离图形外壳后，Mihomo 真正的运维威力通过其完备的 **External Controller RESTful HTTP API** 得以释放。无论是对接自动化巡检脚本、监控告警（Prometheus/Grafana）还是通过内网 Web 面板交互，均建立在这套 API 之上。

### 1. 核心 REST API 端点与 Shell 运维自动化实战

假设控制器监听在 `http://127.0.0.1:9090` 且密钥为 `YOUR_SECRET`，日常高频自动化运维操作可直接通过 `curl` 集成至 Cron 定时任务或 CI/CD 流水线中：

```bash
# 定义公共鉴权头
API="http://127.0.0.1:9090"
AUTH="Authorization: Bearer YOUR_SECRET"

# 1. 热重载配置文件（不中断 systemd 进程，适合 GitOps 更新配置后平滑生效）
curl -s -X PUT "$API/configs?force=true" -H "$AUTH" \
  -H "Content-Type: application/json" \
  -d '{"path":"/etc/mihomo/config.yaml"}'

# 2. 对指定节点发起统一延迟健康探测
curl -s -G "$API/proxies/Auto-Transit/delay" -H "$AUTH" \
  --data-urlencode "url=https://www.gstatic.com/generate_204" \
  --data-urlencode "timeout=5000"

# 3. 通过脚本将某策略组精准切换至指定落地节点（例如故障演练或定时切换出口）
curl -s -X PUT "$API/proxies/AI-Clean-Exit" -H "$AUTH" \
  -H "Content-Type: application/json" \
  -d '{"name":"US-Residential-Static-Landing"}'

# 4. 手动触发远程 MRS 规则集热更新（无需等待 24 小时默认周期）
curl -s -X PUT "$API/providers/rules/ai" -H "$AUTH"

# 5. 清空 Fake-IP 缓存映射（修改 fake-ip-filter 后立即清除旧记录）
curl -s -X POST "$API/cache/fakeip/flush" -H "$AUTH"

# 6. 强制断开全部存量连接（切换策略组后确保长连接立即走新出口）
curl -s -X DELETE "$API/connections" -H "$AUTH"
```

### 2. Web 控制面板托管与防 CSRF / DNS Rebinding 安全加固

Mihomo 生态拥有极其成熟的开源纯静态 Web 控制台（如 **Metacubexd** 与 **Zashboard**），只需将打包后的静态文件放入 `external-ui` 目录即可通过浏览器访问 `/ui`。但历史上代理内核控制端口曾多次曝出高危安全利用链——攻击者诱骗用户打开恶意网页，利用浏览器允许向 `127.0.0.1:9090` 发起跨域请求或借助 DNS Rebinding 攻击，在无密码状态下静默修改你的代理配置、植入恶意规则甚至将全量流量劫持至攻击者服务器。

因此，任何生产部署都必须落实以下四项强制安全红线：
1. **强制高强度 `secret`**：绝不允许 `secret` 留空或使用 `123456` 等弱口令，建议使用 `openssl rand -hex 24` 生成高熵密钥。
2. **收紧 `external-controller-cors`**：显式配置 `allow-private-network: false`，并在 `allow-origins` 中仅放行你信任的本地面板源，拒绝任意第三方公网域名发起跨域调用。
3. **禁止将 9090 端口直接暴露公网**：如果需要在远程管理家中软路由或云服务器上的 Mihomo，应将 `external-controller` 死锁在 `127.0.0.1:9090`，通过 **SSH 本地端口转发**（`ssh -L 9090:127.0.0.1:9090 user@server`）或通过内置鉴权的 WireGuard/Tailscale 私有组网接入管理界面。
4. **定期审计 `connections` 连接记录**：通过 Web 面板定期检视异常外联进程与高流量消耗连接，及时发现局域网内被感染设备或失控的后台下载任务。

### 3. 嵌入式 ARM 软路由与低内存设备性能调优矩阵

在 256MB–512MB 内存的 OpenWrt 路由器（如 MT7981 / RK3568 / 树莓派 Zero 2W）上，Go 语言默认的垃圾回收策略（`GOGC=100`，即堆内存翻倍才触发 GC）极易导致内存瞬间冲高并引发系统 OOM 重启。下表给出针对不同硬件档位的精细化调优矩阵：

| 硬件内存档位 | Go 运行时环境变量 | 规则集与 GeoData 策略 | 内核并发与日志参数 | 预期稳态内存占用 |
| :--- | :--- | :--- | :--- | :--- |
| **极低内存嵌入式（256MB RAM）** | `GOGC=30` + `GOMEMLIMIT=64MiB` | **严禁加载 `geosite.dat`**，全部改用精简 `.mrs` 规则集；`geodata-loader: memconservative` | `find-process-mode: off`、`log-level: error`、关闭 `tcp-concurrent` | 22MB – 45MB |
| **主流 ARM 软路由（512MB–1GB RAM）** | `GOGC=50` + `GOMEMLIMIT=150MiB` | 优先使用 `.mrs` 模块化规则集；按需关闭无用的广告超大规则库 | `find-process-mode: off`、`log-level: warning`、`tun.stack: mixed` | 45MB – 90MB |
| **x86 软路由 / Linux 服务器（2GB+ RAM）** | 默认或 `GOMEMLIMIT=512MiB` | `.mrs` 规则集 + `geodata-loader: standard`（以空间换极致查询吞吐） | 开启 `tcp-concurrent: true`、`unified-delay: true`、`auto-redirect: true` | 80MB – 180MB |

此外，在低端 ARM 芯片上若发现千兆宽带跑不满且单核 CPU 跑满 100%，应优先排查两项高耗能因素：一是检查节点是否在使用无硬件加速的复杂加密算法（在无 AES-NI 的老旧 ARM 平台上，`chacha20-poly1305` 的吞吐性能通常显著高于 `aes-256-gcm`）；二是检查是否使用了纯用户态 `gvisor` 协议栈，在 Linux 5.10+ 内核上切换至 `mixed` 并开启 `auto-redirect: true`（利用内核态 nftables 直通 TCP），往往可将 CPU 占用率直接压降一半以上。

### 4. 基于 WebSocket 流式接口的可观测性监控与流量审计

对于长期无人值守运行的 Linux 服务器或家庭旁路由网关，仅靠事后排查日志远远不够。Mihomo 的 External Controller 除常规 REST 端点外，还提供了四个低开销的实时 **WebSocket 流式监控接口**，极易与轻量监控脚本或 Prometheus Exporter 对接：

- **`/traffic`（实时带宽流）**：每秒推送当前全局 `up`（上行字节/秒）与 `down`（下行字节/秒），适合绘制家庭网关实时吞吐曲线并设置异常突发流量告警（例如深夜无人使用时持续出现百兆上行，往往意味着局域网内有设备异常外传或 P2P 客户端失控）。
- **`/memory`（实时内存水位流）**：每秒推送内核当前 `inuse` 与 `oslimit` 内存指标，可用于精准验证 `GOMEMLIMIT` 与 `.mrs` 规则集的减负成效，在软路由触及 OOM 红线前提前触发预警。
- **`/connections`（全量活跃会话快照）**：实时暴露每条活跃连接的源内网 IP、目标主机、Sniff 域名、命中规则与转发链。在家庭多设备环境中，可通过定期抓取该接口统计 `MATCH` 兜底规则的占比——若发现大量国内常见 App 域名落入了 `MATCH` 走代理，即可顺藤摸瓜补全本地规则白名单，大幅节省高价专线流量额度。
- **`/logs?level=warning`（分级日志流）**：按需订阅 `warning` 或 `error` 级事件，第一时间捕获上游订阅拉取失败、TLS 握手超时、规则集下载异常或节点批量宕机告警。

在多台 Linux 主机、软路由与个人工作站协同运维时，推荐采用 **GitOps 模板化 + 密钥分离** 的配置管理范式：将不含任何订阅 Token、落地密码与 `secret` 的通用骨架模板（`config.template.yaml`）纳入私有 Git 仓库进行版本追踪；敏感凭据仅存放在目标宿主机的受保护环境变量文件（如 `/etc/mihomo/.env`，权限严格限定为 `600`）中，每次变更规则或新增 `.mrs` 规则集后，由部署脚本通过 `envsubst` 渲染出最终 `config.yaml`，先执行 `mihomo -t` 语法校验，通过后再调用上文 REST API 的 `PUT /configs?force=true` 完成零中断热重载。这套工程工作流既彻底杜绝了因误传配置文件导致的订阅链接泄露，又让多地节点在数秒内保持规则、DNS 与安全基线的高度一致。

---

## 十一、内核版本通道、供应链验证与深度排障决策树

### 1. Stable 与 Alpha 通道选型及零风险升级回滚流程

MetaCubeX 官方仓库为 Mihomo 维护两条并行发布通道：
- **Release（Stable 稳定版）**：经过社区充分回归测试的里程碑版本，适合家庭主路由、生产服务器与追求“配完忘掉它”的长期稳定运行场景。
- **Prerelease（Alpha 前沿版）**：紧跟主干最新提交，第一时间合入新协议（如最新 TLS 指纹、AnyTLS 优化、新路由语法）与底层 Bug 修复，适合测试环境或明确需要某项新特性的极客用户。

在 Linux 生产环境升级 Mihomo 二进制文件时，切勿直接覆盖运行中的旧文件后听天由命，而应执行标准化“核验 -> 预检 -> 原子替换 -> 回滚兜底”流程：
1. 从官方 `MetaCubeX/mihomo` Releases 下载对应架构压缩包（注意区分 `amd64-v1` / `amd64-v2` / `amd64-v3` CPU 指令集级别，老旧虚拟化 CPU 若误下 `v3` 会直接触发 `Illegal instruction` 报错，不确定时选通用 `compatible` 版本）。
2. 比对官方发布的 `sha256sum` 校验和，确保下载链路未被劫持或文件未损毁。
3. 将新二进制解压为 `/usr/local/bin/mihomo.new` 并先执行 `sudo -u mihomo /usr/local/bin/mihomo.new -t -d /etc/mihomo` 验证现有 `config.yaml` 完全兼容新版本语法。
4. 备份旧版（`cp /usr/local/bin/mihomo /usr/local/bin/mihomo.bak`），原子覆盖后执行 `systemctl restart mihomo` 并观察 30 秒内 `journalctl -u mihomo` 无报错；若异常立即换回 `.bak` 重启恢复。

### 2. 三大基础运营商环境下的协议栈调优实务

在将 Mihomo 部署为家庭旁路由或服务器出口网关时，协议选型必须贴合宿主机所处的国内基础运营商特征：
- **中国电信（163 / CN2）**：电信国际出口晚高峰拥塞特征最明显。若上游仅配备普通直连线路，建议在 Mihomo 中启用 Hysteria2 或 TUIC v5 配合合理限速参数（`up` / `down` 设为实际物理带宽的 80%，避免过度激进发包触发运营商 UDP 丢包惩罚）；若上游配备 CN2 GIA 或专线入口，则优先使用 Shadowsocks 2022 或 VLESS Reality 换取最极致的稳定性与低抖动。
- **中国联通（4837 / 9929）**：联通骨干网对 TCP 友好且直连日美西方向吞吐优异，VLESS + XTLS-Vision / Reality 在联通宽带上往往能跑出极低延迟与满速吞吐；对于跨省 UDP 间歇性限速地区，应在策略组中将 TCP 协议节点设为 `fallback` 兜底。
- **中国移动（CMI）**：移动宽带对非 443 端口的 UDP/QUIC 干扰最为常见，且家庭宽带普遍开启原生 IPv6。在旁路由部署 Mihomo 时，**务必关闭全局或局域网侧不受控的 IPv6 代理透传（或为 IPv6 建立完整的双栈透明代理规则）**，同时在规则顶部部署境外 UDP/443 QUIC 阻断规则，促使局域网内所有手机、平板与电脑浏览器统一回落至标准 TCP/443 TLS 1.3 隧道，彻底解决移动宽带下“视频首帧转圈十秒”的顽疾。

### 3. Mihomo 内核深度排障决策树

当无头 Mihomo 网关或底层内核出现非直观故障时，可按以下排障决策矩阵精准定位（常见基础断连亦可同步对照 [连接失败排查指南](/troubleshooting/connection-failure/) 与 [网络诊断实验室](/lab/)）：

| 故障症状 | 底层机制根因 | 精准诊断命令与修复措施 |
| :--- | :--- | :--- |
| **启动瞬间报错 `Illegal instruction` 退出** | 下载了超出当前 CPU 指令集支持范围的二进制版本（例如老旧 CPU 运行了 `amd64-v3` AVX2 构建）。 | 执行 `lscpu` 查看指令集标志，更换下载官方 `amd64-compatible`（v1）或对应精确架构版本。 |
| **链式代理 `dialer-proxy` 网页正常，但语音/游戏/QUIC 全部失败** | 链式路径中前跳节点与后跳落地节点之间至少有一端未开启 `udp: true`，或中转线路本身丢弃 UDP。 | 检查前跳与后跳两个节点定义均显式包含 `udp: true`，并用 `nc -u` 或 DNS UDP 探测验证逐跳连通性。 |
| **开启透明代理后宿主机 CPU 瞬间飙升至 100% 且全网瘫痪** | 发生了典型的**透明代理路由回环**（Mihomo 自身外联流量被防火墙/路由表重新导入监听端口）。 | 检查 `routing-mark` 与 `nftables` 放行规则是否一致；TUN 模式下确认已开启 `auto-detect-interface: true` 并排除了局域网段。 |
| **开启 `respect-rules: true` 后全部域名解析超时** | 忘记配置 `proxy-server-nameserver`，导致解析机场节点自身域名时也试图走代理，陷入死锁。 | 在 `dns` 区块补齐 `proxy-server-nameserver`（指向国内加密 DoH 如 `https://223.5.5.5/dns-query`）与纯 IP 的 `default-nameserver`。 |
| **软路由运行数日后 Mihomo 进程突然消失（被系统强杀）** | 规则集过大（如加载了全量未压缩规则）且未设置 `GOMEMLIMIT`，触发 Linux OOM Killer。 | 执行 `dmesg \| grep -i oom` 核实；将所有大体积规则集替换为 `.mrs` 二进制格式，并在 systemd 单元中配置 `GOMEMLIMIT` 与 `GOGC=40`。 |
| **局域网手机/主机连入旁路由后，国内 App 打开极慢或提示无网络** | 1. 局域网设备未正确将网关与 DNS 指向旁路由；<br>2. 旁路由未开启 `net.ipv4.ip_forward=1` 或未配置 SNAT 伪装。 | 核验 `sysctl net.ipv4.ip_forward` 返回 `1`；确认 `tun.dns-hijack` 已拦截 `any:53`，并检查局域网设备 DHCP 下发的网关与 DNS 一致性。 |

### 4. Mihomo 无头网关上线前十项终检清单

在将一台新部署的 Linux / 软路由 Mihomo 节点正式投入家庭或团队生产网络前，建议逐项勾核以下十条上线红线：

1. **二进制来源与哈希核验**：确认可执行文件直接下载自 `MetaCubeX/mihomo` 官方 Releases 且 `sha256sum` 校验一致，CPU 指令集架构匹配。
2. **配置语法预检通过**：已使用 `mihomo -t -d /etc/mihomo` 校验无任何 Warning 或 Error，且保留上一版可回滚配置备份。
3. **控制端口最小暴露面**：确认 `external-controller` 绑定 `127.0.0.1`（或受控内网反向代理），已配置高熵 `secret` 与严格 CORS 策略。
4. **最小权限守护进程**：已通过专用低权限用户与 `CAP_NET_ADMIN` 能力集运行 systemd 服务，未以完整 root 裸跑。
5. **DNS 引导闭环校验**：确认 `default-nameserver` 全为纯 IP，`proxy-server-nameserver` 与 `respect-rules: true` 配套完整，杜绝解析死锁。
6. **Fake-IP 白名单完备**：`fake-ip-filter` 已覆盖局域网后缀（`*.lan`/`*.local`）、NTP 对时、STUN 穿透及 Tailscale/ZeroTier 域名。
7. **防环路与 IPv4 转发**：旁路由已开启 `net.ipv4.ip_forward = 1`，TUN `auto-detect-interface` 或 TProxy `routing-mark` 放行已实测无回环。
8. **内存上限硬约束**：大规则集已全面切换为 `.mrs` 二进制格式，且已在 systemd 中配置适配硬件档位的 `GOMEMLIMIT` 与 `MemoryMax`。
9. **链式与 UDP 连通性抽检**：若使用 `dialer-proxy` 纯净落地链，已核验前跳与后跳节点均开启 `udp: true` 且出口 IP 归属与风控属性符合预期。
10. **无泄露闭环实测**：在接入局域网终端上完成出口 IP、DNS 泄露、IPv6 泄漏与断网恢复测试，确认关闭网关后局域网可快速切回主路由兜底。

作为现代 Clash 规则体系的底层基石，Mihomo 已经演进为一套兼具前沿协议栈、二进制规则压缩、多层防污染 DNS 引擎与全功能 REST API 的企业级代理内核。无论是将其藏身于 [Clash Verge Rev](/clients/clash-verge/) 背后服务日常桌面工作流，还是以最小权限 systemd 守护进程的方式镇守 Linux 与 OpenWrt 家庭网关，深入理解其内部管线与运维边界，都能让你在复杂多变的网络环境中始终掌握绝对主动权。
