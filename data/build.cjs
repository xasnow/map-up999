// build.cjs — 把原始省界 GeoJSON 处理成拼图所需数据
// 输出 data/provinces.js（window.CHINA_DATA = {...}），供静态页面直接 <script> 引入（支持 file:// 双击预览）
const fs = require('fs');
const path = require('path');

const RAW = path.join(__dirname, 'china_provinces_raw.json');
const OUT = path.join(__dirname, 'provinces.js');

// 简称 / 省会 / 大区（大区按七大地理分区；港澳台归入所在分区）
const META = {
  110000: { abbr: '京', capital: '北京', region: 'huabei' },
  120000: { abbr: '津', capital: '天津', region: 'huabei' },
  130000: { abbr: '冀', capital: '石家庄', region: 'huabei' },
  140000: { abbr: '晋', capital: '太原', region: 'huabei' },
  150000: { abbr: '蒙', capital: '呼和浩特', region: 'huabei' },
  210000: { abbr: '辽', capital: '沈阳', region: 'dongbei' },
  220000: { abbr: '吉', capital: '长春', region: 'dongbei' },
  230000: { abbr: '黑', capital: '哈尔滨', region: 'dongbei' },
  310000: { abbr: '沪', capital: '上海', region: 'huadong' },
  320000: { abbr: '苏', capital: '南京', region: 'huadong' },
  330000: { abbr: '浙', capital: '杭州', region: 'huadong' },
  340000: { abbr: '皖', capital: '合肥', region: 'huadong' },
  350000: { abbr: '闽', capital: '福州', region: 'huadong' },
  360000: { abbr: '赣', capital: '南昌', region: 'huadong' },
  370000: { abbr: '鲁', capital: '济南', region: 'huadong' },
  710000: { abbr: '台', capital: '台北', region: 'huadong' },
  410000: { abbr: '豫', capital: '郑州', region: 'huazhong' },
  420000: { abbr: '鄂', capital: '武汉', region: 'huazhong' },
  430000: { abbr: '湘', capital: '长沙', region: 'huazhong' },
  440000: { abbr: '粤', capital: '广州', region: 'huanan' },
  450000: { abbr: '桂', capital: '南宁', region: 'huanan' },
  460000: { abbr: '琼', capital: '海口', region: 'huanan' },
  810000: { abbr: '港', capital: '香港', region: 'huanan' },
  820000: { abbr: '澳', capital: '澳门', region: 'huanan' },
  500000: { abbr: '渝', capital: '重庆', region: 'xinan' },
  510000: { abbr: '川', capital: '成都', region: 'xinan' },
  520000: { abbr: '贵', capital: '贵阳', region: 'xinan' },
  530000: { abbr: '云', capital: '昆明', region: 'xinan' },
  540000: { abbr: '藏', capital: '拉萨', region: 'xinan' },
  610000: { abbr: '陕', capital: '西安', region: 'xibei' },
  620000: { abbr: '甘', capital: '兰州', region: 'xibei' },
  630000: { abbr: '青', capital: '西宁', region: 'xibei' },
  640000: { abbr: '宁', capital: '银川', region: 'xibei' },
  650000: { abbr: '新', capital: '乌鲁木齐', region: 'xibei' },
};
const REGION_NAMES = {
  huabei: '华北', dongbei: '东北', huadong: '华东', huazhong: '华中',
  huanan: '华南', xinan: '西南', xibei: '西北',
};

function shortName(name) {
  return name
    .replace(/特别行政区$/, '')
    .replace(/(壮族|回族|维吾尔)?自治区$/, '')
    .replace(/[省市]$/, '');
}

// 简单墨卡托投影：x = 经度，y = 墨卡托纬度（放大到“度”量级，保持中国地图常见比例）
function mercY(lat) {
  const r = (lat * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + r / 2)) * (180 / Math.PI);
}

const g = JSON.parse(fs.readFileSync(RAW, 'utf8'));

const provinces = [];
let jiuduanLines = [];   // 九段线：[[[x,y]...], ...]
let southIslands = [];   // 海南的南海诸岛：[[[x,y]...], ...]（仅外环）

function centroidLat(outerRaw) {
  let s = 0;
  for (const p of outerRaw) s += p[1];
  return s / outerRaw.length;
}

// 统一 Polygon / MultiPolygon 为“多边形数组”：每个多边形 = [outer, ...holes]
function toPolygons(geometry) {
  if (geometry.type === 'Polygon') return [geometry.coordinates];
  if (geometry.type === 'MultiPolygon') return geometry.coordinates;
  return [];
}

