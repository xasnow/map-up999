// _validate.cjs — 无头校验 provinces.js 数据契约 + ASCII 轮廓（确认方向/形状）
const fs = require('fs');
global.window = {};
require('./provinces.js');
const D = global.window.CHINA_DATA;

console.log('version', D.version, '| total', D.total, '| provinces', D.provinces.length);
console.log('viewBox', JSON.stringify(D.viewBox));
console.log('inset:', D.inset.label, '| jiuduan 段数', D.inset.jiuduan.length, '| 南海诸岛块', D.inset.islands.length);

const REGIONS = new Set(Object.keys(D.regions));
const errs = [];
const codes = new Set();
for (const p of D.provinces) {
  if (codes.has(p.adcode)) errs.push('重复 adcode ' + p.adcode);
  codes.add(p.adcode);
  for (const k of ['adcode', 'name', 'short', 'abbr', 'capital', 'region', 'regionName']) {
    if (!p[k]) errs.push('缺字段 ' + k + ' @ ' + p.adcode);
  }
  if (!REGIONS.has(p.region)) errs.push('非法大区 ' + p.region + ' @ ' + p.adcode);
  if (!Array.isArray(p.polys) || !p.polys.length) errs.push('无 polys @ ' + p.adcode);
  if (!Array.isArray(p.bbox) || p.bbox.length !== 4) errs.push('bbox 坏 @ ' + p.adcode);
  if (!Array.isArray(p.center) || p.center.length !== 2) errs.push('center 坏 @ ' + p.adcode);
  const [x0, y0, x1, y1] = p.bbox || [];
  if (x0 < 0 || y0 < 0 || x1 > D.viewBox.w || y1 > D.viewBox.h) errs.push('bbox 越界 @ ' + p.adcode);
  if (p.center && (p.center[0] < x0 || p.center[0] > x1 || p.center[1] < y0 || p.center[1] > y1)) errs.push('center 不在 bbox @ ' + p.adcode);
  for (const poly of p.polys) {
    for (const ring of poly) {
      if (ring.length < 3) errs.push('环过短 @ ' + p.adcode);
      for (const [a, b] of ring) if (!isFinite(a) || !isFinite(b)) errs.push('非有限数 @ ' + p.adcode);
    }
  }
}
console.log('数据校验:', errs.length ? errs.join('\n') : '全部通过 ✓');

// 关键省位置抽查
const spot = ['新疆维吾尔自治区', '黑龙江省', '海南省', '西藏自治区', '上海市', '内蒙古自治区'];
for (const p of D.provinces) {
  if (spot.includes(p.name)) {
    console.log('  ' + p.name.padEnd(6, '　') + ' center=[' + p.center.map((n) => n.toFixed(1)).join(',') + '] bbox=[' + p.bbox.map((n) => n.toFixed(0)).join(',') + ']');
  }
}

// ASCII 轮廓（point-in-polygon，忽略孔洞）
function inside(x, y) {
  let inPoly = false;
  for (const p of D.provinces) {
    for (const poly of p.polys) {
      const ring = poly[0];
      let j = ring.length - 1;
      for (let i = 0; i < ring.length; i++) {
        const xi = ring[i][0], yi = ring[i][1];
        const xj = ring[j][0], yj = ring[j][1];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inPoly = !inPoly;
        j = i;
      }
    }
  }
  return inPoly;
}
const COLS = 84, ROWS = 63;
let art = '';
for (let r = 0; r < ROWS; r++) {
  let line = '';
  for (let c = 0; c < COLS; c++) {
    const x = (c + 0.5) * D.viewBox.w / COLS;
    const y = (r + 0.5) * D.viewBox.h / ROWS;
    line += inside(x, y) ? '#' : ' ';
  }
  art += line + '\n';
}
console.log('ASCII 轮廓 (北=上, 西=左):');
console.log(art);
