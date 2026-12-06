---
title: "Stash 深度技术专论：Clash YAML 覆写引擎、Apple TV 网关架构与苹果全生态协同"
updatedAt: "2026-12-05"
readingTime: "约 22 分钟"
---

## 七、Stash 底层架构与 Clash 规则生态的深度融合

在苹果生态的代理工具版图中，Stash 的核心技术定位非常清晰：它是面向 iOS、iPadOS、macOS 与 tvOS 的原生商业客户端，以深度兼容 Clash YAML 配置体系为核心设计哲学。要理解 Stash 为什么能在苹果设备上流畅运行动辄数万条规则的订阅文件，首先需要剖析苹果系统的底层网络沙盒限制与 Stash 的转发架构。

### 7.1 iOS Network Extension 内存红线与内核优化

在 iOS 与 tvOS 系统中，第三方代理客户端无法像桌面操作系统那样自由创建全局路由进程，必须通过苹果官方提供的 `NetworkExtension` 框架中的 `NEPacketTunnelProvider` 扩展来接管虚拟网卡（UTUN）数据包。苹果对这一系统扩展施加了极其严苛的资源限制——长期以来，iOS 端 Packet Tunnel 扩展的硬性内存上限仅为 50MB 左右（早期系统版本甚至低至 15MB）。一旦代理内核因为加载过大的 GeoIP 数据库、海量正则规则或高并发连接表导致内存越界，系统内核（Jetsam）会立即强杀网络扩展进程，表现为手机顶部 VPN 图标突然消失、网页加载中断。

原版桌面端 Clash（已于 2023 年 11 月归档停更）及其活跃继承内核 [Mihomo（原 Clash.Meta）](/clients/clash-meta/) 在桌面与软路由环境下可以轻松占用 100MB 以上的常驻内存。Stash 团队针对苹果平台重写并裁剪了规则匹配引擎与内存池管理机制，在保持与 Clash YAML 高度语义兼容的同时，采用惰性加载（Lazy Loading）、Trie 前缀树压缩域名规则与连接对象复用技术，将常规数万条规则下的后台内存控制在安全水位线以内。这也是为什么同样一份包含庞大 `RULE-SET` 的商业机场 Clash 订阅，在 Stash 上能够长时间后台稳定驻留而不频繁掉线的底层原因。

### 7.2 Fake-IP 与 Redir-Host 的数据包接管路径

当 Stash 在 iPhone 或 Mac 上启动接管流量时，DNS 解析模式的选择直接决定了首包延迟（TTFB）、规则命中精度以及局域网兼容性。Stash 完整继承了 Clash 生态的 `fake-ip` 与 `redir-host` 双引擎机制，其中 `fake-ip` 为默认推荐模式：

```text
[应用程序发起请求: api.openai.com]
        │
        ▼ (1) 触发系统 DNS 查询 (UDP 53)
[Stash 内置 DNS 服务器]
        │
        ├─▶ 若命中 fake-ip-filter (如 ntp.org / 局域网域名 / 银行域名)
        │       └─▶ 直接向真实上游 DNS (DoH/DoT) 请求真实 IP 返回
        │
        └─▶ 未命中过滤表 (默认路径)
                └─▶ 立即返回保留网段虚拟 IP (198.18.0.1/16)，耗时 < 1ms
                    并在内存建立映射表: 198.18.0.42 <-> api.openai.com
        │
        ▼ (2) 应用程序向 198.18.0.42:443 发起 TCP/UDP 连接
[苹果系统 UTUN 虚拟网卡 -> Stash NEPacketTunnelProvider]
        │
        ▼ (3) Stash 根据目标 IP 反查映射表，还原出域名 api.openai.com
[规则匹配引擎 (DOMAIN / DOMAIN-SUFFIX / RULE-SET / GEOIP)]
        │
        ├─▶ 命中 DIRECT 规则 -> 此时才使用本地真实 DNS 解析并直连出口
        └─▶ 命中 PROXY 规则  -> 直接将域名封装进代理协议发往远端节点，由远端完成 DNS 解析
```

从上述数据流可以看出，`fake-ip` 模式在跨国网络环境中具备两大决定性优势：第一，本地客户端无需等待海外域名在本地经历漫长且容易被污染的 DNS 递归查询，应用在不到 1 毫秒内即可拿到虚拟 IP 并发起 TCP 握手，显著降低页面首屏加载延迟；第二，对于所有命中代理策略的域名，本地根本不发出明文 DNS 请求，而是直接将域名字符串通过 [VLESS](/protocols/vless/)、[Trojan](/protocols/trojan/) 或 [Hysteria2](/protocols/hysteria2/) 等加密隧道交付给远端代理节点解析，从根源上消除了本地运营商 DNS 污染与 CDN 调度偏差（例如远端日本节点解析出日本本地最优 CDN 节点，而非国内运营商返回的欧美冷门节点）。

### 7.3 Stash 与 Mihomo（Clash.Meta）规范的兼容边界

虽然 Stash 被广泛称为“苹果端 Clash”，但它并非直接套壳开源的 Mihomo 二进制文件，而是独立实现的商业引擎。因此，用户在复用机场 Clash 订阅或从桌面端 [Clash Verge Rev](/clients/clash-verge/) 迁移配置时，必须清晰掌握两者在 YAML 字段上的兼容边界：

