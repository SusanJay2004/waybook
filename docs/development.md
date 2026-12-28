# 开发与发布

[返回沿途](../README.md)　·　[数据与隐私](privacy.md)　·　[访问验证](availability.md)

## 本地构建

使用 Node.js 24 和 npm。在仓库根目录安装依赖、测试并生成生产构建。

```sh
npm ci
npm test
npm run build
npm run preview
```

开发时用 `npm run dev`。开发模式不注册离线程序，核心账本无需后端。离线程序、设备加密和相机功能需要 HTTPS 或 localhost。

## 项目结构

| 位置 | 职责 |
| --- | --- |
| [src/model.ts](../src/model.ts) | 账目、分摊、日期和备份校验 |
| [src/store.ts](../src/store.ts) | IndexedDB 事务、版本冲突检查和本机历史 |
| [src/quick.ts](../src/quick.ts) | 多行账目解析与重复提示 |
| [src/cover-catalog.ts](../src/cover-catalog.ts) | 目的地、场景、搜索别名与稳定编号 |
| [src/useOffline.ts](../src/useOffline.ts) | 版本发现、空闲时切换与界面恢复 |
| [src/vault.ts](../src/vault.ts) | 密钥派生、快照加密和传输 |
| [src/reconcile.ts](../src/reconcile.ts) | 上次快照、本机记录与云端记录的三方合并 |
| [src/useCloud.ts](../src/useCloud.ts) | 设备连接、网络恢复和合并事务 |
| [cloud/](../cloud/) | 加密快照的独立存储服务 |

## 程序更新

[GitHub Actions](../.github/workflows/pages.yml) 在主分支的程序文件变更时运行测试和构建，只将 `dist/` 发布到 GitHub Pages。页面使用相对路径，支持部署到子目录。

[构建脚本](../scripts/cache.mjs) 对程序文件和封面包计算 SHA-256，给 HTML 和 [Service Worker](../scripts/worker.js) 写入同一构建编号。安装时逐项比对，优先复用已校验的旧封面。只有新资源完整且界面空闲时才切换。清理范围限于当前应用作用域下自己的静态缓存。

数据升级保持原网站来源、应用路径和数据库名称。若更换域名，请先导出 JSON，或通过已配置的私人云同步迁移。

## 自行部署同步服务

主应用可完全离线记账。需要在自己的域名提供同步时，请部署独立的 [Netlify Functions](https://docs.netlify.com/build/functions/overview/) 服务，使用项目级 [Netlify Blobs](https://docs.netlify.com/build/data-and-storage/netlify-blobs/) 保存密文。

1. 为同步服务创建单独的 Netlify 项目。设置运行时环境变量 `WAYBOOK_ORIGIN` 为前端的 HTTPS 来源，仅含协议、主机和可选端口，不加路径或末尾斜线。项目入口必须允许应用发起跨域请求。
2. 在前端 [src/vault.ts](../src/vault.ts) 配置自己的 `/api/v1/vault` 地址，在 [index.html](../index.html) 的 `connect-src` 中同步替换来源。更新 [服务入口](../cloud/public/index.html) 的应用链接。
3. 在 `cloud/` 安装独立依赖。用已登录的 Netlify CLI 将目录绑定到自己的项目后发布。

```sh
cd cloud
npm ci
netlify link
netlify deploy --prod --no-build --dir public --functions netlify/functions
```

4. 检查 `GET /api/v1/status` 返回协议版本 1，确认未提供凭证时 `GET /api/v1/vault` 返回 401。重新构建前端，用虚构旅程验证创建、配对、断网重连和删除。

前端发布与服务发布相互独立。前端无需 Netlify 管理令牌。不要把登录凭证、同步码或真实备份写入仓库、构建变量或测试日志。

## 浏览器回归

生产构建完成后，使用 Python 3.11 以上版本、Python Playwright 与 WebKit，或使用已安装的 Microsoft Edge。以下命令在仓库根目录执行。

```sh
python -m pip install playwright
python -m playwright install webkit
python tests/flows.py --engine webkit
python tests/gallery.py --engine webkit
python tests/updates.py --engine webkit
python tests/sync.py --engine webkit
```

- [离线与记账](../tests/flows.py) 在 WebKit 中启动临时站点，随后关闭站点并验证离线重载。Chromium 版本需要另开终端运行 `python tests/serve.py`。截图脚本 `python tests/screens.py` 也使用该服务。
- [插画图库](../tests/gallery.py) 检查图片摘要与解码。加 `--engine chromium --break-pack` 验证图包损坏时的单图回退。
- [更新测试](../tests/updates.py) 使用隔离目录模拟连续版本。可加 `--from-build <旧构建目录>` 检查 1.2 或更高版本的真实升级，1.1 使用 `--legacy <旧构建目录>`。
- [设备同步](../tests/sync.py) 默认使用两个隔离浏览器环境和内存服务。Chromium 路径通过虚拟视频流读取真实生成的二维码。仅在明确测试在线版本时附加 `--live`，该选项会用虚构数据建立并删除临时云端账本。

## 本机迁移文件

小型 JSON 备份可生成独立的安装与扫码页。输入与输出应放在仓库之外。

```sh
npx tsx scripts/transfer.ts ../backup.json ../install.html https://susanjay2004.github.io/waybook/
```

生成的页面包含可读的个人账目，只适合在可信设备上使用。请勿发布到静态站点或附在公开问题报告中。
