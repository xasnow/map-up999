# 中国地图拼图

省级拼图 / 大区拼图 / 市级识别三种模式的中国地理互动教学游戏。

- 边界数据：DataV.GeoAtlas（高德开放平台行政区划数据）
- 河流：Natural Earth 经境内裁剪（仅保留中国河段，界河沿国境线）
- 山峰海拔：官方公布高程
- 仅供学习交流；正式发布请使用自然资源部标准地图（带审图号）

线上地址：<https://map.up999.cn>

## 本地运行

纯静态页面，直接用任意静态服务器打开根目录即可，例如：

```bash
npx serve .
# 或
python -m http.server
```

## 目录说明

- `index.html` / `app.js` / `style.css` — 页面与交互
- `data/provinces.js` / `data/cities.js` / `data/geo.js` — 地理数据（由 `data/build*.cjs` 生成）
- `data/build*.cjs` / `data/fetch.cjs` — 数据构建脚本（需 Node.js）
- `CNAME` — GitHub Pages 自定义域名 map.up999.cn