| 技术维度 | Mihomo（Clash.Meta）内核 | Stash 引擎（iOS / macOS / tvOS） | 跨端迁移注意事项 |
| :--- | :--- | :--- | :--- |
| **基础协议栈** | SS / SS-2022 / VMess / VLESS / Trojan / Hysteria2 / TUIC / WireGuard | 全面支持上述主流协议与传输层（WS / gRPC / HTTPUpgrade） | 极少数极客实验性协议（如部分小众伪装扩展）Mihomo 通常率先上线，Stash 随商业版本迭代跟进 |
| **配置覆写机制** | 依赖 GUI 前端提供的 Merge / JavaScript Script（如 Clash Verge Rev） | 原生内置声明式 `Override`（`.stoverride`）体系 | 桌面端 JS 覆写脚本不能直接导入 Stash，需改写为 Stash 声明式 YAML 覆写格式 |
| **规则集格式** | 支持经典 YAML、Text 及高效二进制 `.mrs` 格式 | 支持 `classical` / `domain` / `ipcidr` 远程规则集与内建 `RULE-SET` | 若机场配置强依赖 Mihomo 专属 `.mrs` 二进制规则，需确认 Stash 当前版本兼容度或回退至标准规则集 |
| **HTTP 调试能力** | 不内置 MITM 与 HTTP Body 重写脚本引擎 | 原生内置 HTTP Engine、Rewrite、MITM 与 JS 脚本执行环境 | 涉及去广告重写、响应体修改、Tile 面板等功能属于 Stash 独有扩展 |
| **系统级接管** | 桌面端支持系统代理与 TUN 虚拟网卡 | iOS/tvOS 强制 NEPacketTunnel；macOS 支持系统代理与 Enhanced Mode（虚拟网卡） | 同一份订阅在 macOS 端可关闭部分仅面向移动端的省电策略 |

---

## 八、Clash YAML 覆写（Override）语法与高阶配置工程

使用商业机场订阅时，新手最容易犯的工程错误是“直接打开下载好的远程 YAML 文件，手动在里面增删分流规则或修改 DNS”。这种做法存在致命缺陷：只要你下次点击“更新订阅”以拉取机场新增或更换的节点，远程服务器下发的新 YAML 文件就会瞬间覆盖掉你所有的本地修改。

Stash 提供的**覆写（Override，文件后缀通常为 `.stoverride`）**机制正是为了彻底解决“订阅动态更新”与“个人策略持久化”之间的矛盾。它类似于前端工程中的配置补丁（Patch）或 Kubernetes 中的 Kustomize 思想：底层订阅文件只负责提供节点列表（`proxies`）和基础架构，你的个性化分流、自定义策略组、DNS 调优、MITM 规则全部独立存放在一个或多个覆写模块中；每次启动核心或更新订阅时，Stash 会自动在内存中按顺序将覆写规则合并到主配置之上。

### 8.1 Override 的加载顺序与合并逻辑

在 Stash 的配置引擎中，当多个覆写文件同时开启时，它们遵循“自上而下依次应用”的管线原则。理解其数据结构的合并规则至关重要：

1. **标量字段（Scalar）**：如 `mode`、`log-level`、`ipv6` 等单值配置，覆写文件中的值会直接覆盖主配置中的同名字段。
2. **映射字典（Map / Object）**：如 `dns`、`rule-providers`、`http` 等嵌套对象，Stash 默认执行深度合并（Deep Merge）。例如覆写中只修改了 `dns.nameserver`，主配置里原有的 `dns.fake-ip-range` 会被完整保留。
3. **列表数组（Sequence / Array）**：对于 `rules`（分流规则）和 `proxy-groups`（策略组）这类对先后顺序高度敏感的数组，如果直接覆盖会导致原订阅规则全部丢失。因此 Stash 引入了专属的**数组操作符语法**：
   - 在规则列表前插入（最高优先级）：将需要优先匹配的规则写在覆写的 `rules:` 顶层，Stash 默认采用 **Prepend（前置插入）** 策略，确保你的自定义直连或指定地区规则在机场默认规则之前被命中。
   - 若需针对特定策略组追加节点或修改测速参数，可使用 Stash 的条件覆写与 `proxy-groups` 合并声明。

### 8.2 生产级 Stash 覆写（`.stoverride`）完整实战模板

下面是一份经过工程化组织的 Stash 覆写模板。它解决了国内用户最常见的四大痛点：为 AI 工具（OpenAI / Claude / Gemini）单独建立可手动锁定洁净节点的策略组、防止国内金融与局域网服务走 `fake-ip` 导致异常、引入远程规则集实现自动维护、以及屏蔽常见 HTTP/3（QUIC）在弱网下的代理断流问题：

