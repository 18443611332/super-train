# GitHub Pages 发布说明

这个项目是**纯前端静态 Web 项目**，不需要 `npm install`、数据库或 API Key 就能发布到 GitHub Pages。

## 一、最快发布方式

### 1. 创建 GitHub 仓库

在 GitHub 新建一个仓库，例如：

```text
annotation-studio-pro
```

个人自用时，建议先建为 **Private**；如果你的 GitHub 账号/套餐不允许私有仓库发布 Pages，再改为 Public。

### 2. 上传项目内容

把本目录中的**所有文件和文件夹内容**上传到仓库根目录，必须保证仓库打开后能直接看到：

```text
index.html
styles.css
app.js
consistency.js
batch-bridge.js
yolo-bridge.js
.nojekyll
```

不要再套一层 `annotation-studio-pro` 文件夹。也就是说，`index.html` 必须位于仓库根目录。

### 3. 开启 GitHub Pages

进入仓库：

```text
Settings → Pages
```

在 `Build and deployment` 中选择：

```text
Source: Deploy from a branch
Branch: main
Folder: / (root)
```

点击 `Save`，等待 GitHub 完成发布。随后页面会显示一个访问地址，格式通常类似：

```text
https://你的用户名.github.io/仓库名/
```

## 二、发布后哪些功能可以直接用

通过 Pages 链接打开后，可以直接使用：

- 手动导入图片
- 2D 框、多边形、伪 3D 立方框
- 逐帧切换和批量文件夹导入（需要浏览器允许选择本地文件夹）
- 车辆贴地、五帧尺寸一致、标准帧等本地规则
- 浏览器本地保存
- JSON 导出和导入
- 内置启发式预标注

图片和标注默认留在当前浏览器中，不会自动上传到 GitHub。

## 三、YOLO 本地推理的限制

GitHub Pages 只能托管网页文件，不能替你运行本机的 Python 和 `best.pt` 模型。

因此：

- **不用 YOLO**：直接打开 Pages 链接即可使用。
- **使用 YOLO 本地推理**：本机仍需启动 `yolo_local_server.py`，模型也放在本机；网页中的服务地址填写：

```text
http://127.0.0.1:8765/predict
```

如果浏览器因 HTTPS/本地网络安全策略阻止 Pages 页面访问本机服务，就在本机用 `python -m http.server 4173` 打开项目，或者把 YOLO 服务部署到一个带 HTTPS 和鉴权的远程服务器。不要把 `best.pt` 或任务原图放进公开仓库。

## 四、重要安全提醒

不要上传以下内容：

- 数加加/其他平台的原始任务图片
- 导出的标注 JSON
- 个人账号、任务链接、客户数据
- 私有 YOLO 模型 `best.pt`
- 含密钥的配置文件

代码可以放 GitHub，但任务数据应保存在本地或私有存储中。

## 五、换电脑使用

换电脑后有两种方式：

1. **只做手动标注**：直接打开 GitHub Pages 链接，不需要复制代码。
2. **要用本地 YOLO**：还需要在新电脑安装 Python、`ultralytics`，并准备模型文件，然后启动 `yolo_local_server.py`。

GitHub Pages 链接只负责网页；它不会自动携带浏览器里的本地图片、标注结果或 YOLO 模型。
