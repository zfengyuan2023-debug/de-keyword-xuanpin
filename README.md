# 德国站关键词选品

James 每天审阅亚马逊德国站（amazon.de）厨房 / 家居生活关键词的内部工具。词库来自卖家精灵德国站（`marketId=4`，近 30 天），并且已经按硬条件筛过：

- 月搜索量 > 3000
- 商品数 < 1000

页面是简体中文。搜索量、商品数和其他指标按数据文件原样保存，程序不会改数字，也不会在缺少图片时编造商品图。

线上页面：<https://zfengyuan2023-debug.github.io/de-keyword-xuanpin/>

词库是构建时打进静态页面的 `data/keywords.json`（2026-11-30 的 1229 条卖家精灵关键词）。GitHub Actions 在推送到 `main` 后构建并发布到 GitHub Pages。站点路径是 `/de-keyword-xuanpin/`。

## 本地运行

在仓库根目录执行：

```bash
npm install && npm run dev
```

浏览器打开 <http://127.0.0.1:3847/de-keyword-xuanpin/>。

静态导出：

```bash
npm run build
```

产物在 `out/`。本地预览时也要带上 `/de-keyword-xuanpin/` 前缀，因为页面和静态资源都按项目站点路径生成。

## 每天怎么更新

日更任务只需要交出一份 JSON，不用改网站代码。要让 GitHub Pages 上的每个人都看到新词库，把文件放进 `data/inbox/`，文件名里带日期，然后：

```bash
npm run ingest
```

或指定文件：

```bash
npm run ingest -- data/inbox/keywords-2026-12-01.json
```

再把更新后的 `data/keywords.json` 提交到 `main`。Actions 会重新构建并发布。浏览器里的已查看、做、不做不在这个文件里，所以这次发布不会清掉它们。

页面上的「导入今日关键词」用同一套合并规则，但只改这台浏览器看到的列表，方便先看一天的数据。它不会写回仓库。

默认是合并：

- 新关键词追加进来，记为未查看。`first_seen` 与这份数据的日期相同才显示「新」，按文件里的日期，不看当天是哪一天。
- 已有关键词（同一市场 + 同一关键词）只更新搜索量、商品数和其他指标。
- 已查看、做、不做一律不动。

如果这份 JSON 是当天的完整合格名单，想让列表跟它对齐，而不是一直累积旧词：

```bash
npm run ingest -- --replace data/inbox/keywords-2026-12-01.json
```

不在新文件里的词会从列表拿掉，但它们的决定仍留着。以后同一个关键词再出现，已查看和做/不做会接回去。

空文件或没有任何可用关键词时，词库不会被改写。

## 日更 JSON

根节点可以是数组，也可以是带 `keywords`（或 `items` / `rows` / `data`）的对象。推荐带上日期和市场：

```json
{
  "snapshot_date": "2026-12-01",
  "market_id": 4,
  "source": "SellerSprite",
  "market": "amazon.de",
  "period": "last_30_days",
  "keywords": [
    {
      "keyword": "示例关键词",
      "translation_zh": "中文译名",
      "monthly_search_volume": 4200,
      "product_count": 180,
      "image_url": null,
      "amazon_de_search_url": "https://www.amazon.de/s?k=示例关键词",
      "rating": "A",
      "is_new": true,
      "supply_demand_ratio": 0.043,
      "mid_price_eur": 19.99,
      "monthly_purchases": 600,
      "mom_growth": 12.5,
      "yoy_growth": -3.2,
      "product_direction": "蛋糕模具"
    }
  ]
}
```

上面的数字只说明字段形状，不会被写进词库。

必填：`keyword`、`monthly_search_volume`、`product_count`。缺搜索量或商品数的行会跳过，不会补一个假数字。`image_url` 可以是 `null`。没有 `amazon_de_search_url`，或链接不是 `https://www.amazon.de` 时，会生成对应的亚马逊搜索链接。

也认这些别名，以及中文键：`关键词`、`月搜索量`、`商品数`、`翻译`、`图片`、`供需比`、`中位价`、`月购买量`、`环比`、`同比`、`评级`、`产品方向`。英文别名包括 `searches`、`products`、`translation`、`median_price`、`purchases`、`growth_mom`、`growth_yoy`。

日期优先用 `snapshot_date`，否则从文件名里的 `YYYYMMDD` 或 `YYYY-MM-DD` 取，再否则用欧洲/柏林的当天。

身份是 `市场编号|规范化关键词`。规范化会去掉首尾空白、把连续空白收成一个，再按德语小写比较。所以 `Kuchen Form` 和 `kuchen  form` 是同一个词，决定不会分成两份。

环比、同比按比例保存并显示（`0.0612` 为 +6.1%，`1.24` 为 +124.0%）。搜索量和商品数原样保存，不做换算。

## 审阅

- 打开关键词，或点「标为已查看」，或点「亚马逊搜索」，都会记成已查看。可以再标回未查看。
- 「做」和「不做」可以改，再点一次当前标签会清除。打上做或不做时会同时记为已查看。
- 筛选：未查看 / 已查看，做 / 不做 / 未标记，评级 S/A/B，只看今天新出现的词。
- 可按月搜索量、商品数、供需比、中位价、关键词排序。列表每页 40 条，窄屏用卡片。
- 没有 `image_url` 或图片打不开时，显示「暂无图片」，不会留一个裂开的图。

## 决定存在哪里

公开网站是静态的，没有服务器可以写入。已查看、做、不做存在这台浏览器的 `localStorage`（键 `de-keyword-desk.decisions.v1`），和词库分开。刷新页面、重新打开、重新部署、更新 `data/keywords.json` 都不会清掉这些决定。

页头「决定备份」可以导出 JSON，也可以再导回来。导入按关键词合并，同一条用较新的 `updated_at`。

命令行 `npm run ingest` 仍然只改 `data/keywords.json`，不改决定。浏览器里的「导入今日关键词」也只改这台浏览器看到的词库（键 `de-keyword-desk.catalog.v1`），并绑在当前这份词库的更新时间上。下次发布的词库时间变了，页面改用新词库，决定还在。

本地脚本如果要用文件保存决定，`data/decisions.json` 仍和词库分开，给 `npm test` 和 `npm run ingest` 用。静态页面不会读取这个文件，所以提交它不会变成别人的审阅记录。

## 检查

```bash
npm test
```