```yaml
name: "核心分流与 AI 策略增强覆写"
desc: "前置注入 AI 独立策略组、优化国内 DNS 与 Fake-IP 过滤表、拦截部分异常 QUIC 流量"
category: "规则优化"

# 1. 基础网络参数调优
ipv6: false
allow-lan: false

# 2. DNS 深度合并与防污染配置
dns:
  enable: true
  enhanced-mode: fake-ip
  fake-ip-range: 198.18.0.1/16
  # 仅对国内直连域名生效的快速 DNS
  default-nameserver:
    - 223.5.5.5
    - 119.29.29.29
  nameserver:
    - https://doh.pub/dns-query
    - https://dns.alidns.com/dns-query
  # 关键：防止网银、Apple 推送、局域网设备与时间同步服务被 Fake-IP 干扰
  fake-ip-filter:
    - "*.lan"
    - "*.local"
    - "localhost.ptlogin2.qq.com"
    - "time.*.com"
    - "ntp.*.com"
    - "+.stun.*.*"
    - "+.push.apple.com"
    - "*.msftconnecttest.com"
    - "*.msftncsi.com"
    - "dns.msftncsi.com"

# 3. 远程规则集（Rule Providers）声明，定时自动热更新
rule-providers:
  ai-services:
    type: http
    behavior: classical
    url: "https://raw.githubusercontent.com/blackmatrix7/ios_rule_script/master/rule/Clash/OpenAI/OpenAI.yaml"
    interval: 86400
  apple-cn:
    type: http
    behavior: classical
    url: "https://raw.githubusercontent.com/blackmatrix7/ios_rule_script/master/rule/Clash/Apple/Apple_Classical.yaml"
    interval: 86400

# 4. 策略组扩展：按正则筛选机场订阅中的美/日/新节点，供 AI 服务专用
proxy-groups:
  - name: "AI 专用通道"
    type: select
    # 通过 include-all 与正则动态过滤，不硬编码具体节点名，彻底解耦机场改名风险
    include-all: true
    filter: "(?i)(美国|US|日本|JP|狮城|新加坡|SG|台湾|TW)"
    proxies:
      - "AI 自动优选"
      - DIRECT

  - name: "AI 自动优选"
    type: url-test
    include-all: true
    filter: "(?i)(美国|US|日本|JP|新加坡|SG)"
    url: "http://www.gstatic.com/generate_204"
    interval: 300
    tolerance: 50

# 5. 前置注入规则（优先级高于原订阅内置规则）
rules:
  # 局域网与私有地址强制直连
  - IP-CIDR,192.168.0.0/16,DIRECT,no-resolve
  - IP-CIDR,10.0.0.0/8,DIRECT,no-resolve
  - IP-CIDR,172.16.0.0/12,DIRECT,no-resolve

  # 针对部分 UDP/QUIC 易断流的海外视频服务，屏蔽 443 UDP 促使其回落至稳定 TCP
  - AND,((NETWORK,UDP),(DST-PORT,443),(DOMAIN-SUFFIX,googlevideo.com)),REJECT

  # AI 域名精确分流至独立策略组
  - DOMAIN-SUFFIX,openai.com,AI 专用通道
  - DOMAIN-SUFFIX,chatgpt.com,AI 专用通道
  - DOMAIN-SUFFIX,anthropic.com,AI 专用通道
  - DOMAIN-SUFFIX,claude.ai,AI 专用通道
  - DOMAIN-SUFFIX,generativelanguage.googleapis.com,AI 专用通道
  - RULE-SET,ai-services,AI 专用通道

  # Apple 国内服务直连优化，避免 App Store 下载耗费海外节点流量
  - RULE-SET,apple-cn,DIRECT
```

### 8.3 编写覆写时的四大常见工程陷阱

在实际排错中，超过七成的“规则失效”并非客户端存在 Bug，而是覆写语法或策略逻辑存在隐患：

1. **YAML 缩进与 Tab 字符混用**：YAML 规范严格禁止使用 Tab 制表符作为缩进，必须统一使用 2 个空格。在手机端编辑文本时，输入法自动将半角引号转为全角弯引号（`“”`）或连字符转为长破折号（`—`），都会导致解析器直接跳过整个覆写模块。建议在电脑端使用 VS Code 校验 YAML 语法后，再通过 iCloud 同步至手机。
2. **忽略 `no-resolve` 引发的 DNS 泄漏与延迟暴增**：在编写 `IP-CIDR` 或 `GEOIP` 规则时，如果没有在末尾加上 `,no-resolve` 参数，Stash 在遇到尚未解析的域名请求时，会强行触发一次本地 DNS 解析以获取真实 IP 来判断是否命中该 IP 规则。这不仅会破坏 `fake-ip` 的低延迟优势，还可能导致被污染的域名在本地提前暴露解析记录。凡是位于域名规则之前的 IP 类规则（尤其是局域网网段），务必追加 `no-resolve`。
3. **硬编码机场节点名导致更新后报错**：许多用户习惯在覆写里直接写死 `proxies: ["香港 01 - BGP", "日本 02 - IPLC"]`。一旦机场运维调整节点命名规则（例如把倍率后缀从 `x1` 改成 `1.0x`），策略组就会因为找不到对应节点而无法加载。采用 `include-all: true` 配合不区分大小写的正则表达式 `filter: "(?i)(...)"` 是唯一经得起长期考验的解耦写法。
4. **策略组名称拼写与原订阅不匹配**：如果覆写规则指向了一个名为 `Proxy` 的策略组，而你的机场订阅主策略组叫 `节点选择`，Stash 在校验配置时会抛出 `Proxy group not found` 错误。最稳妥的办法是在覆写内部自建独立的策略组（如上例中的 `AI 专用通道`），实现完全自包含。

### 8.4 策略组调优：URL-Test、Fallback 与 Load-Balance 的工程取舍

在编写覆写扩展策略组时，正确理解 Stash 继承自 Clash 体系的三种自动化策略组类型，能显著改善晚高峰跨国访问的稳定性：

- **`url-test`（延迟优选）**：按设定的 `interval`（如 300 秒）周期性向测试地址（如 `http://www.gstatic.com/generate_204`）发送 HTTP HEAD/GET 探测请求，自动切换到当前响应最快的节点。在生产配置中务必设置合理的 `tolerance`（容差值，推荐 `50` 至 `100` 毫秒）：如果没有容差，哪怕 A 节点延迟 48ms、B 节点延迟 46ms，策略组也会因为 2ms 的微小抖动频繁来回切换出口，导致正在进行的 SSH 长连接或实时语音通话中断。同时建议保持 `lazy: true`（惰性探测），只有在策略组实际产生流量时才发起测速，避免在夜间或待机时无谓唤醒蜂窝基带消耗手机电量。
- **`fallback`（故障转移）**：不以“谁最快”为切换依据，而是严格按照节点列表的先后顺序，只要排在第一位的核心主力节点（例如低抖动的 [CN2 GIA](/routes/cn2-gia/) 或企业级专线节点）测速未超时，就始终锁定该节点；只有当主节点彻底宕机或丢包失联时，才自动顺延切换至备用节点。对于需要固定出口 IP 的 AI 对话账号、跨境办公系统与远程开发服务器，`fallback` 远比 `url-test` 更安全可靠。
- **`load-balance`（负载均衡）**：支持 `round-robin`（轮询）与 `consistent-hashing`（一致性哈希）两种调度算法。需要特别警惕的是，**切勿将 `round-robin` 负载均衡用于需要登录态校验的网站、网银、支付或 AI 平台**——因为同一网页加载的不同静态资源与 API 请求可能瞬间从香港、日本、新加坡三个不同出口 IP 发出，极易触发目标站点的异地会话风控甚至封号。即便确有大并发下载需求，也应严格限定为 `consistent-hashing`，确保同一顶级域名始终落在同一出口节点上。

