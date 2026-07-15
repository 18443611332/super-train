# Precision Annotation Studio

一个适合在 **VS Code** 中继续编辑维护的本地 Web 标注项目，目标是服务你个人自用的精细图片标注工作流。

## 当前能力
- 导入本地图片
- 导入整个图片文件夹（批量模式）
- 2D 矩形框标注
- 多边形标注
- 3D 立方框（伪 3D cuboid）标注
- 缩放 / 平移 / 选择 / 调整尺寸
- 遮挡、截断、疑难属性
- 图片级属性：时间、天气、场景
- 浏览器端启发式 AI 预标注
- 直接接入 YOLO 本地推理
- 批量文件夹自动跑 YOLO
- 批量导出整批 JSON
- 导入外部 AI 结果 JSON
- AI 候选复核状态管理
- 本地质检规则提示
- 浏览器本地保存
- JSON 导出

## 重要说明
这版已经接入了 **AI 预标注框架**，但要分清三类：

1. **内置启发式预标注**
   - 不需要 key
   - 不需要联网
   - 适合快速生成候选框
   - 不能等同于真正的高精度识别模型

2. **YOLO 本地推理**
   - 不需要 key
   - 不依赖云接口
   - 需要你自己的电脑先安装 Python 和 `ultralytics`
   - 适合把 YOLO 检测结果直接打回网页继续人工修正

3. **批量文件夹模式**
   - 适合一次导入一个图片目录
   - 可逐张切换查看和继续人工修正
   - 可一键批量跑 YOLO
   - 可导出整批 JSON
   - 内置“内部通过率”参考指标，目标可对齐 90%

## 目录文件
- `index.html`：界面结构
- `styles.css`：样式
- `app.js`：标注逻辑、交互、AI 预标注、导出
- `yolo-bridge.js`：网页到本地 YOLO 服务的调用逻辑
- `batch-bridge.js`：批量文件夹导入、切换、批量 YOLO、整批导出
- `consistency.js`：车辆五帧尺寸锁定、标准帧、贴地同步、轨迹 ID 与时序规则检查
- `yolo_local_server.py`：本地 YOLO HTTP 推理服务（供网页直接调用）
- `RULES.md`：参考公开任务页整理的本地规则
- `ai_bridge_template.py`：单次离线导出 JSON 的桥接模板
- `ai-import-example.json`：AI 导入结果示例
- `POINTCLOUD_GUIDE.md`：后续练习 3D 点云的路线图
- `pointcloud_practice_template.py`：Open3D 点云练习模板

## 在 VS Code 中打开
1. 打开 VS Code
2. `File -> Open Folder`
3. 选择目录：
   `C:\Users\Administrator\Documents\Codex\2026-07-15\https-www-yuanjisong-com-job-codex\outputs\annotation-studio-pro`
4. 打开 `index.html`、`app.js`、`styles.css`、`yolo-bridge.js`、`batch-bridge.js` 即可编辑

## 本地运行
### 方式 1：直接双击
直接打开 `index.html`

### 方式 2：本地服务（推荐）
在该目录运行：

```powershell
python -m http.server 4173
```

然后访问：

```text
http://localhost:4173
```

## YOLO 本地推理（无需 key）
### 1）准备本机环境
你的电脑本机需要自行安装：
- Python 3.10+
- `ultralytics`

示例：

```powershell
pip install ultralytics
```

### 2）启动本地 YOLO 服务
在项目目录中打开终端并运行：

```powershell
python yolo_local_server.py
```

默认服务地址：

```text
http://127.0.0.1:8765/predict
```

### 3）单张图片推理
1. 导入图片
2. 在“AI 预标注”面板填写：
   - YOLO 本地服务地址
   - YOLO 模型名 / 本地模型路径（如 `yolov8n.pt` 或你自己的 `best.pt`）
3. 点击“YOLO 本地推理”
4. 系统会把检测结果作为待复核候选框导入
5. 你再手工修正、补框、改标签、导出 JSON

## 批量文件夹自动跑 YOLO
### 1）导入文件夹
点击顶部 **“导入文件夹”**，选择一个包含图片的目录。

### 2）逐张切换
右侧“批量数据集”面板支持：
- 上一张 / 下一张
- 点击某一张图片直接切换
- 查看每张图的待复核数量、规则问题数量、内部通过状态

### 3）一键批量跑 YOLO
点击 **“批量跑 YOLO”** 后，系统会：
- 按文件夹中的所有图片自动依次调用本地 YOLO
- 把候选框写回每张图的标注结果
- 自动统计每张图的待复核状态和内部通过率

### 4）导出整批 JSON
点击 **“导出整批 JSON”**，会输出一个总 JSON，包含：
- 图片名
- 相对路径
- 图片尺寸
- 标注结果
- 图片级属性
- 每张图的内部 QA 结果
- 整体内部通过率

## 关于“90% 通过率”
这版新增的是 **内部质检通过率**，计算逻辑为：
- 图片存在标注结果
- 没有规则问题
- 没有待复核 AI 候选

满足以上条件的图片，会记为“内部通过”。

> 注意：这个指标是你自己项目里的预检指标，适合把工作流往 90% 目标推进；但它 **不等于** 第三方平台最终审核通过率，也不能保证对所有图片都达到 90%。

## 3D 点云后续练习
如果你接下来要继续做 3D 点云技术，请先看：
- `POINTCLOUD_GUIDE.md`
- `pointcloud_practice_template.py`

建议路线：
1. Open3D 读写与可视化
2. 降采样、法向估计、平面分割
3. 聚类与 3D 框拟合
4. 点云 QA 指标设计
5. 再考虑把 2D 标注结果和点云对象关联起来

## 快捷键
- `V` 选择
- `B` 矩形框
- `G` 多边形
- `C` 3D 立方框
- `H` 平移
- `Enter` 完成多边形
- `Delete` 删除选中
- `Esc` 取消当前绘制
- 鼠标滚轮：缩放
## 本次新增：车辆/行人时序规则工作流

### 车辆五帧固定尺寸
1. 导入包含连续帧的图片文件夹。
2. 选中同一辆车，在左侧“时序一致性 / 贴地规则”填写相同的轨迹 ID，例如 `car_001`。
3. 勾选“车辆五帧锁定长宽高”。
4. 选择点云最全的一帧，把当前帧角色设为“标准帧（点云最全）”，点击“设为标准尺寸”。
5. 其他帧选中同一轨迹车辆，点击“贴地同步尺寸”。工具会以当前框底边和底部中心为锚点，应用标准长宽高，减少地线空隙和下沉。

### 行人和骑车人
- 行人不强制五帧尺寸一致。
- 检查头顶和脚背，避免漏点。
- 人骑自行车、人推自行车时，按任务要求把人和自行车都标注；需要时使用 `rider` 作为辅助标签。

### 后视镜与全量目标
- 两侧后视镜不可见时不能漏标车辆，按可见车体和任务语义处理，不凭空拆出不可见细节。
- 任务范围内的所有车辆、行人、骑车人、推车人都要标注。

### 新增导出字段
当前 JSON 会额外记录：
- `trackId`
- `lockSize`
- `frameRole`
- `consistency.vehicleStandards`
- `ruleProfile: vehicle-ground-contact-v1`

> 这些是个人使用的本地预检和一致性辅助，不等于第三方平台的最终审核规则或通过率保证。



## GitHub Pages 在线使用

发布到 GitHub 后，可以通过链接直接使用纯前端标注功能。完整步骤和 YOLO 本地推理限制请查看 [GITHUB_PAGES.md](GITHUB_PAGES.md)。

