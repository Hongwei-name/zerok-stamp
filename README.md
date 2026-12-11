# ZeroK 工具箱

ZeroK 工具箱是一个在本机运行的文件处理工作台，当前包含图标格式转换和 PDF 批量盖章。

## 工具

### 图标格式转换

- 批量转换 PNG、JPEG、WebP、GIF、SVG、TIFF、AVIF、ICO 输入文件。
- 输出 PNG、JPEG、WebP、GIF、TIFF、AVIF 或多尺寸 ICO。
- 转换结果以 ZIP 下载；部分文件失败时，ZIP 内包含「转换失败.txt」。
- 单批最多 100 个文件，总大小不超过 90 MiB，单个文件不超过 20 MiB。

### PDF 批量盖章

- 导入 PDF 或含 PDF 的 ZIP，逐份预览和翻页。
- 在预览页点击放章、拖拽或使用方向键调整位置。每份合同的手动章位独立记录。
- 支持甲方公章、乙方公章和甲方代表章，可单独上传骑缝章图片。多页合同默认自动加盖骑缝章。
- 可按页码和印章类型设置模板。没有手动章位时按模板盖章，模板为空时默认在末页加盖甲方公章。
- 成功盖章的文件打包为 ZIP。部分文件处理失败时，ZIP 内包含「盖章失败.txt」。全部失败时在页面显示原因。

## 环境要求

Node.js 20 或更高版本及 npm。文件处理由本机 Node.js 服务完成，无需配置 Java 或主系统。

## 启动

```bash
git clone https://github.com/Hongwei-name/zerok-stamp.git
cd zerok-stamp
npm ci
npm run build
npm start
```

在浏览器打开 [http://127.0.0.1:3177/](http://127.0.0.1:3177/)。如端口被占用，启动前设置 `STAMP_PORT`。默认只监听本机地址。

### 开发

先启动 Node.js 服务，再在另一个终端启动 Vite：

```bash
npm run server
npm run dev
```

打开 Vite 输出的本机地址。开发代理将盖章、文件导入、图片转换和 PDF.js 请求转发至 `127.0.0.1:3177`。

界面采用 [shadcn-admin](https://github.com/satnaing/shadcn-admin) 的工作台外壳、Shadcn UI 组件和中性色主题改造，MIT 许可见 [SHADCN-ADMIN-LICENSE](SHADCN-ADMIN-LICENSE)。桌面端提供面包屑、`⌘K` 搜索和亮/暗主题切换，主工作区固定在视口内，PDF 页面与左侧设置分别在内部滚动。移动端和桌面端使用独立布局，在 768px 断点切换；盖章移动界面将合同选择、PDF 预览、底部操作栏和设置抽屉分开。验收视口为 390px、768px 和 1440px。头像菜单为视觉演示，不提供账号、计费或登出功能。

## 部署

在包含 `package.json` 的目录运行以下命令。此应用需要运行 Node.js 服务。

```bash
npm ci
npm run build
npm prune --omit=dev
STAMP_ORIGIN=https://stamp.example.com npm start
```

将域名替换为实际站点地址，配置反向代理将该域名根路径转发到 `http://127.0.0.1:3177`，并保留浏览器发送的原始 `Host` 请求头。代理应允许最多 128 MiB 的请求正文。代理与 Node.js 服务位于不同容器时，可用 `STAMP_HOST=0.0.0.0` 监听容器网络。在反向代理层配置访问控制，应用本身没有登录功能。

## 图标转换步骤

1. 选择或拖入图标文件，可多选。
2. 选择输出格式；ICO 会包含 16、32、48、64、128 和 256 px 图像。
3. 点击「转换并下载」获取 ZIP。

输入支持 PNG、JPEG、WebP、GIF、SVG、TIFF、AVIF、ICO；输出支持 PNG、JPEG、WebP、GIF、TIFF、AVIF、ICO。

## 盖章步骤

1. 在「合同文件」中选择 PDF 或 ZIP，可以多选。单批最多处理 100 份 PDF，解包后总大小不超过 95 MiB，单份 PDF 不超过 8 MiB、最多 100 页。
2. 上传对应的 PNG 或 JPEG 印章图。骑缝章默认使用甲方公章，也可上传专用图片。
3. 在预览页放置印章，或填写模板章位。模板每行填写一个章位，例如 `12 甲方公章`，表示在第 12 页盖甲方公章。
4. 点击「批量盖章并下载」。页面会显示盖章成功与失败数量。

盖章会生成新的 PDF 文件。若原件含证书数字签名，输出 PDF 可能使签名失效，请保留原件。

## 命令行模式

将 PDF 放入项目目录下的 `input/`，并将甲方公章保存为项目根目录的 `stamp.png`，然后运行 `npm run stamp`。盖章后的 PDF 写入 `output/`，归档写入 `stamped-files.zip`。
