---
title: "sing-box 深度技术专论：SagerNet 通用代理平台架构、JSON 配置全景、SRS 规则集与版本迁移工程"
updatedAt: "2026-12-05"
readingTime: "约 22 分钟"
---

## 七、SagerNet 通用代理平台架构：为什么 sing-box 不是某一种协议

在现代代理工具生态中，新手最容易陷入的一个概念误区是把 **sing-box** 与 Shadowsocks、VMess、VLESS、Trojan 或 Hysteria2 混为一谈，误以为“sing-box 是一种最新的加密翻墙协议”。在技术本质上，**sing-box 是由 SagerNet 团队使用 Go 语言打造的“通用代理平台（Universal Proxy Platform）”**——它既是一个高性能、低内存占用的跨平台底层代理核心引擎，也是一套覆盖服务端与客户端、桌面与移动端的全栈网络转发框架。

### 7.1 统一内核哲学与全栈数据流拓扑

早期的代理工具生态高度割裂：跑 VLESS 需要 Xray-core，跑 Hysteria2 需要单独的 Hysteria 二进制，跑 TUIC 需要独立 Rust 程序，跑透明代理又要外挂 `tun2socks` 或 `iptables` 脚本。多进程串联不仅导致内存翻倍、序列化开销飙升，还让 DNS 分流与路由规则在不同内核间支离破碎。

sing-box 从零开始用极度现代化的 Go 工程架构重写了所有主流协议栈与网络层接口（`sing-tun`、`sing-dns`、`sing-quic`、`sing-shadowsocks`），实现了**单二进制文件、零外部进程依赖、全协议原生驱动**的统一转发管线：

```text
[入站流量源: 本机应用 / 局域网设备 / 浏览器 / 终端]
        │
        ├──▶ Mixed Inbound (HTTP + SOCKS5 混合监听)
        ├──▶ TUN Inbound (原生 sing-tun: system / gvisor / mixed 虚拟网卡)
        └──▶ TProxy / Redirect Inbound (Linux 软路由内核级透明代理)
        │
        ▼
[路由与动作引擎 (Route Engine + Action Pipeline)]
        ├── 1. 流量嗅探 (action: "sniff") ──▶ 提取 TLS SNI / HTTP Host / QUIC 域名
        ├── 2. DNS 劫持 (action: "hijack-dns") ──▶ 交由内置 sing-dns (DoH/DoT/FakeIP)
        ├── 3. 二进制规则集匹配 (.srs Rule-Sets) ──▶ 毫秒级匹配广告/国内/AI/流媒体
        └── 4. 策略动作分发 (route / reject / resolve)
        │
        ▼
[统一出站驱动与策略组 (Outbounds: selector / urltest)]
        ├── Direct / Block (直连或拒绝)
        ├── TCP/TLS 系: VLESS + Reality / Trojan / VMess / Shadowsocks-2022 / ShadowTLS
        └── UDP/QUIC 系: Hysteria2 / TUIC v5 / WireGuard
```

### 7.2 与 Mihomo（原 Clash.Meta）及 Xray-core 的底层架构定位对比

当前开源代理核心领域形成了 **sing-box**、**[Mihomo（原 Clash.Meta）](/clients/clash-meta/)** 与 **Xray-core** 三足鼎立的格局。三者并非谁彻底淘汰谁，而是在设计哲学、内存表现与生态重心上各有所长：

| 评估维度 | sing-box（SagerNet） | Mihomo（原 Clash.Meta） | Xray-core（XTLS） |
| :--- | :--- | :--- | :--- |
| **核心定位** | 全平台通用代理平台（服务端 + 客户端 + 官方全端 GUI） | Clash YAML 生态的现代继承内核（专注客户端与软路由） | V2Ray 架构的现代演进（VLESS / XTLS / Reality 发源地） |
| **配置文件规范** | 强类型结构化 **JSON**（支持严格校验与格式化） | 声明式 **YAML**（人类可读性极佳，商业机场普及率最高） | 经典 **JSON**（配置粒度极细，历史包袱略重） |
| **规则数据库机制** | 原生高性能二进制 **`.srs` 规则集**（支持远程热更新与内存零冗余） | 支持传统 YAML/Text 及高效二进制 **`.mrs` 规则集** | 经典 `geosite.dat` / `geoip.dat`（完整加载时内存占用偏高） |
| **新协议支持速度** | **第一梯队**：第一时间原生支持 Hysteria2、TUIC v5、ShadowTLS、WireGuard、AnyTLS | **第一梯队**：紧跟社区前沿协议并兼容全套 Clash 订阅 | 聚焦 VLESS Reality / XHTTP 等自身核心创新，不原生内置 Hysteria2/TUIC |
| **TUN 虚拟网卡性能** | **业界标杆**：自研 `sing-tun` 协议栈，已被 [v2rayN](/clients/v2rayn/) 等众多客户端直接采用 | 原生支持良好（底层同样吸收借鉴了现代 TUN 栈设计） | 原生无跨平台 TUN，需依赖外部桥接层 |
| **版本演进风格** | **激进追求架构纯净**：大版本频繁清理废弃字段（存在 Breaking Changes） | **温和向后兼容**：尽量保留旧版 Clash YAML 订阅的长期可用性 | 较为稳健，重大协议扩展向后兼容周期长 |

### 7.3 客户端与服务端一体化：“单二进制、双栈复用”架构优势

与 [Mihomo（原 Clash.Meta）](/clients/clash-meta/) 主要聚焦于客户端与家庭软路由不同，sing-box 从诞生第一天起就定位为**客户端与服务端对等的全栈网络平台**。对于拥有海外 VPS 自建需求的技术团队与个人开发者而言，这一特性带来了极高的运维精简度：

