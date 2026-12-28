# 六城访问记录

**沿途 1.3.0**　·　2026 年 12 月 28 日　·　北京时间　·　[发布记录](https://github.com/SusanJay2004/waybook/actions/runs/52268593865)

通过 [Globalping](https://globalping.io/) 在中国大陆六座城市发起 HTTPS GET 请求，检查[线上应用](https://susanjay2004.github.io/waybook/)的五项资源与同步服务状态。两轮共完成 72 次请求，其中 70 次直接成功。杭州、深圳各出现一次超时，分别用原网络和同城另一网络复测，4 次均通过。

## 首轮发布验证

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

## 公开后复核

仓库改为公开后，对同一构建重复六项检查。下表单位为毫秒。

| 城市 | 入口 | 主程序 | 样式 | 离线程序 | 安装清单 | 同步服务 |
| :-- | --: | --: | --: | --: | --: | --: |
| 上海 | 540 | 361 | 344 | 560 | 461 | 1505 |
| 北京 | 641 | 937 | 1206 | 2512 | 356 | 1138 |
| 广州 | 750 | 498 | 702 | 770 | 488 | 726 |
| 深圳 | 4522 | 723 | 2837\* | 3415 | 1442 | 469 |
| 成都 | 313 | 1297 | 761 | 1009 | 553 | 784 |
| 杭州 | 1513 | 402 | 400 | 961 | 1782 | 2286 |

\* 深圳阿里云网络（AS37963）请求样式文件时 TCP 连接超时。原网络复测为 2837 ms，深圳另一网络（AS17962）为 779 ms，均返回 200。表中保留原网络的复测值。

## 测量范围

- 首页返回的构建编号为 `5391e43cba2e3edf`。首轮将探针返回的文本与发布构建比对，复核时检查状态码和内容标识。探针对较长文件只保留开头一段。另从独立环境匿名下载这五项完整资源，比对 SHA-256，均与发布构建一致。
- 同步服务检查无鉴权的状态接口，返回协议版本 1。未通过公共探针发送同步码、访问凭证或账本数据。
- 本次记录反映所选网络在测量时刻的可达性。各项可由同城不同网络完成，耗时不能相加作为整页加载时间。没有在六地逐一使用实体 iPhone。
- 另用两个隔离浏览器环境连接正式服务，以虚构账本验证配对、离线合并、冲突处理和删除。在未连接云端时，另行验证首次加载、离线重开和本机记账。

## 原始测量

以下链接按北京时间标注，点击可查看 Globalping 的原始响应。

| 请求目标 | 首轮发布验证 | 公开后复核 |
| --- | --- | --- |
| [入口](https://susanjay2004.github.io/waybook/) | [17:44:41](https://api.globalping.io/v1/measurements/2EPMbSNmQZD1uiEZE00021lea) | [17:55:43](https://api.globalping.io/v1/measurements/2U7I6oUIYQWWYdXVN00021lel) |
| [主程序](https://susanjay2004.github.io/waybook/assets/index-DuHmcOZ7.js) | [17:44:48](https://api.globalping.io/v1/measurements/27ESobwwgVMwbV1im00021lea) | [17:56:01](https://api.globalping.io/v1/measurements/2BRgV1w8GLHjq6lwZ00021lem) |
| [样式](https://susanjay2004.github.io/waybook/assets/index-DRyfu3sG.css) | [17:45:12](https://api.globalping.io/v1/measurements/2ADqbrajmJRucQIK100021leb) | [17:56:24](https://api.globalping.io/v1/measurements/2S1JcgMfGNiZkHhfr00021lem) |
| [离线程序](https://susanjay2004.github.io/waybook/sw.js) | [17:45:22](https://api.globalping.io/v1/measurements/2v71jPnnZTKlszYUK00021leb) | [17:56:45](https://api.globalping.io/v1/measurements/2yT6pDUR4BOtBAwZ700021lem) |
| [安装清单](https://susanjay2004.github.io/waybook/manifest.webmanifest) | [17:45:32](https://api.globalping.io/v1/measurements/2fuUhJTZEXXJHk0iQ00021leb) | [17:56:55](https://api.globalping.io/v1/measurements/2RbZvnSWaPyrsLcj600021lem) |
| [同步服务](https://waybook-vault.netlify.app/api/v1/status) | [17:45:41](https://api.globalping.io/v1/measurements/2mtolHtIFKIHRscQg00021leb) | [17:56:04](https://api.globalping.io/v1/measurements/263TCFxU4q9dZfFF300021lem) |
| 杭州主程序复测 | [17:45:53](https://api.globalping.io/v1/measurements/29NTNBJCqJI5IOhKh00021leb) | — |
| 深圳样式复测 | — | [17:57:02](https://api.globalping.io/v1/measurements/28UaRPq3UpKFrNYty00021len) |

外部原始测量由服务商按其保留期限提供，以上表格保留本次结果。

[返回项目首页](../README.md)　·　[开发与复测](development.md)