---

## 九、iCloud 跨设备配置同步与多终端协同工作流

对于同时拥有 iPhone、iPad、Mac 甚至 Apple TV 的用户而言，最消耗心力的日常运维工作就是“在 A 设备改了一条分流规则，却不得不在 B、C、D 设备上重复操作四遍”。Stash 深度集成了苹果原生的 CloudKit / iCloud Drive 同步框架，使“单点维护、全端生效”成为现实。

### 9.1 iCloud 同步的数据边界与冲突处理

开启 Stash 设置中的 iCloud 同步后，客户端会在你的个人 iCloud Drive 中创建一个专属容器目录（通常可在 macOS 访达或 iOS“文件”App 中直接浏览）。明确哪些数据会同步、哪些数据刻意保持设备独立，有助于避免误操作：

- **自动跨端同步的核心资产**：
  - 远程订阅列表与本地主配置文件（`.yaml`）；
  - 全部自定义覆写文件（`.stoverride`）及启停状态；
  - 规则集缓存索引与自定义策略组图标集；
  - HTTP 重写规则与本地脚本文件（`.js`）。
- **保持单设备独立的状态数据**：
  - **MITM 根证书私钥**：出于零信任安全原则，每台设备的 CA 证书建议独立生成并仅在本机信任，避免私钥通过云端泄露扩大攻击面；
  - **网络扩展总开关与当前选中节点**（部分策略组选择支持按需同步，但连接启停与网卡绑定状态严格属于本地设备）；
  - **特定硬件网络接口绑定**：例如 Mac 上的以太网网卡名称与 iPhone 上的蜂窝数据接口完全不同，不可直接混用。

### 9.2 多终端“主配置 + 差异化覆写”工程实践

即便所有苹果设备共享同一份机场订阅，不同设备的使用场景依然存在显著差异：MacBook 上经常运行 Docker、Git、Homebrew、终端 SSH 以及 AI IDE（需要完整的开发域代理和 GitHub 加速）；iPhone 上更注重微信/支付宝/高德地图的极致直连与省电；Apple TV 则完全聚焦于 4K 流媒体与海外内容解锁。

最佳实践是建立一套**分层覆写仓库结构**：

1. **基础订阅层（全端共用）**：仅保留 1 份高质量机场的 Clash YAML 订阅，设置每 24 小时自动静默更新。
2. **通用覆写层（全端开启）**：包含 `base-dns.stoverride`（DNS 防污染与 Fake-IP 过滤）和 `ai-media.stoverride`（AI 与流媒体规则集）。
3. **场景覆写层（按设备按需勾选）**：
   - 仅在 Mac 开启 `dev-tools.stoverride`：将 `github.com`、`npmjs.org`、`pypi.org`、`docker.io` 及常用云厂商 API 定向至低延迟的 [BGP](/routes/bgp/) 或专线节点；
   - 仅在 iPhone 开启 `mobile-bypass.stoverride`：强制放行运营商认证域名、高频国内网银与打车/外卖 App 域名直连，降低移动端功耗；
   - 仅在 Apple TV 开启 `tv-streaming.stoverride`：将 Netflix、Disney+、YouTube TV、Apple TV+ 等大流量视频域精确绑定到具备原生解锁能力的专用策略组，并禁用所有不必要的广告拦截脚本以节省 tvOS 内存。

### 9.3 与桌面端 Clash Verge Rev 的跨平台协同

许多技术用户的日常主力电脑是 Windows 或 Linux（运行开源免费的 [Clash Verge Rev](/clients/clash-verge/)），而随身移动设备是 iPhone / iPad（运行 Stash）。虽然两者无法通过 iCloud 直接同步配置，但可以通过 **Git 私有仓库 + 远程规则集（Rule-Providers）** 实现架构级统一：

- 将你个人维护的域名列表（如 `custom-proxy.yaml`、`custom-direct.yaml`）托管在一个私密或公开的 Git 仓库中；
- 在 Clash Verge Rev 的全局扩展配置（Merge）与 Stash 的 `.stoverride` 中，同时通过 `rule-providers` 引用相同的原始规则文件 URL；
- 这样一来，无论你在哪里发现一个需要新增代理或直连的域名，只需向仓库提交一次 Commit，桌面端与苹果全生态设备就会在下次刷新周期内自动完成同步，彻底摆脱不同客户端 GUI 语法的割裂感。

---

## 十、Apple TV（tvOS）大屏代理与局域网旁路网关（Subnet Routing）部署

在 tvOS 17 正式向第三方开发者开放 `NetworkExtension` VPN 接口之前，中国大陆用户在 Apple TV 上观看海外流媒体（如 Netflix 4K、Disney+、HBO Max、YouTube 4K）几乎只有两条路：要么折腾昂贵且维护复杂的软路由（OpenWrt / RouterOS），要么在路由器上配置复杂的策略路由表。Stash 率先适配 tvOS 原生版本后，不仅彻底简化了 Apple TV 自身的代理部署，更利用 Apple TV 强大的 A 系列芯片与千兆有线网口，将其变成了一台低功耗、零噪音的客厅**局域网代理网关**。

