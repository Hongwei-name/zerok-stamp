# ZeroK Stamp

ZeroK Stamp 是一个在本机运行的 PDF 批量盖章工具，面向桌面浏览器。可导入多份 PDF 或 ZIP，在预览中调整章位，盖章后打包下载。

## 功能

- 导入 PDF 或含 PDF 的 ZIP，逐份预览和翻页。
- 在预览页点击放章、拖拽调整位置、设置尺寸或删除章位。每份合同的手动章位独立记录。
- 支持甲方公章、乙方公章和甲方代表章，可单独上传骑缝章图片。多页合同默认自动加盖骑缝章。
- 可按页码和印章类型设置模板。没有手动章位时按模板盖章，模板为空时默认在末页加盖甲方公章。
- 成功盖章的文件打包为 ZIP。部分文件处理失败时，ZIP 内包含「盖章失败.txt」。全部失败时在页面显示原因。

## 环境要求

Node.js 20 或更高版本及 npm。盖章由 Node.js 处理，无需配置 Java 或主系统。

## 启动

```powershell
git clone https://github.com/Hongwei-name/zerok-stamp.git
cd zerok-stamp
npm ci
npm start
```

在浏览器打开 [http://127.0.0.1:3177/](http://127.0.0.1:3177/)。如端口被占用，启动前设置 `STAMP_PORT`。默认只监听本机地址。

## 部署

解压部署包，在包含 `package.json` 的目录运行以下命令。此应用需要运行 Node.js 服务。

```bash
npm ci --omit=dev --omit=optional
STAMP_ORIGIN=https://stamp.example.com npm start
```

将域名替换为实际站点地址，配置反向代理将该域名根路径转发到 `http://127.0.0.1:3177`，并保留浏览器发送的原始 `Host` 请求头。代理应允许最多 128 MiB 的请求正文。代理与 Node.js 服务位于不同容器时，可用 `STAMP_HOST=0.0.0.0` 监听容器网络。在反向代理层配置访问控制，应用本身没有登录功能。

## 盖章步骤

1. 在「员工签字原件」中选择 PDF 或 ZIP，可以多选。单批最多处理 100 份 PDF，解包后总大小不超过 95 MiB，单份 PDF 不超过 8 MiB、最多 100 页。
2. 上传对应的 PNG 或 JPEG 印章图。骑缝章默认使用甲方公章，也可上传专用图片。
3. 在右侧预览中放章，或展开「模板要求与自动盖章设置」。模板每行填写一个章位，例如 `12 甲方公章`，表示在第 12 页盖甲方公章。
4. 点击「批量盖章并下载」。页面会显示盖章成功与失败数量。

盖章会生成新的 PDF 文件。若原件含证书数字签名，输出 PDF 可能使签名失效，请保留原件。

## 命令行模式

将 PDF 放入项目目录下的 `input/`，并将甲方公章保存为项目根目录的 `stamp.png`，然后运行 `npm run stamp`。盖章后的 PDF 写入 `output/`，归档写入 `stamped-files.zip`。

界面采用 [Posy Laurel 设计规范](DESIGN.md)，设计 Token 位于 [tokens.css](tokens.css)。
