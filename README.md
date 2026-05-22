# 柏艺纺织小程序方案

## 项目结构

- `mini-program/`: 微信小程序前端
- `admin-web/`: Web 管理后台
- `cloudfunctions/`: 云开发云函数

## 页面说明

1. 首页：轮播图、毛纱品种分类、新品上架
2. 分类：左侧栏目切换，右侧显示商品列表
3. 榜单：按主推榜单图文块展示
4. 色卡：按款号搜索色卡
5. 关于：公司简介与联系方式

## 关键词自动归类

后台录入产品时，可以根据关键词推荐分类。建议采用：

- 系统自动推荐分类
- 管理员手动确认与修正
- 保存最终分类到 `products.categoryIds`

## 云开发集合建议

- `site_meta`
- `categories`
- `products`
- `color_cards`

## 启动

1. 用微信开发者工具导入项目根目录 `/Users/alucard/Documents/小程序`
2. 在小程序中把 `mini-program/app.js` 里的 `envId` 改成你的云开发环境 ID
3. 上传并部署 `cloudfunctions/` 里的云函数
4. 先执行 `seedData` 初始化演示数据
5. 浏览器打开 `admin-web/index.html` 使用后台