1. **单进程同时监听 TCP 443 与 UDP 443 无端口冲突**：在一台海外服务器上，只需运行一个 `sing-box` 守护进程，即可同时开启监听 **TCP 443 端口的 [VLESS Reality](/protocols/vless/) 入站**（应对移动/电信严苛 UDP 限速环境）以及监听 **UDP 443 端口的 [Hysteria2](/protocols/hysteria2/) 或 [TUIC](/protocols/tuic/) 入站**（应对晚高峰高丢包直连弱网）。由于 TCP 与 UDP 属于传输层相互独立的端口空间，两者可和平共享最不易被企业防火墙拦截的标准 443 端口，且复用同一套日志、统计与路由分流体系。
2. **极简的内嵌自动化证书签发（ACME）**：部署 Trojan、Hysteria2 或 TUIC 服务端时，传统方案往往需要额外安装 Certbot 或 acme.sh 并配置定时续签脚本；而 sing-box 内置了原生 ACME 模块，只需在服务端 `inbounds.tls.acme` 中填写域名与邮箱，内核便会自动完成 Let's Encrypt 证书申请、热重载与到期自动续签，实现真正的“单文件零外部依赖部署”。
3. **跨端协议实现零偏差**：当服务端与客户端均采用同源 SagerNet 代码库实现（例如服务端跑 Linux `sing-box`，手机端跑官方 SFI/SFA 或桌面端跑内置 sing-box 的 [v2rayN](/clients/v2rayn/)）时，彻底消除了不同厂商对同一协议规范理解偏差导致的握手失败或性能退化问题。

---

## 八、sing-box 完整 JSON 配置解剖（1.11+ 现代规范实战）

与 YAML 依赖缩进不同，sing-box 的核心配置文件（通常命名为 `config.json`）采用极其严谨的 JSON Schema 结构。掌握六大顶层模块——`log`、`dns`、`inbounds`、`outbounds`、`route` 与 `experimental`——之间的协作关系，是从“只能套用机场订阅”迈向“自主掌控全平台网络架构”的分水岭。

### 8.1 六大核心模块职责拆解

1. **`log`（日志控制）**：定义日志输出级别（`trace` / `debug` / `info` / `warn` / `error` / `fatal`）与时间戳开关。生产环境推荐 `info` 或 `warn`，排查复杂规则命中或 DNS 泄漏时可临时切换为 `debug`。
2. **`dns`（内置加密 DNS 与防污染引擎）**：负责将国内域名路由至国内 DoH/UDP 服务器、海外域名路由至经由代理出站解析的海外加密 DNS（或 FakeIP），并通过 `strategy: "ipv4_only"` 或 `prefer_ipv4` 控制双栈解析行为。
3. **`inbounds`（入站接管层）**：定义 sing-box 如何接收流量。桌面与 Linux 透明代理通常同时声明一个 `mixed`（HTTP+SOCKS5）本地端口和一个 `tun` 虚拟网卡入站。
4. **`outbounds`（出站节点与策略组）**：在 sing-box 中，所有代理节点（`vless`、`hysteria2`、`tuic`、`trojan` 等）、直连出站（`direct`）以及策略组（`selector` 手动选择、`urltest` 自动测速优选）都平等地定义在 `outbounds` 数组中，通过唯一的 `tag` 字段互相引用。
5. **`route`（路由匹配与动作管线）**：按自上而下的顺序执行流量嗅探、DNS 劫持、广告拒绝与 `.srs` 二进制规则集匹配，并通过 `final` 指定未命中任何规则时的默认兜底出站。
6. **`experimental`（实验性与面板扩展）**：包含两个生产级必备组件——`cache_file`（持久化缓存已下载的远程 `.srs` 规则集与用户手动选中的策略组状态，防止重启后丢失选择）与 `clash_api`（暴露兼容 Clash 生态的 RESTful API，可直接配合 Yacd / Metacubexd Web 面板可视化切换节点与监控实时连接）。

### 8.2 生产级 sing-box 1.11+ 完整 `config.json` 参考模板

下面是一份严格遵循 **sing-box 1.11+ 最新无废弃字段规范** 的完整客户端配置模板（已全面采用 `action` 路由动作与 `.srs` 二进制规则集，并包含 VLESS Reality、Hysteria2、TUIC v5 三类现代出站结构示范）：

```json
{
  "log": {
    "level": "info",
    "timestamp": true
  },
  "dns": {
    "servers": [
      {
        "tag": "dns_remote",
        "address": "https://1.1.1.1/dns-query",
        "detour": "proxy_select"
      },
      {
        "tag": "dns_local",
        "address": "https://223.5.5.5/dns-query",
        "address_resolver": "dns_resolver",
        "detour": "direct"
      },
      {
        "tag": "dns_resolver",
        "address": "223.5.5.5",
        "detour": "direct"
      }
    ],
    "rules": [
      {
        "outbound": "any",
        "server": "dns_resolver"
      },
      {
        "rule_set": ["geosite-cn"],
        "server": "dns_local"
      }
    ],
    "final": "dns_remote",
    "strategy": "ipv4_only"
  },
  "inbounds": [
    {
      "type": "tun",
      "tag": "tun-in",
      "address": ["172.19.0.1/30"],
      "mtu": 9000,
      "auto_route": true,
      "strict_route": true,
      "stack": "mixed"
    },
    {
      "type": "mixed",
      "tag": "mixed-in",
      "listen": "127.0.0.1",
      "listen_port": 7890
    }
  ],
  "outbounds": [
    {
      "type": "selector",
      "tag": "proxy_select",
      "outbounds": ["auto_fast", "node_reality", "node_hy2", "node_tuic", "direct"],
      "default": "auto_fast"
    },
    {
      "type": "urltest",
      "tag": "auto_fast",
      "outbounds": ["node_reality", "node_hy2", "node_tuic"],
      "url": "https://www.gstatic.com/generate_204",
      "interval": "5m",
      "tolerance": 50
    },
    {
      "type": "vless",
      "tag": "node_reality",
      "server": "example-reality.invalid",
      "server_port": 443,
      "uuid": "00000000-0000-0000-0000-000000000000",
      "flow": "xtls-rprx-vision",
      "tls": {
        "enabled": true,
        "server_name": "www.microsoft.com",
        "utls": {
          "enabled": true,
          "fingerprint": "chrome"
        },
        "reality": {
          "enabled": true,
          "public_key": "YOUR_REALITY_PUBLIC_KEY",
          "short_id": "a1b2c3d4"
        }
      }
    },
    {
      "type": "hysteria2",
      "tag": "node_hy2",
      "server": "example-hy2.invalid",
      "server_port": 443,
      "up_mbps": 50,
      "down_mbps": 200,
      "password": "YOUR_HY2_PASSWORD",
      "tls": {
        "enabled": true,
        "server_name": "example-hy2.invalid",
        "alpn": ["h3"]
      }
    },
    {
      "type": "tuic",
      "tag": "node_tuic",
      "server": "example-tuic.invalid",
      "server_port": 443,
      "uuid": "00000000-0000-0000-0000-000000000000",
      "password": "YOUR_TUIC_PASSWORD",
      "congestion_control": "bbr",
      "udp_relay_mode": "native",
      "zero_rtt_handshake": false,
      "tls": {
        "enabled": true,
        "server_name": "example-tuic.invalid",
        "alpn": ["h3"]
      }
    },
    {
      "type": "direct",
      "tag": "direct"
    }
  ],
  "route": {
    "auto_detect_interface": true,
    "final": "proxy_select",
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
        "rule_set": ["geosite-ads"],
        "action": "reject"
      },
      {
        "rule_set": ["geosite-openai"],
        "outbound": "proxy_select"
      },
      {
        "rule_set": ["geosite-cn", "geoip-cn"],
        "outbound": "direct"
      }
    ],
    "rule_set": [
      {
        "tag": "geosite-ads",
        "type": "remote",
        "format": "binary",
        "url": "https://raw.githubusercontent.com/SagerNet/sing-geosite/rule-set/geosite-category-ads-all.srs",
        "download_detour": "proxy_select"
      },
      {
        "tag": "geosite-openai",
        "type": "remote",
        "format": "binary",
        "url": "https://raw.githubusercontent.com/SagerNet/sing-geosite/rule-set/geosite-openai.srs",
        "download_detour": "proxy_select"
      },
      {
        "tag": "geosite-cn",
        "type": "remote",
        "format": "binary",
        "url": "https://raw.githubusercontent.com/SagerNet/sing-geosite/rule-set/geosite-cn.srs",
        "download_detour": "proxy_select"
      },
      {
        "tag": "geoip-cn",
        "type": "remote",
        "format": "binary",
        "url": "https://raw.githubusercontent.com/SagerNet/sing-geoip/rule-set/geoip-cn.srs",
        "download_detour": "proxy_select"
      }
    ]
  },
  "experimental": {
    "cache_file": {
      "enabled": true,
      "path": "cache.db"
    },
    "clash_api": {
      "external_controller": "127.0.0.1:9090",
      "external_ui": "ui",
      "secret": ""
    }
  }
}
```

