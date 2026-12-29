// build_cities.cjs — 抓取各省下级（市级/直辖市区）边界，输出 data/cities.js
// 数据源：DataV GeoJSON https://geo.datav.aliyun.com/areas_v3/bound/{adcode}_full.json
// 用法：node build_cities.cjs   （已抓取的缓存在 data/raw_cities/，删后重抓）
const fs = require('fs');
const path = require('path');
const https = require('https');

const RAW_DIR = path.join(__dirname, 'raw_cities');
const OUT = path.join(__dirname, 'cities.js');
if (!fs.existsSync(RAW_DIR)) fs.mkdirSync(RAW_DIR, { recursive: true });

global.window = {};
require('./provinces.js');
const PD = window.CHINA_DATA; // 省级数据（拿 region/name/short）

function mercY(lat) {
  const r = (lat * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + r / 2)) * (180 / Math.PI);
}
function toPolygons(g) {
  if (g.type === 'Polygon') return [g.coordinates];
  if (g.type === 'MultiPolygon') return g.coordinates;
  return [];
}
// 民族名称（长的在前，避免“土家族”被“土”抢先匹配）
const ETHNIC =
  '土家|柯尔克孜|维吾尔|傈僳|哈萨克|达斡尔|鄂温克|鄂伦春|塔吉克|塔塔尔|乌孜别克|俄罗斯|' +
  '蒙古|朝鲜|景颇|德昂|阿昌|普米|基诺|仫佬|毛南|仡佬|布依|纳西|拉祜|布朗|撒拉|锡伯|保安|裕固|' +
  '独龙|门巴|珞巴|赫哲|藏|回|苗|彝|壮|傣|白|哈尼|佤|满|侗|瑶|黎|畲|高山|水|东乡|羌|怒|京';
const ETHNIC_RE = new RegExp('(?:' + ETHNIC + ')族?', 'g');
function shortCity(n) {
  const isAutonomous = /自治(州|县)$/.test(n);
  let s = n.replace(/(特别行政区|自治州|自治县|地区|盟|市辖区|市|区|县)$/, '');
  if (isAutonomous) s = s.replace(ETHNIC_RE, ''); // 湘西土家族苗族自治州→湘西
  return s || n;
}

function fetchToFile(url, file, redirects) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        if ((redirects || 0) > 5) return reject(new Error('too many redirects'));
        return resolve(fetchToFile(new URL(res.headers.location, url).href, file, (redirects || 0) + 1));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error('HTTP ' + res.statusCode + ' @ ' + url));
      }
      const tmp = file + '.part';
      const ws = fs.createWriteStream(tmp);
      res.pipe(ws);
      ws.on('finish', () => { fs.renameSync(tmp, file); resolve(); });
      ws.on('error', reject);
    });
    req.setTimeout(90000, () => req.destroy(new Error('timeout @ ' + url)));
    req.on('error', reject);
  });
}

async function getProvinceGeo(adcode) {
  const f = path.join(RAW_DIR, adcode + '.json');
  if (!fs.existsSync(f)) {
    await fetchToFile('https://geo.datav.aliyun.com/areas_v3/bound/' + adcode + '_full.json', f);
  }
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

const round1 = (n) => Math.round(n * 10) / 10;

function processProvince(pd, geo) {
  const feats = (geo.features || []).filter(
    (f) => f.properties && f.properties.adcode !== '100000_JD' && f.geometry
  );
  if (feats.length < 2) return null; // 无下级数据（如港澳台）

  const cities = feats.map((f) => {
    const polys = toPolygons(f.geometry).map((poly) =>
      poly.map((ring) => ring.map(([lng, lat]) => [lng, mercY(lat)]))
    );
    return {
      adcode: f.properties.adcode,
      name: f.properties.name,
      short: shortCity(f.properties.name),
      polys,
    };
  });

  // 省内统一归一化（长边 = 1000，翻转 Y）
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of cities) {
    for (const poly of c.polys) {
      for (const ring of poly) {
        for (const [x, y] of ring) {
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

  for (const c of cities) {
    let cx0 = Infinity, cy0 = Infinity, cx1 = -Infinity, cy1 = -Infinity;
    c.polys = c.polys.map((poly) =>
      poly.map((ring) =>
        ring.map(([x, y]) => {
          const nx = round1(tx(x)), ny = round1(ty(y));
          if (nx < cx0) cx0 = nx;
          if (nx > cx1) cx1 = nx;
          if (ny < cy0) cy0 = ny;
          if (ny > cy1) cy1 = ny;
          return [nx, ny];
        })
      )
    );
    c.bbox = [cx0, cy0, cx1, cy1];
    c.center = [round1((cx0 + cx1) / 2), round1((cy0 + cy1) / 2)];
  }
  cities.sort((a, b) => a.adcode - b.adcode);

  return {
    adcode: pd.adcode,
    name: pd.name,
    short: pd.short,
    region: pd.region,
    regionName: pd.regionName,
    viewBox: { w: round1(w * scale), h: round1(h * scale) },
    cities,
  };
}

(async () => {
  const out = { version: 1, provinces: {}, unavailable: [] };
  const list = PD.provinces;
  let done = 0;
  // 并发 5 抓取
  for (let i = 0; i < list.length; i += 5) {
    const chunk = list.slice(i, i + 5);
    await Promise.all(
      chunk.map(async (pd) => {
        try {
          const geo = await getProvinceGeo(pd.adcode);
          const r = processProvince(pd, geo);
          if (r) out.provinces[pd.adcode] = r;
          else out.unavailable.push(pd.adcode);
        } catch (e) {
          console.error('失败', pd.adcode, pd.name, e.message);
          out.unavailable.push(pd.adcode);
        }
        done++;
        console.log('进度 ' + done + '/' + list.length + '  ' + pd.name);
      })
    );
  }
  const js = 'window.CHINA_CITIES = ' + JSON.stringify(out) + ';\n';
  fs.writeFileSync(OUT, js, 'utf8');
  console.log('OK 输出:', OUT, Buffer.byteLength(js), 'bytes');
  console.log('可用省份数:', Object.keys(out.provinces).length, '不可用:', out.unavailable.join(','));
  for (const k of Object.keys(out.provinces)) {
    const p = out.provinces[k];
    console.log('  ' + p.name + '  城市数=' + p.cities.length + '  viewBox=' + p.viewBox.w + 'x' + p.viewBox.h);
  }
})();
