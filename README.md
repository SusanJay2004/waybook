<div align="center">

<a href="https://susanjay2004.github.io/waybook/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/waybook-night.jpg">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/waybook.jpg">
    <img src="docs/assets/waybook.jpg" width="100%" alt="沿途 Waybook · 从第一张车票，记到回家那天。日间的镰仓海岸电车与夜间的维港渡轮。">
  </picture>
</a>

<br/>

**[打开沿途 ↗](https://susanjay2004.github.io/waybook/)**　 · 　[使用指南](docs/guide.md)　 · 　[目的地图鉴](docs/atlas.md)　 · 　[数据与隐私](docs/privacy.md)　 · 　[开发文档](docs/development.md)

</div>

# 沿途 Waybook

**一本按天翻阅的旅行账本。** 翻到旅行中的任意一天，查那天的车次、住处和每一笔开销。装到 iPhone 主屏幕后，没信号也能记账、看行程。

*An offline travel journal for your itinerary and expenses, one day at a time.*

[![账本、夜间行程和花费统计。界面使用虚构的镰仓四日行程。](docs/assets/screens.jpg)](docs/guide.md)

## 七里滨的住宿费

6 月 12 日，三个人住进七里滨的海景民宿。前台只开了一张 **¥1,152** 的账单。沿途会保留原价，再按同行方式计算这趟旅行的花费。

| 同行方式 | 录入 | 计入旅费 |
| :-- | :-- | --: |
| 家人同行 | 全家共用一本账，按实付总额记录 | **¥1,152** |
| 朋友同行 | 保留订单原价，按三个人均分 | **¥384** |
| 自定份额 | 比朋友少住一晚，约定自己承担 ¥260 | **¥260** |

如果你先替朋友付了整笔房费，在「更多」里选「我先垫全款 · 待收」，账本会单独列出另外两人应付的 **¥768**。朋友还款时点「结清」，旅行总花费保持不变。

## 在 iPhone 上使用

1. 用 Safari 打开 **[susanjay2004.github.io/waybook](https://susanjay2004.github.io/waybook/)**，选择「共享 → 添加到主屏幕」。
2. 从主屏幕打开「沿途」，首次联网等到「设置与数据」显示「离线资源已就绪」。
3. 点「新建」开始自己的旅程。镰仓示例单独保存，不计入个人统计。

应用会在打开、回到前台和重新联网时检查更新。正在编辑、保存或等待撤销时，新版会等这一轮操作结束再切换。**更新沿用原来的本机账本，无需卸载。**

## 旅行封面

[![杭州西湖、北海道花田和挪威极光三张插画明信片](docs/assets/atlas.jpg)](docs/atlas.md)

新旅程从「在路上」开始。输入「小樽」可以找到北海道，输入「北欧」可以挑选沿途的不同风景。图库收录 [108 张目的地插画](docs/atlas.md) 和 [7 张经典封面](docs/artwork.md)，也可以换成自己拍的照片。

## 私人云同步

账本默认保存在当前设备，无需注册。需要在手机和电脑之间接着记时，在「设置与数据 → 私人云同步」中创建加密账本。另一台设备选择「已有同步码」，扫码或粘贴即可连接。

**请把同步码当作账本钥匙保管。** 每个人单独创建，密钥由设备生成。删除记录也会同步，换机或清理网站数据前请另存一份 JSON 备份。[同步、恢复与容量说明 →](docs/privacy.md)

---

<div align="center">

[在线应用 ↗](https://susanjay2004.github.io/waybook/)　 · 　[六城访问记录](docs/availability.md)　 · 　[构建与发布](https://github.com/SusanJay2004/waybook/actions/workflows/pages.yml)

</div>
