# 子页面目录重构 + 本地写文章系统

## Context

当前站点是纯静态 GitHub Pages 个人站，博客主题页（游戏美术、计算机图形学、UnrealEngine、UnityEngine）共用 `assets/SubPage/Blog/` 下的页面与 `blog.json` 数据，卡片只支持飞书外链，无法在站内写文章，目录也没有按子页面拆分。

本次目标：
- 五个主页面（关于我、游戏美术、计算机图形学、UnrealEngine、UnityEngine）各自独立目录。
- 四个知识子页支持独立写作页：富文本输入、粘贴截图、保存为新卡片，文件直接写入本地项目目录。
- 保留飞书卡片链接及其“分类链接管理”功能。
- 所有子页面统一加上主页页脚。
- 主题页卡片改为桌面 4 列、自动换行，首屏最多 3 行（12 张），底部“查看更多”分批加载。

已确认的产品选择：每个子页面独立目录；File System Access API 直接写本地目录；独立写作页；仅四个知识子页支持写文章。

## 目标目录结构

```
assets/SubPage/
├── About/
│   └── index.html                    # 由 About/About.html 移入
├── GameArt/
│   ├── index.html                    # 由 Blog/GameArt.html 移入
│   ├── cards.json                    # 本主题卡片清单
│   └── cards/<slug>/
│       ├── index.html                # 文章详情页（写作页生成）
│       ├── cover.webp                # 可选封面
│       └── images/                   # 正文截图
├── Graphics/…                        # 同上
├── UnrealEngine/…                    # 同上
├── UnityEngine/…                     # 同上
└── Blog/
    ├── TechBlog.html                 # 分类总览，保留
    ├── BlogEditor.html               # 飞书链接管理，保留并修复
    └── Writer.html                   # 新增：独立写作页
```

四个主题页仍保持 3 层深度，`<base href="../../../">` 可原样保留；文章详情页为 5 层，**不使用 base**，全部用显式相对路径。

## 数据约定

`<Topic>/cards.json`：

```json
{
  "schemaVersion": 1,
  "cards": [
    {
      "id": "2026-12-04-material-basics",
      "slug": "2026-12-04-material-basics",
      "title": "材质基础",
      "summary": "……",
      "date": "2026-12-04",
      "tags": ["材质"],
      "cover": "cards/2026-12-04-material-basics/cover.webp",
      "url": "cards/2026-12-04-material-basics/index.html",
      "source": "local"
    }
  ]
}
```

- `url`、`cover` 均相对主题目录；主题页用 `new URL(entry.url, location.href)` 解析，避免 `<base>` 把相对路径解析到站点根。
- 主题页合并：`cards.json` 本地卡片 + `blog.json` 该分类的飞书卡片；按日期降序，保留 `source` 字段用于展示差异。
- 筛选分类 = `blog.json` 的 `filters` ∪ 所有卡片标签。

`blog.json` 为四个分类新增 `dir` 字段，并更新 `page`：

- `art` → `assets/SubPage/GameArt/index.html`，`dir` → `assets/SubPage/GameArt`
- `graphics` → `assets/SubPage/Graphics/index.html`
- `UnrealEngine` → `assets/SubPage/UnrealEngine/index.html`
- `UnityEngine` → `assets/SubPage/UnityEngine/index.html`

## 实施步骤

### 1. 修复现有飞书链接管理（低风险，先做）

- `assets/js/BlogEditor.js`：删除“分类必须恰好 6 个”的硬校验，改为非空校验，保留下载 `blog.json` 的现有流程。
- `assets/SubPage/Blog/BlogEditor.html`：同步移除“6 个分类”文案（若有）。

### 2. 目录迁移与链接修复

- 移动文件：
  - `assets/SubPage/About/About.html` → `assets/SubPage/About/index.html`
  - `assets/SubPage/Blog/GameArt.html` → `assets/SubPage/GameArt/index.html`
  - `assets/SubPage/Blog/Graphics.html` → `assets/SubPage/Graphics/index.html`
  - `assets/SubPage/Blog/UnrealEngine.html` → `assets/SubPage/UnrealEngine/index.html`
  - `assets/SubPage/Blog/UnityEngine.html` → `assets/SubPage/UnityEngine/index.html`
- 更新所有引用：
  - `index.html` 导航与 “More About Me” 链接。
  - `assets/data/blog.json` 的 `page`。
  - `About/index.html` 内部锚点链接（`About.html#…` → `index.html#…`）。
  - 用全局搜索确认 `Blog/GameArt.html`、`Blog/Graphics.html`、`Blog/UnrealEngine.html`、`Blog/UnityEngine.html`、`About/About.html` 无残留。
- 新增四个 `<Topic>/cards.json`（空 `cards` 数组）。

### 3. 共享页脚（所有子页面）

新增：
- `assets/css/site-footer.css`：中性深色页脚，含社交胶囊行 + 三栏横条（品牌+头像、格言“生命不息，学习不止”、版权），适配窄屏。
- `assets/js/site-footer.js`：
  - 用 `document.currentScript.src` 计算站点根，不依赖 `<base>`。
  - 注入 `<link>` 与页脚 DOM，带 `data-site-footer` 防止重复。
  - 年份自动更新；回到顶部用 JS 处理（不用 `href="#top"`，避免被 base 解析）。
- 在除首页外的所有子页面 `</body>` 前加入 `<script src="assets/js/site-footer.js"></script>`：
  About、四个主题页、TechBlog、BlogEditor、Writer、Project（2）、Protfolio（4）、Library（5）。

### 4. 主题页数据层与 4 列分页

