---
title: "Clash Verge Rev 分流规则实战：怎么把 AI、流媒体和国内网站彻底分开不串流？"
description: "手把手讲清楚 Clash Verge Rev 里全局扩展覆写与分流规则的实用写法：把 ChatGPT、Claude、Gemini 锁死在稳定地区，流媒体单独走解锁节点，国内应用保持直连不拖慢。"
category: "实用指南"
section: "guides"
keywords:
  - "Clash Verge Rev 分流规则"
  - "Clash AI 分流"
  - "ChatGPT 分流配置"
  - "Clash Verge 覆写教程"
directAnswer: "用 Clash Verge Rev 日常上网最省心的分流思路只有三条：第一，日常始终保持规则模式（Rule），不要开全局；第二，把 OpenAI、Claude、Gemini 单独划进一个手动固定节点组（select），避开香港节点也别开自动轮换；第三，用全局扩展配置（Merge）追加少量自定义规则，这样每次更新机场订阅都不会把你的规则冲掉。"
publishedAt: "2026-12-07"
updatedAt: "2026-12-07"
readingTime: "约 10 分钟"
featured: false
schemaType: "TechArticle"
faqs:
  - q: "为什么我每次点“更新订阅”，自己辛辛苦苦改的分流规则就没了？"
    a: "因为你直接改的是机场拉下来的原始 YAML 文件，更新订阅时会整体覆盖。正确做法是在 Clash Verge Rev 的“订阅”页面右键选择“编辑扩展覆写配置（Merge）”或使用全局扩展脚本，把自定义规则写在覆写层里。"
  - q: "AI 策略组为什么不能直接选“自动测速（url-test）”？"
    a: "自动测速组会每隔几分钟根据延迟切换出口，可能上一分钟在日本、下一分钟切到新加坡或美国。刷网页没问题，但 Claude 和 OpenAI 对短时间跨国跳 IP 非常敏感，很容易触发风控或人机验证。"
  - q: "开启分流后，为什么 Cursor 或终端命令行还是连不上？"
    a: "规则分流管的是流量去哪，但前提是这些程序得先把流量交给 Clash Verge Rev。终端和部分桌面 AI 客户端默认不吃系统代理，需要在设置里安装服务模式并开启 TUN 虚拟网卡模式。"
relatedLinks:
  - label: "Clash Verge Rev 完整百科与安装教程"
    href: "/clients/clash-verge/"
  - label: "TUN 模式与系统代理深度对比"
    href: "/knowledge/tun-vs-system-proxy/"
  - label: "ChatGPT、Claude、Gemini 与 Cursor 访问指南"
    href: "/knowledge/ai-access-guide/"
  - label: "机场推荐完整指南（含 6 家合作对比）"
    href: "/airport/recommend/"
references:
  - title: "Clash Verge Rev 官方 GitHub 仓库"
    url: "https://github.com/clash-verge-rev/clash-verge-rev"
  - title: "MetaCubeX / Mihomo 官方规则语法文档"
    url: "https://github.com/MetaCubeX/mihomo"
---

很多人装完 [Clash Verge Rev](/clients/clash-verge/)、导入机场订阅、点开系统代理之后，觉得“能打开 Google 了”就算大功告成。结果用不到三天，各种别扭的小毛病全冒出来了：

- 打开淘宝、B 站或者公司内网系统明显变慢，甚至网银提示异地登录；
- 刚和 ChatGPT 或 Claude 聊到一半，突然弹出满屏 Cloudflare 人机验证，或者直接提示当前地区不支持；
- 晚上想看会儿 Netflix，结果切到美国节点看剧，连带着微信发图片也开始绕地球半圈；
- 更让人抓狂的是，好不容易自己在配置文件里手动加了几条规则，结果第二天点了一下“更新订阅”，全被覆盖回解放前。