### 8.3 `.srs` 二进制规则集（Rule-Set）的内存与性能革命

在 sing-box 1.8 之前，客户端通常需要把几十 MB 的全量 `geosite.dat` 和 `geoip.dat` 加载进内存，在 iOS（50MB 内存红线）或低配 OpenWrt 路由器上极易引发 OOM（内存溢出崩溃）。

sing-box 推出的 **`.srs`（sing-box rule-set）二进制规则集**彻底重构了规则分发模式：
- **按需微粒度加载**：不再加载包含几千个冷门分类的巨型单文件，而是只拉取你真正用到的几个轻量级 `.srs` 文件（例如 `geosite-cn.srs`、`geoip-cn.srs`、`geosite-openai.srs`），每个文件通常仅几十 KB 至几百 KB。
- **预编译 Trie / Radix 树结构**：`.srs` 文件在构建阶段就已经编译为紧凑的二进制前缀树，sing-box 启动时几乎零解析开销、内存常驻占用骤降 70% 以上。
- **自定义源规则一键编译**：如果你维护自己的私有公司域名列表，可以编写标准 JSON 源规则文件，利用官方命令行工具直接编译为本地 `.srs` 二进制文件：

```bash
# 将人类可读的源规则 JSON 编译为高性能二进制 .srs 文件
sing-box rule-set compile --output custom-corp.srs custom-corp.json

# 校验完整配置文件语法与版本废弃警告
sing-box check -c /etc/sing-box/config.json
```

### 8.4 FakeIP 深度集成、DNS 防死锁与 `cache_file` 持久化工程

在移动设备（SFI / SFA）或对网页首包延迟极其敏感的桌面透明代理场景下，将 sing-box 的海外解析升级为 **FakeIP 模式**能够进一步消除跨国 DNS 递归等待，并彻底杜绝本地运营商嗅探海外域名解析记录。但 sing-box 的 DNS 引擎极具模块化特征，若配置不当极易触发“DNS 回环死锁”或“重启后浏览器断网”。以下四条工程规范必须严格落实：

1. **严格隔离代理节点自身域名的解析路径（防死锁铁律）**：如果机场节点以域名形式（如 `hk01.example-airport.invalid`）写在 `outbounds` 中，而在 `dns.rules` 中又把默认解析全部交给了走代理的 `dns_remote` 或 `fakeip`，内核就会陷入“想连代理节点必须先解析节点域名，而解析域名又必须先连上代理节点”的致命死锁。因此，必须在 `dns.rules` 的最顶部放置 `{"outbound": "any", "server": "dns_resolver"}`（新版亦可通过 `route.default_domain_resolver` 统一声明），强制所有出站连接自身的服务器域名一律经由国内直连 IP 型 DNS（如 `223.5.5.5`）解析，且**绝对不可将其指向 FakeIP 服务器**。
2. **仅对 A / AAAA 记录返回 FakeIP**：在配置 `fakeip` 规则时，务必附加 `"query_type": ["A", "AAAA"]` 限定条件。如果对 `TXT`、`SRV`、`MX` 或 `HTTPS`（Type 65）等非地址类 DNS 记录强行路由至 FakeIP，会导致部分依赖 SRV/HTTPS 记录的即时通讯软件与苹果推送服务握手异常。
3. **开启 `store_fakeip: true` 持久化映射表**：操作系统与现代浏览器都会在本地缓存 DNS 解析结果（通常持续数分钟至数十分钟）。如果你在 `experimental.cache_file` 中没有开启 `"store_fakeip": true`，那么每次重启 sing-box 进程或重载配置后，内存中原有的 `198.18.x.x <-> 真实域名` 映射表就会瞬间清零——此时浏览器拿着旧的缓存虚拟 IP 继续发包，sing-box 会因为查无此映射而直接丢弃数据包，表现为“重载配置后网页连续卡死几分钟”。开启 `store_fakeip` 将映射表持久化至 `cache.db` 后，即便重启守护进程也能无缝承接存量浏览器会话。
4. **开启 `independent_cache: true` 防止国内外 DNS 缓存串扰**：在 `dns` 顶层开启独立缓存后，不同上游 DNS 服务器维护各自的缓存空间，避免因动态策略切换或某条规则临时调整而命中历史污染记录。

