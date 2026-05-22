# HyperFrames 新会话输入包

把下面整段发到一个**新会话**里，并在第一条消息就带上插件：

```text
[@hyperframes](plugin://hyperframes@openai-curated)

基于本地项目 `/Users/alucard/Documents/小程序`，为“柏艺纺织小程序”创建一支 30 秒、16:9 的宣传视频 composition，并输出可直接渲染的 HyperFrames 工程文件。

请先阅读这些本地文件作为创意与功能上下文：
- `/Users/alucard/Documents/小程序/README.md`
- `/Users/alucard/Documents/小程序/hyperframes/baoyi-promo/creative-brief.md`
- `/Users/alucard/Documents/小程序/hyperframes/baoyi-promo/hyperframes-prompt.txt`

请重点体现本项目这些真实功能：
- 小程序首页：轮播图、分类入口、新品展示
- 搜索：支持按款号、名称、色系、类别搜索
- 分类页：左侧分类切换，右侧产品列表联动
- 主推榜单：重点产品展示
- 商品详情：产品图、结构化尺寸表、检测报告、下载全部图片
- 色卡页：按款号查色卡
- Web 后台：产品管理、首页维护、主推榜单、公司介绍、结构化尺寸表、检测报告维护

创作要求：
- 风格：高级、简洁、专业、纺织行业质感
- 节奏：前 5 秒抓注意，中段快速展示功能，结尾品牌收束
- 配色：奶白、暖灰、深炭、浅金
- 字幕：企业感，干净克制
- 转场：柔和推移 + 轻微模糊过渡
- 画面：手机端展示小程序，桌面端展示后台
- 语言：中文

请直接完成这些事：
1. 生成 HyperFrames composition 初稿
2. 生成需要的 HTML / CSS / JS 文件
3. 如需素材占位，先使用简洁占位图形与文本，不要阻塞工程生成
4. 告诉我渲染命令
5. 告诉我输出文件会放在哪里

如果需要进一步迭代，请优先给我一个可预览、可 render 的第一版，而不是只给策划说明。
```

## 你也可以补一句

如果你想让它更像产品发布片，可以在上面最后再加一句：

```text
请做得更像高端面料品牌发布短片，不要像通用 SaaS 广告。
```

## 期望产物

理想情况下，新会话里的插件应帮你生成类似这些文件：

- `index.html`
- `assets/`
- `package.json` 或 HyperFrames 工程配置

以及给你类似下面的命令：

```bash
npx hyperframes preview
npx hyperframes render --output baoyi-promo.mp4
```