其实这些问题根本不需要懂多高深的网络原理，核心就在于**把 Clash Verge Rev 的“分流思路”理顺，再把自定义规则放到覆写层（Merge）里**。这篇我就按平时自己折腾桌面的真实习惯，把一套最稳、最不容易出岔子的分流方案拆开讲明白。

---

## 一、先别急着改代码：三个最容易踩的开关误区

在动手写规则之前，先确认你客户端里最基础的三个状态没设反，不然规则写得再漂亮也白搭。

### 1. 模式一定要放在“规则（Rule）”，别长期开“全局（Global）”

很多新手遇到某个网站打不开，第一反应就是切到全局模式。临时排错可以，但千万别忘了切回来。全局模式下，你电脑上所有的国内视频、云盘同步、系统更新都会绕道海外节点——不仅打开国内网页变卡，还会把宝贵的机场套餐流量悄悄烧光（尤其是你在用 2x 倍率节点时，掉流量速度非常惊人，详见[流量与倍率计算说明](/knowledge/traffic-and-multiplier/)）。

### 2. 浏览器看网页用系统代理，开发和 AI 工具记得开 TUN

如果你只用 Chrome 或 Edge 查资料、看视频，开“系统代理”就足够轻便；但只要你用 Cursor、VS Code 插件、Git、pip、npm 或者终端 CLI 工具，建议直接在 Clash Verge Rev 设置里装好**服务模式（Service Mode）**再打开 **TUN 模式**。关于这两者的底层区别，可以直接对照本站的[TUN 模式与系统代理深度对比](/knowledge/tun-vs-system-proxy/)。

### 3. 确认内核已经是 Mihomo，别再用停更的旧软件

如果你是从早期 [Clash for Windows](/clients/clash-for-windows/) 迁移过来的老用户，记得把旧软件彻底卸载干净。Clash Verge Rev 默认搭载活跃维护的 [Mihomo（原 Clash.Meta）内核](/clients/clash-meta/)，对新协议和 `rule-providers` 规则集兼容性好得多，不用担心机场一升级节点格式就报错。

---

## 二、最实用的四层分流结构：各走各的道

我自己的桌面配置一般不会搞几十个花里胡哨的策略组——分组越多，平时切换越累，内存占用也高。真正每天都用得上的，其实就四个核心分组：

| 策略组定位 | 推荐分组类型 | 典型绑定节点 | 为什么这么设 |
| --- | --- | --- | --- |
| **日常主力（Proxy）** | `select` 或 `url-test` | 香港、台湾、新加坡低延迟节点 | 刷网页、GitHub、查资料追求首包快，香港/台湾延迟最低 |
| **AI 专用（AI-Fixed）** | **强制 `select` 手动固定** | 日本、新加坡或美国原生节点 | 避开香港不受支持地区，同时杜绝自动切 IP 触发 Claude/OpenAI 风控 |
| **流媒体专用（Streaming）** | `select` 手动切换 | 台湾、日本、新加坡、美国解锁节点 | 看哪区剧切哪区，不影响日常网页和 AI 的出口 |
| **国内与内网（DIRECT）** | 系统直连 | 本地宽带直出 | 微信、网银、B 站、公司 OA、局域网 NAS 全走本地，不耗套餐流量 |

你可以一眼看出来，这套结构的核心精髓就一句话：**把“追求最低延迟的日常浏览（走港台）”和“绝对不能走香港且不能乱跳 IP 的 AI 服务（固定走日/新/美）”彻底拆开。** 拆开之后，你平时刷 GitHub 照样享受几十毫秒的香港低延迟，而后台开着的 ChatGPT、Claude、Gemini、Cursor 稳稳走新加坡或日本，两边互不打架。

---

## 三、把规则写进“覆写层”，更新订阅再也不怕被冲掉

在 Clash Verge Rev 里，千万不要直接去改“编辑文件”里的原始订阅 YAML。正确操作路径是：