### 10.1 Apple TV 直装模式 vs 局域网网关（Gateway）模式拓扑对比

当 Apple TV 通过千兆网线直连家庭主路由器，并开启 Stash 的代理服务时，它可以同时承担“终端播放器”与“局域网透明旁路网关”双重角色：

```text
                      [光猫 / 宽带拨号 (电信/联通/移动)]
                                      │
                                      ▼
                     [家庭主路由器: 192.168.1.1 (DHCP)]
                        │             │             │
          ┌─────────────┘             │             └─────────────┐
          ▼                           ▼                           ▼
   [普通设备直连]           [Apple TV (固定 IP: 192.168.1.10)]   [PS5 / Switch / 智能电视]
   (默认网关 192.168.1.1)   │  运行 Stash tvOS + 开启网关模式      (手动指定网关与 DNS 为
   不经过代理，零影响        │  (开启 Subnet Routing / IP 转发)     192.168.1.10)
                            │                                      │
                            └◀══════ 局域网三层流量转发 ═════════════┘
                            │
                            ▼ (按 Clash 规则分流)
                ├─▶ 国内流量 -> 直接经主路由 192.168.1.1 出口
                └─▶ 海外/游戏/流媒体流量 -> 加密隧道 -> 海外代理节点
```

这种旁路网关（俗称“单臂旁路由”）架构的最大工程优势在于**故障隔离**：家中绝大多数对代理无需求的设备（如智能家居传感器、扫地机器人、老人手机、机顶盒）依然使用主路由器作为默认网关；只有需要跨区联网的游戏主机（PlayStation 5、Nintendo Switch、Xbox）或其他电视盒子，才手动将网络设置中的“路由器（网关）”和“DNS”修改为 Apple TV 的静态局域网 IP。即便某天 Apple TV 意外断电或重启，也不会导致全屋断网。

### 10.2 Apple TV 扫码同步与网关部署实战步骤

由于 Apple TV 遥控器输入长 URL 极其繁琐，Stash 设计了高效的局域网协同同步流程：

1. **网络物理层准备**：强烈建议使用六类（Cat6）网线将 Apple TV 连接至主路由器的千兆 LAN 口，并在主路由后台的 DHCP 静态分配表中，将 Apple TV 的 MAC 地址与固定内网 IP（例如 `192.168.1.10`）绑定。切勿在无线 Wi-Fi 环境下将 Apple TV 作为网关，否则数据包在路由器与 Apple TV 之间双向 Wi-Fi 转发会导致吞吐量腰斩且延迟抖动剧烈。
2. **跨端推送配置**：确保 iPhone 与 Apple TV 处于同一局域网。在 Apple TV 打开 Stash，界面会显示配对二维码或局域网同步入口；使用已配置好订阅与覆写的 iPhone Stash 扫描同步，即可在数秒内将完整的机场订阅与流媒体分流规则完整推送到 tvOS。
3. **启用网关模式与防休眠设置**：在 Apple TV 的 Stash 设置中开启网关/子网路由功能（Subnet Routing），同时务必进入 tvOS 系统设置 ->“通用”->“睡眠”，将“之后进入睡眠”调整为**“永不”**（或仅允许屏幕保护程序息屏而不切断网络扩展），确保后台网关 7×24 小时在线。
4. **终端设备接入**：以 Nintendo Switch 或 PS5 为例，进入网络设置 -> 手动设置 IP：
   - IP 地址：分配一个同网段未占用的地址（如 `192.168.1.50`）；
   - 子网掩码：`255.255.255.0`；
   - 默认网关：`192.168.1.10`（指向 Apple TV）；
   - 主 DNS：`192.168.1.10`（由 Apple TV 上的 Stash 统一接管 Fake-IP 解析，杜绝 DNS 污染）。

### 10.3 Apple TV 网关 vs 传统 OpenWrt 软路由选型对比

| 评估维度 | Apple TV + Stash 网关模式 | 传统 x86 / ARM OpenWrt 软路由（运行 Mihomo / sing-box） |
| :--- | :--- | :--- |
| **硬件成本与功耗** | 复用已有客厅盒子，待机功耗约 2–4W，完全无风扇静音 | 需单独采购工控机或开发板（¥300–¥1500+），功耗 6–15W |
| **芯片加解密性能** | Apple A15 仿生芯片（第 3 代 4K），单核加解密性能极强，轻松跑满千兆代理 | 视 CPU 而定，中低端 ARM 盒子在 ChaCha20/AES-GCM 高负载下易遇瓶颈 |
| **系统稳定性与维护** | 商业闭源固件 + App Store 推送，几乎零运维成本 | 高度自由，但刷机、内核升级、防火墙 nftables 规则维护门槛较高 |
| **内存上限与并发能力** | 受 tvOS `NEPacketTunnelProvider` 内存沙盒制约，不适合全屋几十台设备 BT 高并发 | 内存动辄 2GB–8GB，可无压力承载全屋高并发连接、Docker 与透明 TProxy |
| **最佳适用定位** | 客厅 4K 流媒体 + 2–5 台游戏主机/副设备的轻量级零折腾方案 | 极客家庭全屋透明代理、多宽带负载均衡与深度网络折腾 |

### 10.4 客厅 4K 流媒体解锁与 IPv6 泄漏防护

很多用户在 Apple TV 上明明连接了标称“解锁 Netflix”的节点，却依然提示“您似乎正在使用代理工具”或仅显示自制剧。这通常由两个隐蔽原因导致：