### 8.5 多文件模块化配置（`-C` 目录合并）与订阅转换安全治理

在长期运维 sing-box 配置时，将成百上千行 JSON（涵盖日志、DNS、入站、几十个节点出站、策略组与规则集）全部塞进单一 `config.json` 文件不仅难以阅读，每次更新机场节点时还容易误伤自己精心调校的 DNS 与路由规则。

sing-box 原生支持强大的**多配置文件目录合并启动参数 `-C <config-directory>`**（例如 `sing-box run -C /etc/sing-box/conf.d`）：内核会按字母顺序读取该目录下所有的 `.json` 文件，并自动在内存中将各文件的 `inbounds`、`outbounds`、`route.rules` 等数组与对象智能合并。你可以将配置拆分为极其清晰的四层结构：
- `00-base.json`：仅维护 `log`、`experimental` 与 `inbounds`（本地端口与 TUN 网卡参数）；
- `10-dns.json`：独立维护防污染 DNS 与 FakeIP 规则；
- `20-outbounds.json`：专门存放节点列表与策略组，由自动化脚本或订阅拉取定时覆盖更新，绝不碰其他文件；
- `30-route.json`：长期沉淀你的个人自定义分流与 `.srs` 规则集引用。

此外，当手头的老牌机场暂未原生提供 sing-box 订阅链接时，许多用户习惯把自己的订阅地址直接贴进搜索引擎找到的“免费在线 Clash 转 sing-box 转换站”。这是一个极高风险的安全反模式——**任何订阅链接本质上都是包含你个人账户鉴权 Token 的敏感凭证**，交给陌生第三方后端不仅会导致订阅被盗刷、流量被恶意消耗，黑心转换站甚至可能在生成的 JSON 路由中偷偷植入劫持规则。正确的工程做法是：优先选用原生下发 sing-box 1.11+ 格式的现代机场；若确需转换，务必在自己的本地电脑、NAS 或私有 VPS 上自建开源转换工具（如 Sub-Store 本地实例）完成离线格式转换与规则注入，确保订阅凭证绝不离开可控边界。

---

## 九、版本演进与破坏性变更（Breaking Changes）迁移指南（1.8 → 1.11+）

任何深度使用 sing-box 的工程师或机场运维都必须面对一个客观现实：**SagerNet 团队坚持极高的代码洁癖，拒绝为了向后兼容而长期保留冗余历史设计**。因此，当你从包管理器或 App Store 升级 sing-box 大版本时，旧版 `config.json` 偶尔会直接启动报错。掌握从 `1.8` 到 `1.11+` 的四大里程碑级迁移规则，能让你在 2 分钟内完成任意旧配置升级：

| 变更阶段 | 旧版已废弃/移除写法 | 1.11+ 现代标准写法 | 背后的工程动因与排错关键词 |
| :--- | :--- | :--- | :--- |
| **1.8 → 1.12**<br>Geo 数据库彻底移除 | 在 `route.rules` 中直接写 `"geosite": ["cn"]`、`"geoip": ["cn"]` | 全面迁移至 `route.rule_set` 声明 `.srs` 规则集，并在规则中通过 `"rule_set": ["geosite-cn"]` 引用 | 彻底消除全量 `.db` 加载导致的移动端 OOM；报错关键词：`legacy geoip/geosite is deprecated/removed` |
| **1.10+**<br>TUN 网卡地址字段合并 | 在 `tun` 入站中分写 `"inet4_address": "172.19.0.1/30"` 与 `"inet6_address": "..."` | 统一合并为数组字段 `"address": ["172.19.0.1/30"]`（双栈则在数组内并列写入 IPv4 与 IPv6 CIDR） | 统一 IPv4/IPv6 配置抽象，减少冗余字段；报错关键词：`inet4_address is deprecated` |
| **1.11+**<br>入站嗅探迁移至路由动作 | 在 `inbounds` 内写 `"sniff": true, "sniff_override_destination": true` | 移除入站内的 sniff 字段，在 `route.rules` 顶部新增独立动作规则：`{ "action": "sniff" }` | 将“数据包嗅探”从入站解耦至路由管线，支持针对特定端口或网段按条件触发嗅探 |
| **1.11+**<br>特殊出站迁移至路由动作 | 在 `outbounds` 声明 `type: "dns"` 与 `type: "block"`，并在路由中写 `"outbound": "dns-out"` / `"outbound": "block"` | 删掉 `dns` 与 `block` 出站对象，直接在 `route.rules` 中使用 **`"action": "hijack-dns"`** 与 **`"action": "reject"`** | 澄清语义边界：拦截与 DNS 劫持本质上是路由决策动作，而非真正的网络出站连接 |

> **工程升级铁律**：在 Linux 服务器、软路由或桌面端升级 sing-box 二进制前，**务必先执行 `sing-box check -c config.json`**。sing-box 的校验器会极其精准地打印出所有 `DEPRECATED` 警告行与新语法指引，让你在正式重启服务前就能零停机完成平滑过渡。

### 9.2 升级审计实战：`format` 规范化、`clash_mode` 与多路复用排雷

除了上表列出的四大结构性迁移之外，在实际将旧版 1.8/1.9 配置升级至 1.11+ 的过程中，还有三个高频工程细节容易被忽略：

