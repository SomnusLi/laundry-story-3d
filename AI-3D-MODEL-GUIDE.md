# AI 3D 服装模型生成与一键接入指南

游戏现已内置 **自定义 `.glb` 即时导入试洗功能**，你可以直接用免费 AI 3D 生成工具（推荐 **Tripo3D**、**Meshy**、**腾讯混元 3D**）批量生成平铺写实衣物 `.glb`，直接拖进游戏窗口试洗，满意后一键永久替换进游戏！

---

## 一、 9 大分类 AI 3D 生成提示词（可直接复制）

> **通用后缀建议**：统一加上 `, flat lay on table, soft natural fabric folds, clean quad topology, game asset, PBR, no mannequin`（确保生成的是**平铺在桌面的自然衣物**，而不是套在假人身上的硬立体模型）。

| 分类 | 建议文件名 | 推荐英文提示词（AI 3D 识别最准） |
| :--- | :--- | :--- |
| 👕 T 恤上装 | `tshirt.glb` | `A cotton crewneck t-shirt laid flat on a table, soft natural cloth wrinkles, clean topology, PBR game asset, no mannequin` |
| 👔 商务衬衫 | `shirt.glb` | `A classic long-sleeve dress shirt with collar and buttons laid flat on a table, soft fabric folds, clean UV, PBR game asset` |
| 👖 裤装下装 | `pants.glb` | `A pair of vintage blue denim jeans laid flat on a table, visible pockets and stitching, soft folds, clean topology, PBR game asset` |
| 🧥 外套大衣 | `coat.glb` | `A puffy winter down jacket laid flat on a table, quilted segments and zipper, soft plush volume, clean topology, PBR game asset` |
| 🧶 毛衣针织 | `sweater.glb` | `A cozy cable-knit wool sweater laid flat on a table, ribbed cuffs and hem, soft knit texture, clean UV, PBR game asset` |
| 👟 鞋履潮鞋 | `sneaker.glb` | 已实装 3 款写实开源 GLB（慢跑鞋 / 翻毛皮板鞋 / 空军一号 AF1） |
| 🛋️ 抱枕家纺 | `quilt.glb` | 已实装 Khronos 开源写实丝绒大抱枕；如需棉被可用 `A fluffy quilted duvet blanket folded flat on a table, soft fabric folds, PBR` |
| 🪅 地毯织毯 | `carpet.glb` | `A rectangular vintage Persian rug laid flat with subtle fringes on both ends, slightly curled corners, clean UV, PBR game asset` |
| 🧸 玩偶配饰 | `accessory.glb` | 已实装开源立体棒球帽与毛绒兔子玩偶；如需背包可用 `A canvas school backpack laid flat on a table, pockets and zippers, PBR` |

---

## 二、 两种使用方式

### 方式 1：零代码即时试洗（推荐先测试）
1. 打开根目录 [index.html](index.html)。
2. 点击右上角 **「📂 导入 .glb」**，或者**直接把电脑上的 `.glb` 文件拖进浏览器游戏窗口**。
3. 游戏会自动缩放居中、采样外表面生成随机污渍与残留物，立刻上手刷洗！

### 方式 2：永久替换进游戏打包版
1. 将满意的 `.glb` 放入 `assets/models/` 目录（如 `assets/models/pants.glb`）。
2. 在 `scripts/generate-model-data.mjs` 的 `files` 映射中添加一行并运行：
   ```bash
   node scripts/generate-model-data.mjs
   npm run build
   ```
3. 即可将新模型永久打包进离线单文件 `index.html`！
