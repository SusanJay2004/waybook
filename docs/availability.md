# 六城访问记录

**沿途 1.3.0**　·　2026 年 12 月 28 日　·　北京时间　·　[发布记录](https://github.com/SusanJay2004/waybook/actions/runs/52268593865)

通过 [Globalping](https://globalping.io/) 在中国大陆六座城市发起 HTTPS GET 请求，检查[线上应用](https://susanjay2004.github.io/waybook/)的五项资源与同步服务状态。首轮 36 项中 35 项成功，杭州主程序请求经复测通过。

## 分项耗时

表中为单次请求的总耗时，单位为毫秒。每个数值均对应 HTTP 200 且内容检查通过的结果。

| 城市 | 入口 | 主程序 | 样式 | 离线程序 | 安装清单 | 同步服务 |
| :-- | --: | --: | --: | --: | --: | --: |
| 上海 | 424 | 258 | 491 | 406 | 393 | 789 |
| 北京 | 733 | 729 | 712 | 800 | 727 | 1038 |
| 广州 | 793 | 519 | 484 | 776 | 1078 | 652 |
| 深圳 | 610 | 892 | 773 | 518 | 821 | 466 |
| 成都 | 627 | 598 | 581 | 523 | 541 | 980 |
| 杭州 | 303 | 2558\* | 1100 | 447 | 697 | 1870 |

\* 杭州阿里云网络（AS37963）首次请求主程序时 TLS 握手超时。复测同一网络为 2558 ms，另一个杭州电信节点为 654 ms，两次均返回 200。表中保留原网络的复测值。

## 测量范围

- 首页返回的构建编号为 `5391e43cba2e3edf`。主程序、样式、离线程序与安装清单对照发布构建检查返回文本。探针对较长内容只保留开头一段，检查以实际返回的片段为限。
- 同步服务检查无鉴权的状态接口，返回协议版本 1。未通过公共探针发送同步码、访问凭证或账本数据。
- 本次记录反映所选网络在测量时刻的可达性。各项可由同城不同网络完成，耗时不能相加作为整页加载时间。没有在六地逐一使用实体 iPhone。
- 另用两个隔离浏览器环境连接正式服务，以虚构账本验证配对、离线合并、冲突处理和删除。在未连接云端时，另行验证首次加载、离线重开和本机记账。

## 原始测量

| 请求目标 | 发起时间 | Globalping |
| --- | --- | --- |
| [入口](https://susanjay2004.github.io/waybook/) | 17:44:41 | [原始测量](https://api.globalping.io/v1/measurements/2EPMbSNmQZD1uiEZE00021lea) |
| [主程序](https://susanjay2004.github.io/waybook/assets/index-DuHmcOZ7.js) | 17:44:48 | [原始测量](https://api.globalping.io/v1/measurements/27ESobwwgVMwbV1im00021lea) |
| [样式](https://susanjay2004.github.io/waybook/assets/index-DRyfu3sG.css) | 17:45:12 | [原始测量](https://api.globalping.io/v1/measurements/2ADqbrajmJRucQIK100021leb) |
| [离线程序](https://susanjay2004.github.io/waybook/sw.js) | 17:45:22 | [原始测量](https://api.globalping.io/v1/measurements/2v71jPnnZTKlszYUK00021leb) |
| [安装清单](https://susanjay2004.github.io/waybook/manifest.webmanifest) | 17:45:32 | [原始测量](https://api.globalping.io/v1/measurements/2fuUhJTZEXXJHk0iQ00021leb) |
| [同步服务](https://waybook-vault.netlify.app/api/v1/status) | 17:45:41 | [原始测量](https://api.globalping.io/v1/measurements/2mtolHtIFKIHRscQg00021leb) |
| 杭州主程序复测 | 17:45:53 | [两个网络](https://api.globalping.io/v1/measurements/29NTNBJCqJI5IOhKh00021leb) |

外部原始测量由服务商按其保留期限提供，以上表格保留本次结果。

[返回项目首页](../README.md)　·　[开发与复测](development.md)