1. **利用官方 CLI 完成格式化与静态检查**：在修改庞大的 JSON 文件时，多一个尾部逗号或少一个花括号极难肉眼察觉。sing-box 内置了 `sing-box format -w -c config.json` 命令，不仅能自动按标准缩进美化 JSON，还能在第一时间捕获非法语法。配合 Linux 下的 `systemd` 热重载，最佳实践是建立一套两步上线脚本：先运行 `sing-box check -c config.new.json`，确认返回退出码 `0` 且无致命废弃报错后，再覆盖正式配置并重启服务。
2. **明确配置 `clash_mode` 全局/直连切换规则**：如果你配合 Yacd 或 Metacubexd 等 Web 面板使用 sing-box，期望像 [Clash Verge Rev](/clients/clash-verge/) 那样在面板上一键切换 `Rule（规则）`、`Global（全局）`、`Direct（直连）` 三大模式，就必须在 `route.rules` 中显式写入两条前置条件规则：`{"clash_mode": "direct", "outbound": "direct"}` 与 `{"clash_mode": "global", "outbound": "proxy_select"}`。如果不写这两条规则，你在 Web 面板里切换全局或直连模式将不会产生任何实际效果。
3. **审慎评估 `multiplex`（多路复用）与 TCP Brutal**：sing-box 支持极其先进的 `smux`、`yamux` 与 `h2mux` 多路复用框架，甚至支持与服务端协同开启 `brutal` 拥塞控制。但需要牢记：**对于 VLESS + XTLS-Vision + Reality，官方协议栈严禁叠加外部 `multiplex`**（会破坏 Vision 的零拷贝直通优化）；而对于原生基于 QUIC 的 Hysteria2 和 TUIC v5，协议底层本身就已经具备无队头阻塞的原生多路复用能力，同样绝对无需也不应再包裹外层 `multiplex`。只有在纯 Shadowsocks-2022、Trojan 或 VMess 等纯 TCP 隧道上且确认服务端同步开启了 `multiplex` 时，才考虑按需启用。

---

## 十、原生协议深度调优：Hysteria2、TUIC v5 与 VLESS Reality

sing-box 之所以迅速成为新一代商业机场与自建玩家的核心底座，最核心的驱动力在于它对现代抗封锁与弱网加速协议的**原厂级深度实现**。在实际部署中，针对三大主力协议的参数调优与国内三大运营商（电信、联通、移动）的线路特征高度相关：

### 10.1 VLESS + XTLS-Vision + Reality（最稳健的 TCP 伪装主力）

- **技术特性**：[VLESS Reality](/protocols/vless/) 无需自备域名与申请 TLS 证书，直接借用海外大型真实站点（如微软、苹果等支持 TLS 1.3 + X25519 + H2 的高质量目标）的真实证书链完成握手伪装，配合 `xtls-rprx-vision` 流控消除内层 TLS 嵌套特征。
- **sing-box 关键参数**：务必显式开启 `utls.enabled: true` 并配置主流浏览器指纹（如 `chrome` 或 `firefox`），切勿留空暴露 Go 语言标准库 `crypto/tls` 的默认指纹特征；同时确保 `server_name` 与服务端配置的 `dest` 目标域严格一致。
- **运营商适配**：基于标准 TCP 443 端口，**几乎完全免疫移动/电信部分地区对高并发 UDP 的限速 QoS**，在电信 CN2 GIA、联通 9929/4837、移动 CMI 以及 5G 蜂窝网络下均具备最高的全天候稳定性。

### 10.2 Hysteria2（弱网与高丢包直连线路的吞吐怪兽）

- **技术特性**：[Hysteria2](/protocols/hysteria2/) 构建在修改版 QUIC（UDP）之上，采用激进的 **Brutal 拥塞控制算法**——它不像传统 TCP BBR 那样一遇到丢包就大幅退避降速，而是严格按照用户声明的带宽目标持续按速率发包并辅以前向纠错与快速重传，在丢包率高达 10%–20% 的跨洋劣质直连线路上依然能拉满带宽。
- **sing-box 关键参数**：`up_mbps` 与 `down_mbps` 必须**如实填写你的本地物理宽带实际上下行速率**（或略低于实际带宽的 80%）。许多新手误以为把 `down_mbps` 填成 `1000` 就能跑得更快，结果反而超出本地光猫或运营商带宽上限引发灾难性排队拥塞与剧烈丢包，导致速度不升反降！若两端均不填写带宽值，sing-box 会自动回退为标准 BBR 拥塞控制模式。
- **运营商适配**：在联通宽带与未限速的电信宽带上表现极其惊艳；但如果在部分省份的**中国移动家宽或晚高峰严苛 UDP QoS 地区**发现连接几分钟后速率骤降至 1Mbps 以下，说明遭遇了运营商级 UDP 限速，应果断切回 VLESS Reality 或开启端口跳跃（Port Hopping）缓解。

### 10.3 TUIC v5（极低延迟的纯 QUIC 现代协议）

- **技术特性**：[TUIC](/protocols/tuic/) 原生基于标准 QUIC 多路复用设计，支持 **0-RTT 握手**、BBR 拥塞控制以及高效的原生 UDP 转发（`udp_relay_mode: "native"`，避免 UDP over QUIC Stream 带来的队头阻塞），在游戏联机、实时音视频通话与高并发网页加载场景下首包延迟极低。
- **sing-box 关键参数**：建议日常将 `congestion_control` 设为 `bbr`，`udp_relay_mode` 优先选 `native`（若在极少数丢包严重的链路下发现 UDP 语音丢帧，可尝试切为 `quic` 模式换取可靠重传）；出于抗重放安全考量，`zero_rtt_handshake` 默认保持 `false`，仅在追求极致延迟的非敏感流媒体场景按需开启。

### 10.4 链式出站（`detour` 字段）与洁净落地精细化编排

在 sing-box 的统一出站模型中，**几乎每一个出站对象都原生支持一个名为 `detour` 的字段**。它的语义极其简洁却威力无穷：声明当前出站节点不直接经由本地物理网卡拨号，而是将自己的加密连接整体塞入另一个指定 `tag` 的前置代理出站中进行二级转发。

这一设计让“高速中转入口 + 独享洁净落地”的链式架构配置变得前所未有的清晰：
- **核心应用场景**：当你使用支持国内 [BGP](/routes/bgp/) 或 [CN2 GIA](/routes/cn2-gia/) 的高速机场节点作为前置通道（`tag: "airport_hk_transit"`），又拥有一台海外静态住宅 ISP IP 或原生解锁 IP（Native IP）的独享小鸡（`tag: "clean_us_landing"`，用于稳定访问 OpenAI API、Claude、海外金融机构或流媒体解锁）时，只需在 `clean_us_landing` 的 JSON 定义中加上一行 `"detour": "airport_hk_transit"`，并在 `route.rules` 中把 `geosite-openai` 指向 `clean_us_landing` 即可。
- **ShadowTLS v3 + Shadowsocks-2022 经典嵌套**：sing-box 也是原生支持 ShadowTLS v3 伪装的标杆核心。通过将 `shadowsocks`（采用高效抗重放的 `2022-blake3-aes-128-gcm` 加密）出站的 `detour` 指向一个 `shadowtls` 出站，即可让轻量级的 SS-2022 流量完整披上真实第三方大型网站（TLS 1.3）的外壳，兼顾极低加解密 CPU 消耗与极强抗主动探测能力。
- **防配置循环检查**：编排多级 `detour` 时必须保证出站依赖图是有向无环图（DAG），绝不能让 A 的 `detour` 指向 B、同时 B 的 `detour` 又指向 A；且前置与落地节点均建议使用带完整加密的协议，确保中转商仅能看到外层密文而无权窥探落地明文业务。

