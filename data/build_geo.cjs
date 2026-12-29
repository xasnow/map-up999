// build_geo.cjs — 生成地貌图层：主要河流 + 著名山峰
// 河流数据源：Natural Earth 10m rivers（公有领域）→ 过滤中国境内主要河流
// 山峰数据：手工整理（约40座名山，坐标为概位，教学用）
// 输出 data/geo.js（window.CHINA_GEO），坐标系与 provinces.js 主图完全一致
const fs = require('fs');
const path = require('path');
const https = require('https');

const RAW = path.join(__dirname, 'china_provinces_raw.json');
const NE_CACHE = path.join(__dirname, 'raw_ne_rivers.json');
const OUT = path.join(__dirname, 'geo.js');
const NE_URLS = [
  'https://cdn.jsdelivr.net/gh/nvkelso/natural-earth-vector@master/geojson/ne_10m_rivers_lake_centerlines.geojson',
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson',
  'https://ghproxy.net/https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_rivers_lake_centerlines.geojson',
];

function fetchToFile(url, file) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      const ws = fs.createWriteStream(file + '.part');
      res.pipe(ws);
      ws.on('finish', () => { fs.renameSync(file + '.part', file); resolve(); });
      ws.on('error', reject);
    }).on('error', reject);
  });
}
async function fetchAny(file) {
  let err;
  for (const u of NE_URLS) {
    try {
      console.log('尝试下载:', u.split('/')[2]);
      await fetchToFile(u, file);
      return;
    } catch (e) {
      err = e;
      console.log('  失败:', e.message);
    }
  }
  throw err;
}

// Natural Earth 英文名 → 中文名（按优先级；一条 NE feature 归一条中文河）
const RIVER_MAP = {
  'Yangtze': '长江',
  'Chang Jiang': '长江', // NE 对长江干流（川江等段）的命名
  'Jinsha': '长江',     // 金沙江（长江上游）
  'Tongtian': '长江',   // 通天河（长江上游）
  'Tuotuo': '长江',     // 沱沱河（长江正源）
  'Yalong': '雅砻江',   // 长江支流
  'Huang He': '黄河',
  'Huang': '黄河',
  'Xi': '珠江·西江',
  'Pearl': '珠江',
  'Zhujiang': '珠江',
  'Amur': '黑龙江',
  'Argun’': '额尔古纳河',
  'Xiliao': '西辽河',
  'Ussuri': '乌苏里江',
  'Songhua': '松花江',
  'Nen': '嫩江',
  'Liao': '辽河',
  'Yalu': '鸭绿江',
  'Tumen': '图们江',
  'Lancang': '澜沧江',
  'Mekong': '澜沧江',
  'Nu': '怒江',
  'Salween': '怒江',
  'Yarlung Tsangpo': '雅鲁藏布江',
  'Yarlung Zangbo': '雅鲁藏布江',
  'Yarlung': '雅鲁藏布江',   // NE 对雅鲁藏布江干流的命名
  'Maquan': '雅鲁藏布江',    // 马泉河（上游）
  'Dihang': '雅鲁藏布江',    // 大拐弯段（藏南，国内标准边界内）
  'Brahmaputra': '雅鲁藏布江',
  'Tarim': '塔里木河',
  'Ili': '伊犁河',
  'Han': '汉江',
  'Han Shui': '汉江',
  'Wei': '渭河',
  'Wei He': '渭河',
  'Huai': '淮河',
  'Huai He': '淮河',
  'Min': '闽江',
  'Min Jiang': '闽江',
  'Xiang': '湘江',
  'Gan': '赣江',
  'Yuan': '沅江',
  'Ziya': '子牙河',
  'Grand Canal': '京杭大运河',
};

// 著名山峰（概位）：[名称, 经度, 纬度, 海拔m]
const PEAKS = [
  ['珠穆朗玛峰', 86.93, 27.99, 8848.86],
  ['乔戈里峰', 76.51, 35.88, 8611],
  ['贡嘎山', 101.88, 29.59, 7508.9],
  ['托木尔峰', 80.25, 42.04, 7443.8],
  ['慕士塔格峰', 75.08, 38.28, 7546],
  ['南迦巴瓦峰', 95.06, 29.38, 7782],
  ['冈仁波齐', 81.32, 31.10, 6656],
  ['各拉丹冬', 91.05, 33.45, 6621],
  ['玉珠峰', 94.25, 35.65, 6178],
  ['阿尼玛卿', 99.45, 34.48, 6282],
  ['四姑娘山', 102.90, 31.10, 6250],
  ['团结峰', 97.53, 38.35, 5808],
  ['玉龙雪山', 100.18, 27.11, 5596],
  ['博格达峰', 88.19, 43.86, 5445],
  ['苍山', 100.11, 25.67, 4122],
  ['友谊峰', 87.83, 49.16, 4374],
  ['太白山', 107.78, 33.95, 3771.2],
  ['贺兰山', 105.95, 38.75, 3556.1],
  ['五台山', 113.55, 39.05, 3061.1],
  ['峨眉山', 103.34, 29.52, 3099],
  ['神农架', 110.67, 31.74, 3106.2],
  ['长白山', 128.06, 42.01, 2691],
  ['梵净山', 108.66, 27.92, 2572],
  ['韭菜坪', 104.75, 27.15, 2900.6],
  ['小五台山', 115.04, 40.00, 2882],
  ['关帝山', 111.35, 37.85, 2830.7],
  ['大青山', 111.50, 41.00, 2338],
  ['恒山', 113.73, 39.67, 2016.1],
  ['华山', 110.08, 34.48, 2154.9],
  ['武当山', 111.00, 32.40, 1613],
  ['玉山', 120.96, 23.47, 3952],
  ['阿里山', 120.81, 23.51, 2663],
  ['武夷山', 117.85, 27.43, 2157.8],
  ['三清山', 118.06, 28.90, 1819.9],
  ['黄山', 118.17, 30.13, 1864.8],
  ['九华山', 117.85, 30.48, 1342],
  ['井冈山', 114.15, 26.55, 1841],
  ['庐山', 115.98, 29.56, 1474],
  ['泰山', 117.10, 36.25, 1545],
  ['嵩山', 113.05, 34.50, 1491.73],
  ['衡山', 112.65, 27.25, 1300.2],
  ['石坑崆', 112.85, 24.85, 1902],
  ['天门山', 110.48, 29.05, 1518.6],
  ['五指山', 109.66, 18.87, 1867],
];

