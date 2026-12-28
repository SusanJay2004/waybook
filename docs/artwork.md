# 经典系列与创作说明

[返回沿途](../README.md)　·　[目的地图鉴](atlas.md)

## 在路上

[![沿海公路上的绿色旅行车与纸飞机](../public/covers/depart.webp)](../public/covers/depart.webp)

新旅程的默认封面。一辆车、一条沿海公路和图标里的纸飞机，让旅程在选定目的地之前就有自己的封面。

## 七张经典封面

|  |  |  |
| :---: | :---: | :---: |
| <a href="../public/covers/rail.webp"><img src="../public/covers/rail.webp" width="292" alt="湘南电车，镰仓海岸"></a><br><strong>湘南电车</strong>　镰仓海岸 | <a href="../public/covers/bay.webp"><img src="../public/covers/bay.webp" width="292" alt="海湾落日，大连"></a><br><strong>海湾落日</strong>　大连 | <a href="../public/covers/valley.webp"><img src="../public/covers/valley.webp" width="292" alt="雪山秋色，九寨沟"></a><br><strong>雪山秋色</strong>　九寨沟 |
| <a href="../public/covers/canal.webp"><img src="../public/covers/canal.webp" width="292" alt="江南水巷，江南水乡"></a><br><strong>江南水巷</strong>　江南水乡 | <a href="../public/covers/fuji.webp"><img src="../public/covers/fuji.webp" width="292" alt="樱花富士，富士山"></a><br><strong>樱花富士</strong>　富士山 | <a href="../public/covers/paris.webp"><img src="../public/covers/paris.webp" width="292" alt="塞纳河畔，巴黎"></a><br><strong>塞纳河畔</strong>　巴黎 |
| <a href="../public/covers/lake.webp"><img src="../public/covers/lake.webp" width="292" alt="湖畔春色，湖心亭"></a><br><strong>湖畔春色</strong>　湖心亭 |  |  |

这组插画以场景命名。譬如，搜索「大连」既能找到目的地系列的星海湾，也能找到经典系列的海湾落日。

## 插画制作与使用

封面使用 ImageGen 生成，再经裁切、检查和 WebP 压缩。画面采用横向旅行海报构图，右侧保留地标，左侧为旅程名称和日期预留空间。地标、色彩与季节属于艺术化表现，不作为实景或路线依据。

- [纸飞机图标](../public/mark.svg) 用 SVG 单独绘制，安装图标为不同尺寸的 PNG。
- [封面文件](../public/covers/)随程序离线安装。选择、收藏和检索均在设备上完成，运行时无需生成图片。
- [图鉴索引](../src/cover-catalog.ts) 为每张图保留固定编号、地区、名称、场景及别名。备份引用固定编号，新增封面时应保留旧编号与文件。
- [图库测试](../tests/covers.test.ts) 检查插画文件、编号、搜索和备份兼容性。