### 10.5 底层传输调优：MTU、IPv6 双栈防泄漏与弱网连接保活

即便选用了最先进的 VLESS Reality 或 Hysteria2 协议，如果忽略了三层 IP 分片（MTU）与双栈 IPv6 策略调优，依然可能在部分宽带 PPPoE 拨号、5G 蜂窝网络或跨国企业专线上遭遇“测速飞快但打开大网页卡死”的隐蔽故障：

- **`tun.mtu` 的平台化取值策略**：在桌面 Linux/macOS 环境下，sing-box 的虚拟网卡默认可将 `mtu` 设为 `9000`（巨帧），以减少本地内核与用户态之间的系统调用频次、显著提升本地转发吞吐；但在 **iOS / Android 移动端（SFI / SFA）** 或叠加了 WireGuard/PPPoE 嵌套封装的复杂网络环境中，过大的 MTU 容易引发路径最大传输单元发现（PMTUD）黑洞，导致小包（Ping、DNS）畅通但大包（HTTPS 证书链、图片加载）完全卡死。移动端与 PPPoE 嵌套场景建议将 `mtu` 保守设定为 `1500` 或 `1280`–`1400`。
- **IPv6 防泄漏与 `domain_strategy` 精准治理**：国内三大运营商宽带与 5G 均已普及 IPv6，但大量海外商业落地节点仍以纯 IPv4 出口为主。在 `dns` 全局或具体 `outbounds` 中合理配置 `"strategy": "ipv4_only"`（或 `"prefer_ipv4"`），同时在 `tun` 入站中仅配置 IPv4 地址（不强行接管无出口能力的 IPv6 路由，或在规则中明确拦截无法代理的海外 IPv6 解析），可以彻底避免“手机 5G 先等 10 秒 IPv6 超时再回退 IPv4”以及“流媒体平台通过本地国内 IPv6 识破代理位置”的两大顽疾。
- **慎用实验性 TCP 加速开关**：sing-box 的通用拨号字段提供了 `tcp_fast_open`（TFO）与 `tcp_multi_path`（MPTCP）选项。需要警惕的是，部分国内运营商中间路由设备与老旧家用路由器对 TFO/MPTCP 扩展 TCP 头部存在兼容性缺陷，强行开启往往会直接导致 SYN 握手包被中间防火墙静默丢弃。除非你明确确认端到端全链路及本地路由器均完整支持，否则生产配置中应保持这两项默认关闭，将可靠性置于首位。

---

## 十一、全平台部署实战：官方 SFI / SFA / SFM 客户端 vs Linux `systemd` 守护进程

与其他开源核心“只做命令行内核、GUI 全靠第三方社区”不同，SagerNet 团队亲自维护了全平台官方图形客户端与标准 Linux 系统服务包，实现了从手机、Mac 到 Linux 服务器与软路由的无缝贯通。

### 11.1 官方图形客户端矩阵（SFI / SFA / SFM）部署要点

| 官方客户端简称 | 目标平台 | 获取渠道 | 核心特性与使用注意事项 |
| :--- | :--- | :--- | :--- |
| **SFI**（sing-box for iOS / tvOS） | iPhone / iPad / Apple TV | 非国区 App Store 搜索官方免费应用 **`sing-box VT`** | **完全开源免费**！原生兼容 Apple Silicon、支持 Apple TV，且依靠 `.srs` 规则集轻松守住 iOS 50MB `NEPacketTunnelProvider` 内存红线；需从机场获取原生 sing-box 远程配置链接导入 |
| **SFA**（sing-box for Android） | Android 手机 / 平板 | GitHub `SagerNet/sing-box` Releases 下载 `SFA-x.x.x-universal.apk` 或 `arm64-v8a` | 界面遵循 Material You 极简美学，支持远程配置自动更新、分应用包含/排除、以及与桌面端 100% 一致的 JSON 配置 |
| **SFM**（sing-box for macOS） | macOS（Apple Silicon / Intel） | 外区 App Store 搜索 `sing-box VT` 或 GitHub Releases 独立签名版 | 原生 SwiftUI 构建，通过系统扩展（System Extension）提供极致低功耗的 macOS 虚拟网卡 TUN 接管，支持一键切换 Profiles 与查看 Dashboard |

> **选型提醒**：官方 SFI / SFA / SFM 刻意保持了极简的工具定位——它们不支持直接把一条裸的 `vless://` 二维码扫进去就自动帮你生成全套分流规则，而是要求导入**完整的 sing-box JSON 配置文件（Remote Profile）**。如果你手头的商业机场已经原生提供“sing-box 订阅链接”，SFI/SFA/SFM 的体验堪称丝滑；如果机场只提供通用 Base64 订阅或你习惯像列表一样点选单个自建节点，桌面端使用内置 sing-box 核心的 [v2rayN](/clients/v2rayn/)、安卓端使用 [v2rayNG](/clients/v2rayng/) 会更顺手。

### 11.2 Linux 桌面与服务器 `systemd` 透明代理守护进程部署实战

对于 Linux 开发者（Ubuntu / Debian / Arch / Fedora）或内网编译构建机而言，直接将 sing-box 作为 `systemd` 系统守护进程配合 `tun` 入站运行，是目前最优雅、零 GUI 依赖、彻底接管终端/Docker/Git/APT/Curl 全流量的终极方案。

**第一步：通过官方仓库或二进制安装并核验版本**
```bash
# 查看已安装版本及编译包含的功能标签（确保包含 with_gvisor,with_utls,with_reality_server 等）
sing-box version
```

**第二步：放置配置并执行严格语法检查**
将前文 8.2 节的 `config.json` 存入 `/etc/sing-box/config.json`，并赋予最小权限（仅 root 可读写，防止本机其他普通用户读取代理密钥）：
```bash
sudo mkdir -p /etc/sing-box /var/lib/sing-box
sudo chmod 600 /etc/sing-box/config.json
sudo sing-box check -c /etc/sing-box/config.json
```