修改 `assets/js/blog-topic.js`：
- 并行加载 `blog.json` 与 `new URL('cards.json', location.href)`；本地清单失败时静默降级为只显示飞书卡片。
- 合并、排序、去重；筛选分类取并集；搜索同时匹配标题/摘要/标签/正文摘要。
- 分页：`PAGE_SIZE = 12`；筛选或搜索变化重置为 12；“查看更多”每次追加 12；无更多时隐藏按钮。
- 有封面的卡片渲染 `.blog-card-cover`；本地卡片 `href` 使用解析后的绝对 URL，飞书卡片保持新标签打开。
- 空态区分“无匹配”和“暂无内容”。

修改 `assets/css/TechBlog.css`：
- `.blog-topic-page .blog-list` 桌面 4 列；≤1200px 3 列；≤960px 2 列；≤640px 1 列。
- `.blog-card` 取消过大最小高度，改为内容自适应；新增封面样式；`nth-child(3n+2)` 紫色描边改为中性色或 `4n+2`。
- 新增 `.blog-more` / `.blog-more-btn` 样式。

修改四个主题页 HTML：
- 导航右侧新增“写文章”入口：
  `assets/SubPage/Blog/Writer.html?topic=art`（各页对应 key）。
- 底部 `.blog-back`（“查看全部分类”）替换为“查看更多”按钮，指向分页加载；导航右侧仍保留“全部分类”链接。
- 保留 Unity 页的工具卡与 Shader 手册弹窗。

### 5. 文章详情页模板与样式

- 在 `TechBlog.css` 增加 `.blog-article-page` 样式：返回主题、标题、日期/标签、封面、正文排版（标题、段落、列表、引用、代码、图片）、页脚间距。
- 详情页由写作页生成，结构：
  - `<head>`：标题、description、favicon、`../../../../../assets/css/SubPageStyle.css`、`../../../../../assets/css/TechBlog.css`。
  - 顶部“← 返回主题”，正文 `<article>`，底部脚本 `../../../../../assets/js/site-footer.js`。
  - 图片引用 `./images/<name>`，封面 `./cover.webp`。

### 6. 独立写作页

新增：
- `assets/SubPage/Blog/Writer.html`：全屏写作页，`<base href="../../../">`，含标题/目录名/摘要/标签/封面/正文编辑器/连接目录/保存状态。
- `assets/css/blog-writer.css`。
- `assets/js/article-writer.js`：
  - 从 `?topic=` 读取主题，匹配 `blog.json` 的 `dir`。
  - 富文本工具栏：标题、加粗、斜体、下划线、删除线、列表、引用、代码、链接、插入图片；正文 `contenteditable`。
  - 图片：文件选择、拖拽、剪贴板粘贴；预览用 Blob URL，保存时写入 `images/`。
  - 目录连接：`showDirectoryPicker({mode:'readwrite'})` 必须在点击事件同步阶段调用；句柄存 IndexedDB；每次使用前 `queryPermission`/`requestPermission`；校验所选目录含 `assets/data/blog.json`。
  - 保存流程：校验 → 创建 `assets/SubPage/<Topic>/cards/<slug>/` 与 `images/` → 写入封面/正文图片 → 清理并序列化正文 → 写入详情页 `index.html` → 读取并更新主题 `cards.json` → 提示刷新/打开新文章。
  - slug 校验（小写字母/数字/连字符），默认“日期-时间”生成；已存在时二次确认覆盖。
  - HTML 转义标题/摘要；清洗粘贴 HTML（移除 script/iframe/on* 属性等）。
- 写作页文案明确：文件写入本地项目目录，部署上线仍需自行 `git push`。

### 7. 收尾

- 更新 `BlogEditor` 与 `TechBlog` 中指向主题页的路径（由 `blog.json` 驱动，无需硬编码）。
- 检查所有子页面导航仍为“返回主页”。

## 关键风险与约束

- **`<base>` 陷阱**：所有相对 URL（fetch、crypto、卡片链接）必须用 `new URL(..., location.href)` 或显式路径；回到顶部不能用 `#top`。
- **File System Access**：仅 Chrome/Edge 的安全上下文（https/localhost）可用；必须在用户手势同步阶段调用 `showDirectoryPicker`；写入不是原子操作，先写图片、最后写清单。
- **部署语义**：写入只修改本地磁盘，GitHub Pages 需手动提交推送；旧 URL 会变化。
- **空目录不被 Git 跟踪**：`cards.json` 必须创建；每篇新卡片自带 `index.html`。
- **分页**：筛选/搜索后必须重置为 12 条，避免“查看更多”状态错乱。

## 验证

启动本地服务（`py -m http.server 8123 --bind 127.0.0.1`，非沙箱），浏览器验证：

1. 新路由 200：`/assets/SubPage/About/index.html`、四个主题 `index.html`；无 console 报错/404。
2. 主题页：4 列布局；临时在 `cards.json` 放入 13+ 条 fixture，确认首屏 12 条、“查看更多”追加、筛选/搜索后重置、空态正确；完成后移除 fixture。
3. 本地卡片进入详情页，路径正确；飞书卡片新标签打开。
4. 所有子页面页脚只出现一次，年份、社交链接、返回主页正确。
5. BlogEditor 能加载 7 个分类并下载 `blog.json`。
6. 写作页：表单校验、图片预览、目录选择器弹出（自动化只能验证到弹出/取消）；真实保存需手动选一次项目根目录，检查 `cards/<slug>/` 下 `index.html`、`cover.webp`、`images/` 与主题 `cards.json` 是否正确写入，再刷新主题页确认新卡片出现。