- **IPv6 旁路泄漏**：中国大陆三大运营商（电信、联通、移动）的家庭宽带目前普遍默认下发原生公网 IPv6 地址。如果代理节点仅支持 IPv4 出口，而 Apple TV 的 `ipv6` 开关未关闭或规则未覆盖 IPv6 流量，Netflix 客户端会优先通过本地运营商的国内 IPv6 地址直连认证服务器，瞬间暴露真实物理位置。解决方法是在覆写中明确设置 `ipv6: false`，或在主路由器中针对 Apple TV 禁用 IPv6 分配。
- **节点出口 IP 属性不达标**：流媒体平台（Netflix / Disney+ / Hulu / BBC iPlayer）对出口 IP 的风控数据库极其严格。普通机房广播 IP 极易被识别为代理段，必须将对应流媒体规则集精准指向具备**原生 IP（Native IP）**或流媒体专用解锁落地（如支持 DNS 解锁或家宽 ISP 出口）的节点策略组，而不要将其混入普通的“自动最低延迟”组中，因为延迟最低的节点往往是风控最严的常规机房节点。

### 10.5 运营商宽带环境下的 Apple TV 线路匹配与晚高峰调优

客厅大屏观看 4K 杜比视界（Dolby Vision）流媒体对单线程吞吐量和晚高峰（20:00–23:30）稳定性提出了极高要求——Netflix 与 Apple TV+ 的高码率 4K 片源瞬时峰值带宽通常在 25Mbps 至 45Mbps 之间，一旦链路出现持续 2% 以上的丢包，视频就会频繁降级至 1080p 甚至转圈缓冲。不同宽带运营商下，Apple TV 上 Stash 策略组的选线策略应有所侧重：

- **中国电信宽带**：普通 163 骨干网在晚高峰跨国出口拥塞严重。如果使用直连普通线路节点，晚间极易出现延迟飙升与卡顿；建议在 Apple TV 的流媒体策略组中优先筛选走国内高优先级中转入口（[BGP](/routes/bgp/) 多线入口转内网专线）或具备高质量回程路由（如 [CN2 GIA](/routes/cn2-gia/)）的节点。同时在覆写中为流媒体组配置 `fallback` 顺序，把延迟稳定、无晚高峰丢包的亚太区（新加坡/台湾/日本）解锁节点置顶。
- **中国联通宽带**：联通 AS4837 普通民用骨干网在去往日本、新加坡、美西等方向的国际带宽余量相对宽裕，晚高峰表现通常优于电信 163。若机场提供带联通优化回程或常规中转的节点，配合 Stash 的 TLS 协议或 [Hysteria2](/protocols/hysteria2/)（需确认运营商未对高并发 UDP 进行严苛限速 QoS），即可在客厅稳定跑满 4K HDR 缓冲。
- **中国移动宽带**：移动 CMI 国际出口对香港与新加坡方向具备天然低延迟优势，但部分省份移动家宽存在严格的 UDP QoS 限速以及 CGNAT 多层内网穿透问题。如果你在移动宽带上用 Apple TV 跑旁路网关，且发现使用 Hysteria2 或 [TUIC](/protocols/tuic/) 节点看 4K 视频时带宽被死死卡在几 Mbps，切勿怀疑 Apple TV 性能，直接将该流媒体策略组切换回基于 TCP 的标准传输协议（如 Trojan 或 VLESS Reality），通常能立刻解除运营商对大流量 UDP 流的限速压制。
- **健康检查与缓冲策略**：Apple TV 的流媒体 App 在起播时会建立大量并发连接拉取视频分片（HLS/DASH）。建议在 Apple TV 专属覆写中将 `url-test` 探测周期拉长至 `600` 秒以上，避免观影中途因为后台测速抖动触发策略组切换，导致正在播放的高清视频流触发 CDN 校验失败或被迫重新握手缓冲。

---

## 十一、HTTP Engine、Rewrite 重写与 MITM 流量解密安全边界

除了标准的网络层与传输层代理转发之外，Stash 还继承了苹果生态进阶工具（如 Surge、[Quantumult X](/clients/quantumult-x/)）的标志性能力——**应用层 HTTP 引擎（HTTP Engine）**。它允许客户端在流量离开设备前，对明文 HTTP 或经过本地解密的 HTTPS 报文的请求头（Header）、路径（URL）乃至响应体（Body）进行编程级修改。

### 11.1 HTTP Engine 的核心组件与工作流

在 Stash 的配置文件或覆写模块中，HTTP 引擎主要通过以下三个层次协同工作：

1. **URL 重写（Rewrite）**：支持 `302` / `307` 跳转、`reject` / `reject-200` / `reject-img` / `reject-dict`（用于精准拦截开屏广告 API 并返回空 JSON 或 1×1 透明像素，避免 App 界面留白或报错）。
2. **脚本引擎（Script）**：内置轻量级 JavaScript 运行时，支持 `http-request`（修改发出的请求参数）、`http-response`（过滤接口返回的广告字段）、`cron`（定时任务）以及 `tile`（桌面仪表盘卡片，例如展示机场剩余流量或当前出口 IP 归属地）。
3. **MITM（中间人解密）**：由于现代互联网超过 95% 的流量采用 HTTPS（TLS 加密），如果不解密 TLS 隧道，客户端只能看到目标域名（SNI），无法读取或修改具体的 URL 路径与 JSON 响应体。MITM 机制通过在设备本地动态签发伪造的服务器证书，让 Stash 充当“本地受信任的中间人”，拆包处理后再重新建立真实 TLS 连接发往远端服务器。

```text
[目标 App] ──(TLS 握手: 使用 Stash 本地 CA 动态签发的伪造证书)──▶ [Stash HTTP Engine]
                                                                       │
                                                       (明文解包 -> 执行 Rewrite / JS 脚本)
                                                                       │
[真实远端服务器] ◀──(标准 TLS 握手: 验证远端真实权威证书)────────────────┘
```