**第三步：编写生产级 `systemd` 服务单元文件（`/etc/systemd/system/sing-box.service`）**
```ini
[Unit]
Description=sing-box Universal Proxy Service
Documentation=https://sing-box.sagernet.org
After=network-online.target nss-lookup.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/var/lib/sing-box
CapabilityBoundingSet=CAP_NET_ADMIN CAP_NET_BIND_SERVICE CAP_NET_RAW
AmbientCapabilities=CAP_NET_ADMIN CAP_NET_BIND_SERVICE CAP_NET_RAW
ExecStart=/usr/bin/sing-box run -c /etc/sing-box/config.json
ExecReload=/bin/kill -HUP $MAINPID
Restart=on-failure
RestartSec=10s
LimitNOFILE=infinity

[Install]
WantedBy=multi-user.target
```

**第四步：启用服务并实时审计运行日志**
```bash
# 重载 systemd 配置、设为开机自启并立即启动
sudo systemctl daemon-reload
sudo systemctl enable --now sing-box

# 实时追踪核心启动状态、规则集下载进度与连接分流日志
sudo journalctl -u sing-box -f --no-pager
```

上述 `systemd` 配置中，`LimitNOFILE=infinity` 放宽了单进程最大文件描述符限制，彻底避免了高并发下载或 Docker 并发拉取镜像时触发 `too many open files` 报错；`CapabilityBoundingSet` 则精确授予了创建虚拟网卡所需的 `CAP_NET_ADMIN` 能力。同时，由于 `WorkingDirectory` 指向 `/var/lib/sing-box`，远程 `.srs` 规则集缓存 `cache.db` 会持久化存储在该目录下，即便下次离线重启也能秒级恢复路由表。

### 11.3 Linux 软路由与透明代理：TUN vs `auto_redirect`（nftables）架构抉择

在家庭 OpenWrt 软路由或 Linux 网关主机上部署 sing-box 为全屋设备提供透明代理时，工程师面临两种底层内核截获路径的抉择：

1. **纯 TUN 虚拟网卡模式（`auto_route: true`）**：sing-box 创建三层虚拟网卡并接管全机及转发流量。其最大优点是跨内核兼容性极好、TCP/UDP 统一处理、配置极其简单；缺点是在千兆宽带满速转发时，所有数据包都必须经历内核态与用户态之间的三次拷贝，在低算力 ARM 路由器上 CPU 占用相对偏高。
2. **现代 `auto_redirect` 内核直通模式（sing-box 1.10+）**：针对 Linux 5.10+ 且启用了 `nftables` 的系统（包括新版 OpenWrt 23.05+/24.10+），只需在 `tun` 入站中同时开启 `"auto_route": true` 与 **`"auto_redirect": true`**，sing-box 便会自动向 Linux 内核动态注入优化的 `nftables` 重定向规则，将 TCP 流量绕过用户态 TUN 协议栈直接送入高性能 `redirect` 套接字转发，而将 UDP 流量继续由 `tun` 稳健接管。相比传统手工编写晦涩难懂的 `iptables TProxy` 脚本，`auto_redirect` 既大幅降低了千兆跑满时的 CPU 占用率，又能在进程退出时自动清理全部防火墙钩子，彻底杜绝异常退出导致全屋断网的隐患。
3. **Docker 宿主机网络隔离注意事项**：如果在运行 Docker 容器的 Linux 开发机上启用了 `sing-box` TUN 透明代理，默认情况下 Docker 网桥（如 `172.17.0.0/16`）的流量可能会被 `strict_route` 干扰导致容器间互访失败或无法连接宿主机端口。务必在 `tun` 入站的 `route_exclude_address` 中排除 Docker 虚拟网桥段，或在 `route.rules` 前部放行 `ip_is_private: true -> direct`。

---

## 十二、sing-box 生态选型决策矩阵与高频故障排查树

随着越来越多的商业机场原生提供 sing-box 订阅，以及 OpenWrt 软路由生态（如 HomeProxy、Nikki 等）全面拥抱现代内核，用户在 **sing-box**、**[Clash Verge Rev](/clients/clash-verge/)** 与 **[v2rayN](/clients/v2rayn/)** 之间究竟该如何站队？

### 12.1 跨平台生态组合推荐矩阵

- **Linux 开发者 / 服务器 / 极客软路由玩家**：首选原生 **sing-box CLI + `systemd` + TUN/TProxy**，内存占用最低、配置可完全纳入 Git/Ansible 自动化版本管理，配合 Web 面板（Metacubexd）实现零桌面负担的可视化监控。
- **苹果全家桶（追求完全免费开源）**：iPhone / iPad / Apple TV / macOS 统一使用官方免费的 **SFI / SFM（`sing-box VT`）**，搭配支持原生 sing-box 订阅的现代机场，零软件购买费用即可享受媲美商业软件的原生级体验。
- **Windows 日常办公与多协议混用**：Windows 端 sing-box 官方暂未推出原生 GUI，日常强烈推荐通过 **[v2rayN](/clients/v2rayn/)**（直接调用内置 sing-box 内核跑 TUN 与 Hysteria2/TUIC）或 **[Clash Verge Rev](/clients/clash-verge/)**（面向 Clash YAML 订阅生态）来获得最完善的桌面交互体验。
- **策略组切换防断流调优（`interrupt_exist_connections`）**：在定义 `selector` 与 `urltest` 策略组时，sing-box 提供了 `interrupt_exist_connections` 布尔参数。将其设为 `false`（默认推荐）时，手动切换或自动优选新节点仅对新建立的连接生效，不会粗暴踢断当前正在运行的 SSH 终端会话、大文件传输或在线语音会议；只有当你明确希望在切换节点后立刻重置所有存量长连接（例如排查某个已被封禁的死节点残留会话）时，才将其设为 `true`。

### 12.2 sing-box 高频故障排查树（Troubleshooting Tree）

1. **现象：升级 sing-box 后服务直接启动失败，`journalctl` 或日志提示 `decode config: json: unknown field ...`**
   - **成因**：绝大多数情况下是遇到了大版本 Breaking Change（例如旧配置文件仍在使用已移除的 `geosite`、`inet4_address`、入站 `sniff` 或 `dns`/`block` 出站）。
   - **解法**：在终端运行 `sing-box check -c config.json` 定位具体行号，对照本文第九节的迁移对照表替换为 `1.11+` 标准语法，或前往机场后台刷新最新的 sing-box 适配订阅链接。