1. 打开左侧 **订阅（Profiles）**；
2. 鼠标右键点击你当前激活的机场订阅，或者直接在上方点击 **全局扩展覆写配置（Merge）**；
3. 利用 `prepend-rules`（前置插入规则）把你的高优先级分流规则插到机场默认规则的最前面。

Clash / Mihomo 的规则匹配是**从上到下、命中即停**的。所以 `prepend-rules` 里的条目拥有最高话语权。下面给一份干净、可直接参考的最小化覆写片段：

```yaml
prepend-rules:
  # 1. 公司内网或本地 NAS 域名强制直连，防止被代理拦截
  - DOMAIN-SUFFIX,local,DIRECT
  - DOMAIN-SUFFIX,lan,DIRECT
  - IP-CIDR,192.168.0.0/16,DIRECT,no-resolve
  - IP-CIDR,10.0.0.0/8,DIRECT,no-resolve

  # 2. 核心 AI 平台强制指向你订阅里对应的 AI 策略组（请把组名改成你订阅里实际存在的名字）
  - DOMAIN-SUFFIX,openai.com,AI-Fixed
  - DOMAIN-SUFFIX,chatgpt.com,AI-Fixed
  - DOMAIN-SUFFIX,oaistatic.com,AI-Fixed
  - DOMAIN-SUFFIX,anthropic.com,AI-Fixed
  - DOMAIN-SUFFIX,claude.ai,AI-Fixed
  - DOMAIN-SUFFIX,generativelanguage.googleapis.com,AI-Fixed
  - DOMAIN-SUFFIX,gemini.google.com,AI-Fixed
  - DOMAIN-SUFFIX,cursor.sh,AI-Fixed
  - DOMAIN-SUFFIX,cursor.com,AI-Fixed

  # 3. 容易触发风控的国内网银/高频本地应用明确直连
  - DOMAIN-SUFFIX,cmbchina.com,DIRECT
  - DOMAIN-SUFFIX,icbc.com.cn,DIRECT
  - DOMAIN-SUFFIX,12306.cn,DIRECT
```

> **一个新手最常踩的坑**：上面示例里的 `AI-Fixed` 必须是你的配置文件里**真实存在**的策略组名称！如果你的机场订阅里自带的组名叫 `🤖 AI服务` 或 `OpenAI`，直接把 `AI-Fixed` 替换成你订阅里的原组名就行；如果保存时提示找不到策略组，说明名字没对齐，核对一下“代理”页面里的中文或 Emoji 名称即可。

---

## 四、搭配靠谱订阅怎么选？结合 6 家合作品牌算笔明白账

客户端分流配得再顺手，底层节点如果晚高峰老丢包或者没有干净的日/新/美节点，体验还是会打折扣。结合梯子基地当前收录的 **6 家合作品牌（按综合性价比与门槛从第 1 到第 6 顺位排列，以下价格均为折前官方标价，结账记得填优惠码）**，如果你平时主要跑上述“日常 + AI + 流媒体”分流方案，可以按自己的月流量对号入座：

1. **第 1 名 · 光年梯**（<a href="https://gnt001.gntvipaff.cc/#/?code=FRrxGbbY" target="_blank" rel="sponsored noopener noreferrer">官网入口</a>｜优惠码：`GNT80`｜[5千字测评](/reviews/guangnianti-review/)）  
   如果平时主要是网页检索 + 写代码 + 刷 ChatGPT/Claude，每月 50G 够用，直接看它家首推的 **89 元/年限时年付小包（每月 50G，折合约 7.4 元/月）**；如果需要月付且流量要充裕，**18 元/月 120G** 的基础档在六家里起步流量给得最足，进阶还有 34 元 220G、68 元 450G 可选。
