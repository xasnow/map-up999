// build_cities_split.cjs — 把 data/cities.js 按省拆分为按需加载的小文件
// 输入：data/cities.js（build_cities.cjs 的产物）
// 输出：data/cities/<adcode>.js（每省一个，window.CHINA_CITY_PROV["adcode"]={...}）
//       data/cities/meta.js（window.CHINA_CITY_META={version,unavailable:[...]}，省级列表用）
// 用法：node build_cities_split.cjs
const fs = require('fs');
const path = require('path');

global.window = {};
require('./cities.js');
const DATA = window.CHINA_CITIES;
if (!DATA || !DATA.provinces) {
  console.error('cities.js 数据无效，请先运行 build_cities.cjs');
  process.exit(1);
}

const OUT_DIR = path.join(__dirname, 'cities');
if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

let total = 0;
for (const [adcode, pd] of Object.entries(DATA.provinces)) {
  const js =
    'window.CHINA_CITY_PROV=window.CHINA_CITY_PROV||{};' +
    'window.CHINA_CITY_PROV["' + adcode + '"]=' + JSON.stringify(pd) + ';\n';
  const f = path.join(OUT_DIR, adcode + '.js');
  fs.writeFileSync(f, js, 'utf8');
  total += Buffer.byteLength(js);
  console.log(adcode, pd.name, (Buffer.byteLength(js) / 1024).toFixed(1) + 'KB', 'cities=' + pd.cities.length);
}
const meta =
  'window.CHINA_CITY_META=' +
  JSON.stringify({ version: DATA.version, unavailable: DATA.unavailable }) +
  ';\n';
fs.writeFileSync(path.join(OUT_DIR, 'meta.js'), meta, 'utf8');
console.log('OK 拆分完成: ' + Object.keys(DATA.provinces).length + ' 个省份, 合计 ' + (total / 1024 / 1024).toFixed(2) + 'MB, unavailable=' + JSON.stringify(DATA.unavailable));