2. **现象：首次启动 sing-box 时一直卡在 `download rule-set` 报错超时，导致所有规则不生效**
   - **成因**：远程 `.srs` 规则集通常托管在 GitHub Raw 域名下，如果 `rule_set` 中的 `download_detour` 误填了 `direct`，在本地直连 GitHub 不通时就会陷入死锁；或者 `download_detour` 指向了代理节点，但代理节点的域名本身尚未配置可用的国内 `address_resolver` 解析，导致代理节点自己都连不上。
   - **解法**：务必在 `dns.servers` 中为域名型代理节点配置直连的底层 `dns_resolver`（如 `223.5.5.5`），并在 `dns.rules` 顶部写入 `{"outbound": "any", "server": "dns_resolver"}` 确保代理节点服务器域名优先由国内直连 DNS 解析，同时将 `rule_set` 的 `download_detour` 指向有效代理策略组。

3. **现象：Linux 开启 sing-box TUN 模式后，SSH 远程连入该服务器突然断开或局域网无法访问宿主机服务**
   - **成因**：开启了 `strict_route: true` 且未在 `route.rules` 中优先放行私有网段，导致原本从物理网卡进来的局域网入站回包被错误地吸入了 `tun-in` 虚拟网卡，引发非对称路由丢包。
   - **解法**：确保 `route.rules` 前部包含 `{"ip_is_private": true, "outbound": "direct"}`，并在服务器存在远程 SSH 管理需求时，在 `tun` 入站中添加 `route_exclude_address` 排除宿主机所在局域网管理网段（如 `"192.168.1.0/24"`）。

4. **现象：开启 sing-box 后，国内网站打开速度正常，但海外网站延迟偏高或部分流媒体提示地区不符**
   - **排查**：检查 `dns.rules` 是否错误地将 `final` 指向了国内 DNS（`dns_local`），导致海外域名在本地被污染或分配到错误地区的 CDN；正确的配置应当是 `geosite-cn` 走 `dns_local`，`final` 兜底走经由代理隧道解析的 `dns_remote`。同时排查所用出口节点是否具备目标平台要求的原生 IP 属性。

### 12.3 生产环境安全基线、编译标签核验与 `clash_api` 防护

由于 sing-box 广泛运行在拥有 `CAP_NET_ADMIN` 高权限的 Linux 服务器、开发机与家庭软路由上，部署时必须严格遵循最小暴露面原则：

1. **严禁无密码将 `clash_api` 监听在 `0.0.0.0`**：在 `experimental.clash_api` 中，默认应始终将 `external_controller` 绑定到仅限本机访问的 `127.0.0.1:9090`。如果确实需要在家庭局域网内通过手机浏览器访问软路由上的 Web 面板，必须将监听地址限制在可信内网网段并设置高强度随机 **`secret`** 鉴权密钥，且严禁在主路由器防火墙上将 `9090` 端口映射到公网——公网裸奔的无密码控制面板会直接泄露全部节点连接记录并允许攻击者任意篡改代理路由。
2. **核验二进制编译特性标签（Build Tags）**：部分 Linux 发行版第三方软件源或精简路由器固件自带的 `sing-box` 二进制可能为了压缩体积而裁剪掉了关键 Go 编译标签（例如缺少 `with_quic` 会导致 Hysteria2 / TUIC 无法启动，缺少 `with_utls` 会导致 VLESS Reality 报错，缺少 `with_gvisor` 会导致 `mixed`/`gvisor` TUN 栈失败）。部署前务必运行 `sing-box version` 核对 `Tags:` 行，确保包含 `with_gvisor,with_quic,with_utls,with_clash_api` 等必备组件，优先使用 SagerNet 官方 GitHub Releases 发布的完整构建包。
3. **保护远程配置 URL 与本地 JSON 权限**：无论是在 SFI / SFA 移动端还是 Linux `/etc/sing-box/config.json` 中，配置文件均包含节点密码、UUID、Reality 私钥/公钥或机场鉴权链接。Linux 下务必设置 `chmod 600` 防止同机低权限进程读取；向社区求助排错时，必须先将 `server`、`uuid`、`password`、`public_key` 与远程订阅 URL 全部脱敏替换后再贴出配置片段。

### 12.4 规则集审计（`decompile`）与离线容灾治理

二进制 `.srs` 规则集虽然带来了极致的加载速度与内存压缩，但因为肉眼无法直接阅读二进制内容，安全敏感型团队往往担心远程规则集被投毒或引入非预期域名分流。sing-box 官方 CLI 提供了完整的反向审计与离线容灾工具链：
- **二进制规则集反编译审计**：只需执行 `sing-box rule-set decompile suspicious.srs --output audit.json`，即可在瞬间将任意第三方 `.srs` 二进制文件完整还原为人类可读的标准源规则 JSON，逐行审查其中包含的域名、IP-CIDR 与进程规则，彻底消除二进制黑盒隐患。
- **远程更新周期与离线容灾策略**：在 `route.rule_set` 中为每个远程规则集显式配置合理的 `"update_interval": "24h"`（默认 1 天），并配合 `experimental.cache_file.enabled: true` 持久化缓存。当你的服务器或路由器处于断网重启或 GitHub Raw 临时不可达状态时，sing-box 会自动从本地 `cache.db` 加载上一次成功缓存的 `.srs` 规则表并照常启动转发，不会因为远程拉取失败而陷入启动阻塞；对于极其严苛的企业内网或生产构建机环境，更可以直接将编译审计好的 `.srs` 文件以 `"type": "local"` 方式存放在 `/etc/sing-box/rules/` 目录中，实现 100% 离线零外部依赖的可复现部署。

> **编辑部建议**：**sing-box** 代表了下一代代理基础设施的清晰演进方向——强类型 JSON 规范、极度轻量的 `.srs` 二进制规则集、全协议原生融合与官方跨平台覆盖。尽管它的高频架构迭代对配置维护提出了一定的版本跟进要求，但只要掌握其六大核心模块与 `sing-box check` 校验工作流，你就能在几乎任何操作系统与硬件平台上，构建出性能顶尖且极其纯净的现代网络代理底座。