2. **第 2 名 · 极连云**（<a href="https://haozevpn02.jlyvipaff.com/#/?code=6aTAi9bW" target="_blank" rel="sponsored noopener noreferrer">官网入口</a>｜优惠码：`JLY888`｜[5千字测评](/reviews/jilianyun-review/)）  
   套餐形态最全的一家：首推 **96 元/年限时年付套餐（每月 60G，折合 8 元/月）**；月付从 18 元 100G、32 元 200G 一路覆盖到 60 元 500G、122 元 1T；而且它家有 **399 元 600G 不限时流量包（用完为止）**，非常适合拿来和主力机场配合做双订阅容灾备用。
3. **第 3 名 · 快狸**（<a href="https://aolaiyun01.kuailiaff.com/#/?code=AFR8PsiY" target="_blank" rel="sponsored noopener noreferrer">官网入口</a>｜优惠码：`kl888`｜[5千字测评](/reviews/kuaili-review/)）  
   不想一次买年付、想先低价月付试水的，**15 元/月 50G** 就能上车；如果你每月需要 200G 左右看剧和办公，它家中档 **灵狸 35 元/月 250G** 的每 100G 单价非常划算。
4. **第 4 名 · 速界**（<a href="https://pygllc.speedworldaff.cc/#/?code=7s0EsI7w" target="_blank" rel="sponsored noopener noreferrer">官网入口</a>｜优惠码：`sujie888`｜[5千字测评](/reviews/sujie-review/)）  
   同样是 **15 元/月 50G** 起步，中坚档 **极速版 25 元/月 130G** 与 **超速版 50 元/月 260G** 梯度非常清晰，适合想在 25 元档找均衡月付的用户。
5. **第 5 名 · 边缘节点**（<a href="https://wep.edgenovaaff.com/#/?code=4wmwcLDL" target="_blank" rel="sponsored noopener noreferrer">官网入口</a>｜优惠码：`xk808`｜[5千字测评](/reviews/bianyuan-review/)）  
   基础套餐 **25 元/月 100G** 起售，定位偏中档稳健路线，适合预算在 25 元以上、或者已经有主力后想再配一条差异化线路做备份的朋友。
6. **第 6 名 · 可信云**（<a href="https://everett7623.kosingaff.com//#/?code=4PQnpXx6" target="_blank" rel="sponsored noopener noreferrer">官网入口</a>｜优惠码：`kxy80`｜[5千字测评](/reviews/kexinyun-review/)）  
   **15 元/月 60G 月付小包**比同价位多出 10G，往上每 25 元线性给足 150G（25 元 150G、50 元 300G、100 元 600G、200 元 1.2T），大流量档位算账非常直白。

*(注：以上外链含商业推广标记 `rel="sponsored"`，各家在电信/联通/移动宽带下的晚高峰表现各有差异，建议先通过小额月付或优惠码实测自家宽带后再决定长期档位。)*

---

## 五、分流配好后，怎么 30 秒验证有没有串流？

别靠感觉猜，打开 Clash Verge Rev 左侧的 **连接（Connections）** 页面，用下面三步实测一下，30 秒就能验收完毕：

1. **打开一个国内网站（如 B 站或百度）**：在“连接”列表搜索对应域名，右侧规则列如果显示 `DIRECT`，说明国内没走代理，不浪费流量。
2. **打开 ChatGPT 或 Gemini**：在“连接”列表搜索 `chatgpt.com` 或 `gemini`，确认命中的正是你设定的 `AI-Fixed`（日本/新加坡/美国节点），而不是香港节点。
3. **打开 `ipinfo.io` 核对出口地区**：确认日常代理出口和 AI 出口都符合预期；如果发现某个小众工具网站漏网了，直接在“连接”里复制它的主域名，补一条 `DOMAIN-SUFFIX,域名,节点组` 进你的 `prepend-rules` 保存即可。

做到这一步，你的桌面代理基本就进入“开机忘掉它存在”的省心状态了。如果遇到规则明明对了却依然连不上或 DNS 解析异常，可以继续对照[《DNS 污染与 Fake-IP 指南》](/knowledge/dns-guide/)和[《客户端连接失败排查手册》](/troubleshooting/connection-failure/)逐项排查。