// —— 投影（与 build.cjs 完全一致） ——
function mercY(lat) {
  const r = (lat * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + r / 2)) * (180 / Math.PI);
}
const round2 = (n) => Math.round(n * 100) / 100;

function fetchToFile(url, file) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      const ws = fs.createWriteStream(file + '.part');
      res.pipe(ws);
      ws.on('finish', () => { fs.renameSync(file + '.part', file); resolve(); });
      ws.on('error', reject);
    }).on('error', reject);
  });
}

(async () => {
  global.window = {};
  require('./provinces.js');
  const PD = window.CHINA_DATA;

  // —— 复算主图经纬度 bbox（与 build.cjs 相同逻辑） ——
  const g = JSON.parse(fs.readFileSync(RAW, 'utf8'));
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const f of g.features) {
    const adcode = f.properties.adcode;
    if (adcode === '100000_JD') continue;
    let polys;
    if (f.geometry.type === 'Polygon') polys = [f.geometry.coordinates];
    else if (f.geometry.type === 'MultiPolygon') polys = f.geometry.coordinates;
    else continue;
    for (const poly of polys) {
      if (adcode === 460000) {
        const clat = poly[0].reduce((s, p) => s + p[1], 0) / poly[0].length;
        if (clat < 17.0) continue; // 南海诸岛进插页，不计主图 bbox
      }
      for (const ring of poly) {
        for (const [lng, lat] of ring) {
          const x = lng, y = mercY(lat);
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }
  const w = maxX - minX, h = maxY - minY;
  const scale = 1000 / Math.max(w, h);
  const tx = (x) => (x - minX) * scale;
  const ty = (y) => (maxY - y) * scale;
  console.log('主图经纬 bbox:', minX.toFixed(2), minY.toFixed(2), '→', maxX.toFixed(2), maxY.toFixed(2),
    ' 输出 viewBox:', PD.viewBox.w + 'x' + PD.viewBox.h,
    ' 复算:', round2(w * scale) + 'x' + round2(h * scale));

  // —— 中国境内判定：用 provinces.js 归一化多边形做点内测试（含 ±0.6 单位膨胀，兼顾界河） ——
  const provBoxes = PD.provinces.map((p) => p.bbox);
  const provPolys = PD.provinces.map((p) => p.polys);
  function inRing(ring, x, y) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }
  function inChina(x, y) {
    // ±1.5 单位（≈7.5km）膨胀：界河中心线常贴着国境线外侧（鸭绿江/图们江/乌苏里江），
  // 且国内标准边界含藏南，稍大膨胀才能保留住贴边的中国河段；远处境外段不受影响
  const offs = [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [1.2, 1.2], [-1.2, 1.2], [1.2, -1.2], [-1.2, -1.2]];
    for (let k = 0; k < provPolys.length; k++) {
      const b = provBoxes[k];
      if (x < b[0] - 1 || x > b[2] + 1 || y < b[1] - 1 || y > b[3] + 1) continue;
      for (const poly of provPolys[k]) {
        for (const o of offs) {
          if (inRing(poly[0], x + o[0], y + o[1])) return true;
        }
      }
    }
    return false;
  }

  // —— 河流 ——
  if (!fs.existsSync(NE_CACHE)) {
    console.log('下载 Natural Earth 河流数据…');
    await fetchAny(NE_CACHE);
  }
  const ne = JSON.parse(fs.readFileSync(NE_CACHE, 'utf8'));

  const rivers = {}; // 中文名 → lines[]
  const LON0 = minX, LON1 = maxX, LAT0 = 17.5, LAT1 = 54.5;
  for (const f of ne.features) {
    const zh = RIVER_MAP[f.properties && f.properties.name];
    if (!zh) continue;
    const geom = f.geometry;
    const linesArr = geom.type === 'LineString' ? [geom.coordinates]
      : geom.type === 'MultiLineString' ? geom.coordinates : [];
    for (const src of linesArr) {
      // 按中国 bbox 切段：只保留连续落在范围内的部分
      let run = null;
      const runs = [];
      for (const [lng, lat] of src) {
        if (lng >= LON0 && lng <= LON1 && lat >= LAT0 && lat <= LAT1) {
          if (!run) run = [];
          run.push([lng, lat]);
        } else if (run) {
          if (run.length >= 2) runs.push(run);
          run = null;
        }
      }
      if (run && run.length >= 2) runs.push(run);
      for (const run2 of runs) {
        // 抽稀到 ≤180 点
        const step = Math.max(1, Math.ceil(run2.length / 180));
        const pts = [];
        for (let i = 0; i < run2.length; i += step) {
          pts.push([round2(tx(run2[i][0])), round2(ty(mercY(run2[i][1])))]);
        }
        const last = run2[run2.length - 1];
        pts.push([round2(tx(last[0])), round2(ty(mercY(last[1])))]);
        // 逐点判定是否在中国境内（含界河膨胀），只保留境内连续段；
        // 中间仅隔 1 个境外点的则桥接，避免界河被切成碎段
        const keep = pts.map(([x, y]) => inChina(x, y));
        let cur = null;
        for (let i = 0; i < pts.length; i++) {
          if (!keep[i]) {
            const prevKept = cur && cur.length >= 1;
            const nextKept = i + 1 < pts.length && keep[i + 1];
            if (prevKept && nextKept) cur.push(pts[i]); // 单点桥接
            else if (prevKept) { if (cur.length >= 2) (rivers[zh] = rivers[zh] || []).push(cur); cur = null; }
            continue;
          }
          if (!cur) cur = [];
          cur.push(pts[i]);
        }
        if (cur && cur.length >= 2) (rivers[zh] = rivers[zh] || []).push(cur);
      }
    }
  }
  const riverList = Object.keys(rivers).map((name) => ({ name, lines: rivers[name] }))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh'));

  // —— 手工补充河流（NE 10m 无对应命名要素） ——
  // 伊犁河：特克斯河→雅马渡→伊宁→霍尔果斯出境，教学图幅精度
  // 长江下游：镇江→江阴→吴淞口（NE 缺失段）
  const MANUAL_LINES = {
    '伊犁河': [
      [80.30, 42.62], [80.90, 42.85], [81.30, 43.10], [81.80, 43.20],
      [82.00, 43.45], [81.90, 43.55], [81.40, 43.75], [81.20, 43.92],
      [80.80, 44.05], [80.40, 44.22],
    ],
    '长江': [
      [119.55, 32.20], [120.00, 32.05], [120.45, 31.98], [120.95, 31.92],
      [121.40, 31.72], [121.85, 31.42],
    ],
  };
  for (const [name, coords] of Object.entries(MANUAL_LINES)) {
    const line = coords.map(([lng, lat]) => [round2(tx(lng)), round2(ty(mercY(lat)))]);
    const existing = riverList.find((r) => r.name === name);
    if (existing) existing.lines.push(line); // 并入已有河流，避免重名条目
    else riverList.push({ name, lines: [line] });
  }

  // —— 山峰 ——
  const peaks = PEAKS.map(([name, lng, lat, elev]) => ({
    name, elev,
    x: round2(tx(lng)),
    y: round2(ty(mercY(lat))),
  }));

  // —— 河流长度分级 + 标注锚点 ——
  // len=归一化坐标下的总长度(px)；标注放在最长段的按长度中点处
  for (const r of riverList) {
    let len = 0;
    let best = null, bestLen = 0;
    for (const line of r.lines) {
      let seg = 0;
      for (let i = 1; i < line.length; i++) {
        const dx = line[i][0] - line[i - 1][0], dy = line[i][1] - line[i - 1][1];
        const d = Math.sqrt(dx * dx + dy * dy);
        seg += d; len += d;
      }
      if (seg > bestLen) { bestLen = seg; best = line; }
    }
    r.len = Math.round(len);
    // 最长段按累计长度取中点
    if (best) {
      const half = bestLen / 2;
      let acc = 0;
      for (let i = 1; i < best.length; i++) {
        const dx = best[i][0] - best[i - 1][0], dy = best[i][1] - best[i - 1][1];
        acc += Math.sqrt(dx * dx + dy * dy);
        if (acc >= half) { r.lx = best[i][0]; r.ly = best[i][1]; break; }
      }
      if (r.lx === undefined) { const m = best[Math.floor(best.length / 2)]; r.lx = m[0]; r.ly = m[1]; }
    }
  }

  const out = 'window.CHINA_GEO = ' + JSON.stringify({
    version: 1,
    rivers: riverList,
    peaks,
  }) + ';\n';
  fs.writeFileSync(OUT, out, 'utf8');

  console.log('OK 输出:', OUT, Buffer.byteLength(out), 'bytes');
  console.log('河流:', riverList.map((r) => r.name + '(' + r.lines.length + '段,len' + r.len + ')').join(', '));
  console.log('山峰数:', peaks.length);
})();