for (const f of g.features) {
  const adcode = f.properties.adcode;

  if (adcode === '100000_JD') {
    jiuduanLines = f.geometry.coordinates.map(
      (poly) => poly[0].map(([lng, lat]) => [lng, mercY(lat)])
    );
    continue;
  }

  const meta = META[adcode];
  if (!meta) {
    console.error('缺省 meta:', adcode, f.properties.name);
    continue;
  }

  const item = {
    adcode,
    name: f.properties.name,
    short: shortName(f.properties.name),
    abbr: meta.abbr,
    capital: meta.capital,
    region: meta.region,
    regionName: REGION_NAMES[meta.region],
    polys: [], // 每个 poly = [outer, ...holes]，每 ring = [[x,y]...]
  };

  for (const poly of toPolygons(f.geometry)) {
    const outerRaw = poly[0];
    const clat = centroidLat(outerRaw);
    const projected = poly.map((ring) => ring.map(([lng, lat]) => [lng, mercY(lat)]));

    if (adcode === 460000 && clat < 17.0) {
      // 海南省的南海诸岛 → 插页
      southIslands.push(projected[0]);
    } else {
      item.polys.push(projected);
    }
  }

  provinces.push(item);
}

// —— 归一化工具 ——
const round2 = (n) => Math.round(n * 100) / 100;

function bboxOf(allRings, includeHoles) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const rings of allRings) {
    const list = includeHoles ? rings : rings.slice(0, 1);
    for (const ring of list) {
      for (const [x, y] of ring) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

function normalizeRings(polys, bbox, targetMax) {
  const scale = targetMax / Math.max(bbox.w, bbox.h);
  const tx = (x) => (x - bbox.minX) * scale;
  const ty = (y) => (bbox.maxY - y) * scale; // 翻转 Y，北朝上
  return polys.map((poly) =>
    poly.map((ring) => ring.map(([x, y]) => [round2(tx(x)), round2(ty(y))]))
  );
}

// 主图：所有省（含海南主岛）
const mainPolys = provinces.flatMap((p) => p.polys);
const mainBbox = bboxOf(mainPolys, true);
const MAIN_MAX = 1000;

for (const p of provinces) {
  p.polys = normalizeRings(p.polys, mainBbox, MAIN_MAX);
}

// 每个省的包围盒与中心（用于吸附判定 + 标签定位）
function polyBbox(polys) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const poly of polys) {
    for (const [x, y] of poly[0]) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return { minX, minY, maxX, maxY };
}

for (const p of provinces) {
  const b = polyBbox(p.polys);
  p.bbox = [round2(b.minX), round2(b.minY), round2(b.maxX), round2(b.maxY)];
  p.center = [round2((b.minX + b.maxX) / 2), round2((b.minY + b.maxY) / 2)];
}

// 插页（南海诸岛 + 九段线）
const insetPolys = [jiuduanLines, southIslands];
const insetBbox = bboxOf(insetPolys, true);
const INSET_MAX = 240;
const insetJiuduan = normalizeRings([jiuduanLines], insetBbox, INSET_MAX)[0];
const insetIslands = normalizeRings([southIslands], insetBbox, INSET_MAX)[0];

const mainVB = {
  x: 0,
  y: 0,
  w: round2(mainBbox.w * (MAIN_MAX / Math.max(mainBbox.w, mainBbox.h))),
  h: round2(mainBbox.h * (MAIN_MAX / Math.max(mainBbox.w, mainBbox.h))),
};
const insetVB = {
  x: 0,
  y: 0,
  w: round2(insetBbox.w * (INSET_MAX / Math.max(insetBbox.w, insetBbox.h))),
  h: round2(insetBbox.h * (INSET_MAX / Math.max(insetBbox.w, insetBbox.h))),
};

const data = {
  version: 1,
  total: provinces.length,
  viewBox: mainVB,
  regions: REGION_NAMES,
  inset: {
    viewBox: insetVB,
    label: '南海诸岛',
    jiuduan: insetJiuduan,
    islands: insetIslands,
  },
  provinces,
};

const out = 'window.CHINA_DATA = ' + JSON.stringify(data) + ';\n';
fs.writeFileSync(OUT, out, 'utf8');
console.log('OK 输出:', OUT);
console.log('总省数:', provinces.length);
console.log('主图 viewBox:', mainVB);
console.log('插页 viewBox:', insetVB);
console.log('九段线折线数:', insetJiuduan.length, '南海诸岛块数:', insetIslands.length);
console.log('字节数:', Buffer.byteLength(out));