### 11.2 零信任原则下的 MITM 安全边界

MITM 是一把极具威力的双刃剑。在 Stash 中开启 MITM 功能时，你必须在 iOS“设置 -> 通用 -> 关于本机 -> 证书信任设置”中手动勾选信任 Stash 生成的根证书。这意味着你赋予了本地客户端解密设备 HTTPS 流量的最高权限。因此，任何具备安全意识的工程师都必须严守以下四条安全红线：

1. **绝对禁止通配符全局解密**：永远不要在 `mitm.hostname` 中写入 `*` 或 `*.com`。全局 MITM 不仅会导致电池续航断崖式下跌、设备发烫，更会让所有敏感业务暴露在本地明文处理链路中。必须坚持**最小化白名单原则**，仅将确实需要去广告或调试的特定 API 域名（如特定资讯 App 的广告接口域名）加入 `hostname` 列表。
2. **严禁导入来源不明的第三方覆写与远程 JS 脚本**：一份开启了 MITM 且加载了远程未经审计 JavaScript 脚本的覆写模块，理论上具备读取目标域名下 Cookie、Session Token 甚至登录凭证的能力。任何涉及账号登录、云盘、邮箱、金融交易的域名，绝对不可纳入未知来源脚本的匹配范围。
3. **保护好本地 CA 证书私钥**：切勿将包含自己 MITM 根证书私钥（`ca-passphrase` / `ca-p12`）的配置文件直接上传到公开 GitHub 仓库或分享给他人。一旦私钥泄露，同一局域网内的攻击者即可伪造任意网站证书对你的设备实施无感中间人攻击。
4. **妥善处理证书锁定（SSL Pinning）冲突**：银行 App（如各大国有银行与商业银行）、支付工具、Apple 官方服务、企业微信及绝大多数加密即时通讯软件均强制启用了 **SSL Pinning（证书固定）** 技术——App 内部硬编码了官方服务器证书的公钥指纹。一旦这些域名被意外纳入 MITM 解密范围，App 会立即识别出证书指纹不匹配并主动切断连接，表现为“网络异常”或“安全环境检测失败”。

### 11.3 常见 MITM 兼容性排错配置

当你开启了某个去广告覆写模块后，发现某些 App 突然无法登录或加载图片失败，可以通过在个人覆写中追加排除规则（在域名前加 `-` 号）以及配置 `skip-proxy` 来精准豁免：

```yaml
http:
  mitm:
    # 使用减号前缀显式排除高敏感域与强 SSL Pinning 域名
    - "-*.apple.com"
    - "-*.icloud.com"
    - "-*.alipay.com"
    - "-*.tenpay.com"
    - "-*.icbc.com.cn"
    - "-*.cmbchina.com"
  # 针对部分不支持 HTTP 代理头部的特定局域网或银行域名跳过 HTTP 引擎接管
  skip-proxy:
    - "127.0.0.1"
    - "192.168.0.0/16"
    - "10.0.0.0/8"
    - "localhost"
    - "*.local"
```

---

## 十二、Stash iOS 版与 macOS 版深度对比及苹果生态客户端选型矩阵

许多苹果用户在购买 Stash 时容易产生困惑：为什么在 iPhone 的 App Store 买过一次 Stash，到了 Mac 上却发现需要单独了解版本授权与功能差异？同时，面对同生态的 [Shadowrocket（小火箭）](/clients/shadowrocket/)、[Quantumult X（圈X）](/clients/quantumult-x/) 以及桌面端开源免费的 [Clash Verge Rev](/clients/clash-verge/)，究竟该如何做出最理性的技术选型？

### 12.1 Stash iOS 版 vs Stash macOS 版架构差异

尽管两者的 UI 设计语言、配置文件格式与 iCloud 同步体系高度一致，但在底层操作系统机制与功能侧重上存在本质区别：

| 对比维度 | Stash for iOS / iPadOS / tvOS | Stash for macOS |
| :--- | :--- | :--- |
| **授权与分发机制** | 非国区 App Store 买断（通常覆盖 iPhone / iPad / Apple TV 同账号设备，具体以商店当前政策为准） | 独立 macOS 桌面应用（部分版本支持独立授权或商店分发，购买前需核对官网最新说明） |
| **流量接管方式** | 仅支持系统 `NEPacketTunnelProvider`（虚拟网卡 VPN 模式） | 同时支持**系统代理（HTTP/SOCKS5）**与 **Enhanced Mode（虚拟网卡全局接管）** |
| **终端与开发工具支持** | 移动端受限，主要用于手机 App 与浏览器 | 开启 Enhanced Mode 后可无缝接管 Terminal、Git、Docker、curl、Cursor/VS Code 等全链路开发流量 |
| **局域网代理共享** | iOS 后台易受系统休眠限制；tvOS 支持稳定的 Subnet Routing 旁路网关 | 支持开启 `allow-lan` 与混合端口共享，局域网其他设备可直接将 Mac 设为代理服务器 |
| **硬件性能与内存上限** | 受限于 iOS/tvOS 严格的扩展内存红线 | 无 50MB 沙盒硬限制，可轻松承载超大规模规则集与高并发下载连接 |
| **抓包与调试体验** | 适合随时查看实时请求日志与简易排错 | 大屏下可结合实时连接表、DNS 查询时间线与 HTTP 报文详情进行深度网络分析 |

### 12.2 苹果全生态主流客户端四维选型矩阵

不存在“绝对最好”的客户端，只有最契合你工作流与预算的工具。以下对比矩阵基于实际工程维护成本、协议覆盖度与生态兼容性整理：

| 客户端 | 核心定位 | 订阅格式原生兼容 | 价格与开源属性 | 适合人群 | 不适合人群 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Stash** | 苹果全生态 Clash 规范旗舰 | 原生 Clash YAML + `.stoverride` | 商业付费买断（闭源） | 桌面用 Clash 体系、拥有 Apple TV 网关需求、追求多端 iCloud 无缝同步的苹果全家桶用户 | 仅持有通用 Base64 订阅且不愿研究 YAML 覆写的极致极简用户 |
| **[Shadowrocket](/clients/shadowrocket/)** | iOS 轻量全能国民工具 | 通用 Base64 / URI / 机场全兼容 | 商业付费买断（闭源，门槛最低） | 90% 的普通 iPhone 用户，追求买断便宜、新协议跟进快、导入即用 | 重度依赖 Clash 策略组嵌套、需要优雅 YAML 覆写工程的用户 |
| **[Quantumult X](/clients/quantumult-x/)** | 极客网络调试与脚本利器 | 独立 INI 分块配置 | 商业付费买断（闭源） | 深度折腾 HTTP 重写、去广告脚本、定时任务与高定制 UI 的进阶玩家 | 强依赖 Hysteria2 / VLESS Reality 等前沿协议且不想折腾转换的用户 |
| **[Clash Verge Rev](/clients/clash-verge/)** | 桌面端现代 Mihomo GUI | 原生 Clash / Mihomo YAML | 开源免费（GPL-3.0） | macOS / Windows / Linux 桌面用户，追求开源透明、最新 Mihomo 内核与零软件成本 | 需要 iOS / iPadOS / Apple TV 移动端覆盖的用户（不支持移动平台） |

### 12.3 高频典型故障排查树（Troubleshooting Tree）

当 Stash 在日常使用中出现异常时，建议按照“物理网络 -> DNS 解析 -> 规则命中 -> 节点出口”的自底向上顺序逐层定位，切忌盲目重装软件或频繁切换机场订阅：

1. **现象：顶部 VPN 图标正常显示，测速有延迟数值，但所有海外网页均打不开**
   - **排查 A**：进入 Stash 首页确认当前运行模式是否为**规则模式（Rule）**，排查是否误点为**直连模式（Direct）**。
   - **排查 B**：进入“请求日志（Requests）”，观察发起访问时的目标域名命中了哪条规则。若全部命中 `MATCH -> DIRECT`，说明你的订阅规则未生效或覆写中意外清空了规则数组。
   - **排查 C**：检查系统时间。TLS 协议（尤其是 [Trojan](/protocols/trojan/)、[VLESS Reality](/protocols/vless/) 与 [Hysteria2](/protocols/hysteria2/)）对客户端与服务器的时间误差极其敏感，若本机时间误差超过 90 秒，握手会直接失败。务必在系统设置中开启“自动设置日期与时间”。

2. **现象：开启 Stash 后，公司内网 OA、局域网 NAS 或 SSH 连接不上**
   - **成因**：公司内网域名被 `fake-ip` 接管返回了 `198.18.x.x`，或者私网段流量被误转发至海外代理节点。
   - **解法**：在个人覆写的 `dns.fake-ip-filter` 中加入公司内部域名后缀（如 `*.corp.example.com`）与 `*.local`；同时在 `rules` 顶部添加公司内网网段的 `IP-CIDR,10.0.0.0/8,DIRECT,no-resolve`。

3. **现象：使用一段时间后 iOS 状态栏 VPN 图标突然消失，需要手动重开**
   - **成因**：绝大多数情况是触发了 iOS `NEPacketTunnelProvider` 的 50MB 内存上限（OOM）。
   - **解法**：检查是否同时启用了多个体积庞大的去广告远程规则集（部分全量广告域名列表高达数十万条）或开启了过多的 HTTP 响应体脚本。精简冗余规则集，关闭非必要的 MITM 域名，通常即可彻底恢复后台长稳运行。

4. **现象：修改了本地覆写，但手机与平板之间反复变回旧内容（iCloud 同步冲突）**
   - **解法**：关闭次要设备的 Stash 后台运行，仅在主力设备完成编辑并等待 1–2 分钟确认 iCloud Drive 图标完成上传同步，再在另一台设备下拉刷新配置。避免同时在两台设备打开同一个 `.stoverride` 文件进行并发编辑。

### 12.4 苹果生态账号安全与订阅隐私维护规范

在苹果设备上长期使用 Stash，除了规则配置本身，账号与订阅供应链的安全卫生同样不可忽视：第一，购买与更新外区软件务必使用本人独立注册、开启双重认证的非国区 Apple ID，且**仅在 App Store 商店内切换登录，绝对不要在手机“设置 -> iCloud”主账号处登录任何陌生共享账号**，防止设备被恶意开启“查找我的 iPhone”远程锁机；第二，订阅链接本质上包含个人鉴权 Token，切勿在公开截图、技术论坛提问或未脱敏的日志文件中暴露完整的订阅 URL；第三，定期在机场后台核对订阅重置机制，若发现流量异常消耗，应立即重置订阅链接并在 Stash 中更新，同时在“连接（Connections）”面板按进程与域名审计异常高流量会话。

> **编辑部建议**：在苹果全生态的代理工具组合中，最兼顾性价比与工程一致性的方案并非“全平台只买一套软件”，而是根据设备特性灵活搭配——例如在 macOS 上使用开源且内核更新最快的 [Clash Verge Rev](/clients/clash-verge/)，在 iPhone 与 Apple TV 上使用 Stash 共享同一套远程规则集；或者如果你追求全苹果生态的绝对零割裂体验与客厅大屏网关能力，Stash 全家桶配合结构化 `.stoverride` 覆写工程则是目前成熟度极高的商业级解决方案。
