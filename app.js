(function () {
  'use strict';

  const D = window.CHINA_DATA;
  if (!D) {
    document.body.innerHTML = '<h2 style="padding:40px">数据未加载：请确认 data/provinces.js 存在，并与 index.html 同目录结构。</h2>';
    return;
  }

  // ---------- 常量 ----------
  const NS = 'http://www.w3.org/2000/svg';
  const REGION_COLORS = {
    huabei: '#e74c3c',
    dongbei: '#e67e22',
    huadong: '#f1c40f',
    huazhong: '#2ecc71',
    huanan: '#1abc9c',
    xinan: '#3498db',
    xibei: '#9b59b6',
  };
  const REGION_ORDER = ['huabei', 'dongbei', 'huadong', 'huazhong', 'huanan', 'xinan', 'xibei'];
  const CITY_TINTS = [0, 0.22, 0.45, 0.68]; // 市级：在所属大区色上按深浅轮换

  // ---------- DOM ----------
  const board = document.getElementById('board');
  const slotsG = document.getElementById('slots');
  const answerG = document.getElementById('answer');
  const placedG = document.getElementById('placed');
  const insetG = document.getElementById('inset');
  const ghostG = document.getElementById('ghost');
  const tray = document.getElementById('tray');
  const trayTitle = document.getElementById('trayTitle');
  const placedCountEl = document.getElementById('placedCount');
  const totalCountEl = document.getElementById('totalCount');
  const mistakesEl = document.getElementById('mistakes');
  const timerEl = document.getElementById('timer');
  const hintBtn = document.getElementById('hintBtn');
  const outlineBtn = document.getElementById('outlineBtn');
  const restartBtn = document.getElementById('restartBtn');
  const modal = document.getElementById('modal');
  const starsEl = document.getElementById('stars');
  const modalCard = document.querySelector('#modal .modal-card');
  const modalText = document.getElementById('modalText');
  const modalRestart = document.getElementById('modalRestart');
  const legendEl = document.getElementById('regionLegend');
  const legendTitleEl = document.querySelector('.legend-title');
  const tooltip = document.getElementById('tooltip');
  const picker = document.getElementById('provPicker');
  const provGrid = document.getElementById('provGrid');
  const pickerCancel = document.getElementById('provPickerCancel');
  const tabs = Array.from(document.querySelectorAll('.tab[data-mode]'));
  const riversG = document.getElementById('rivers');
  const peaksG = document.getElementById('peaks');
  const riverBtn = document.getElementById('riverBtn');
  const peakBtn = document.getElementById('peakBtn');

  // ---------- 工具 ----------
  function svgEl(tag, attrs) {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }

  function ringToPath(ring, close) {
    let d = '';
    for (let i = 0; i < ring.length; i++) {
      d += (i === 0 ? 'M' : 'L') + ring[i][0].toFixed(2) + ' ' + ring[i][1].toFixed(2);
    }
    return close ? d + 'Z' : d;
  }

  function polysToPath(polys) {
    const parts = [];
    for (const poly of polys) for (const ring of poly) parts.push(ringToPath(ring, true));
    return parts.join(' ');
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mixWithWhite(hex, t) {
    const [r, g, b] = hexToRgb(hex);
    const m = (v) => Math.round(v + (255 - v) * t);
    return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')';
  }

  // 小区域阈值与吸附
  const SMALL_DIAG = 55;               // bbox 对角线小于此值视为“小区域”
  const SMALL_LABEL_OFFSET = {         // 省级：标签相对中心的偏移（朝海/朝空处引）
    110000: [30, -18],  // 北京 → 东北方向空处
    120000: [16, 30],   // 天津 → 东南（渤海）
    310000: [36, 14],   // 上海 → 东海
    810000: [30, 12],   // 香港 → 东南海面
    820000: [-30, 18],  // 澳门 → 西南海面
  };
  const SMALL_SNAP = 46;               // 小区域吸附半径

  // 通用小区域引线偏移：沿“远离图板中心”的方向引出
  function genericLabelOffset(center, vb) {
    let dx = center[0] - vb.w / 2;
    let dy = center[1] - vb.h / 2;
    const len = Math.hypot(dx, dy);
    if (len < 1) return [20, -16];
    return [(dx / len) * 26, (dy / len) * 26];
  }

  // ---------- 关卡构建 ----------
  // level = { mode, title, trayLabel, tipHtml(p), hasInset, items, byKey, VB }
  let level = null;

  function decorateItem(base, vb, color, extra) {
    const [minX, minY, maxX, maxY] = base.bbox;
    const w = maxX - minX;
    const h = maxY - minY;
    const diag = Math.hypot(w, h);
    const small = diag < SMALL_DIAG;
    const snap = small ? SMALL_SNAP : Math.max(20, Math.min(0.5 * diag, 120));
    const off = SMALL_LABEL_OFFSET[base.adcode] ||
      (small ? genericLabelOffset(base.center, vb) : null);
    return {
      ...base,
      ...extra,
      key: String(base.adcode),
      pathD: polysToPath(base.polys),
      w, h, diag, small, snap,
      labelPos: off ? [base.center[0] + off[0], base.center[1] + off[1]] : base.center,
      color,
      placed: false,
    };
  }

  function buildProvinceLevel() {
    const vb = D.viewBox;
    const items = D.provinces.map((p) =>
      decorateItem(p, vb, REGION_COLORS[p.region] || '#888', {
        labelText: p.abbr || p.short,
        answerText: p.short,
      })
    );
    const byKey = {};
    for (const p of items) byKey[p.key] = p;
    return {
      mode: 'province',
      title: '中国地图拼图 · 省级',
      subtitle: '把省份拖到正确位置，边玩边记全国省区分布',
      trayLabel: '待放置省份',
      hasInset: true,
      items, byKey, VB: vb,
      tipHtml: (p) =>
        '<b>' + p.name + '</b><br>简称：' + p.abbr + '　省会：' + p.capital + '<br>大区：' + p.regionName,
    };
  }

  // 大区级别：7 个大区块 = 区内省份多边形合并（even-odd 拼接，省界不重叠）
  function polygonArea(polys) {
    let a = 0;
    for (const poly of polys) {
      const ring = poly[0];
      let s = 0;
      for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length;
        s += ring[i][0] * ring[j][1] - ring[j][0] * ring[i][1];
      }
      a += Math.abs(s) / 2;
    }
    return a;
  }

  function buildRegionLevel() {
    const vb = D.viewBox;
    const groups = {};
    for (const p of D.provinces) {
      (groups[p.region] = groups[p.region] || []).push(p);
    }
    const items = REGION_ORDER.map((rid) => {
      const list = groups[rid];
      const polys = [];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      let area = 0, cx = 0, cy = 0;
      for (const p of list) {
        for (const poly of p.polys) polys.push(poly);
        x0 = Math.min(x0, p.bbox[0]); y0 = Math.min(y0, p.bbox[1]);
        x1 = Math.max(x1, p.bbox[2]); y1 = Math.max(y1, p.bbox[3]);
        const a = polygonArea(p.polys);
        area += a;
        cx += p.center[0] * a;
        cy += p.center[1] * a;
      }
      return decorateItem(
        { adcode: 'R' + rid, polys, bbox: [x0, y0, x1, y1], center: [cx / area, cy / area] },
        vb,
        REGION_COLORS[rid],
        { labelText: D.regions[rid], answerText: D.regions[rid] }
      );
    });
    const byKey = {};
    for (const p of items) byKey[p.key] = p;
    return {
      mode: 'region',
      title: '中国地图拼图 · 大区',
      subtitle: '把七大地理分区拖回正确位置，颜色即省级模式中的大区配色',
      trayLabel: '待放置大区',
      hasInset: true,
      items, byKey, VB: vb,
      tipHtml: (p) =>
        '<b>' + p.labelText + '</b><br>' +
        groups[p.key.slice(1)].map((x) => x.short).join('、'),
    };
  }

  function buildCityLevel(provData) {
    const vb = provData.viewBox;
    const baseColor = REGION_COLORS[provData.region] || '#888';
    const items = provData.cities.map((c, i) =>
      decorateItem(c, vb, mixWithWhite(baseColor, CITY_TINTS[i % CITY_TINTS.length]), {
        labelText: c.short,
        answerText: c.short,
      })
    );
    const byKey = {};
    for (const p of items) byKey[p.key] = p;
    return {
      mode: 'city',
      title: '市级识记 · ' + provData.name,
      subtitle: provData.name + '（' + provData.regionName + '）· 把 ' +
        items.length + ' 个市/区拖回正确位置',
      trayLabel: '待放置市/区',
      hasInset: false,
      items, byKey, VB: vb,
      provName: provData.name,
      tipHtml: (p) => '<b>' + p.name + '</b><br>所属：' + provData.name,
    };
  }

  // ---------- 视图缩放 / 平移 ----------
  const view = { x: 0, y: 0, w: 0, h: 0 }; // 当前 viewBox
  let minViewW = 0;                         // 最大放大 8 倍

  function applyView() {
    board.setAttribute('viewBox', view.x + ' ' + view.y + ' ' + view.w + ' ' + view.h);
  }

  function clampView() {
    const VB = level.VB;
    if (view.w >= VB.w) { view.x = 0; view.w = VB.w; }
    else view.x = Math.min(Math.max(view.x, 0), VB.w - view.w);
    if (view.h >= VB.h) { view.y = 0; view.h = VB.h; }
    else view.y = Math.min(Math.max(view.y, 0), VB.h - view.h);
  }

  function resetView() {
    view.x = 0;
    view.y = 0;
    view.w = level.VB.w;
    view.h = level.VB.h;
    applyView();
  }

  // 以屏幕点为锚缩放（factor > 1 放大）
  function zoomAt(clientX, clientY, factor) {
    const pt = screenToBoard(clientX, clientY);
    let newW = view.w / factor;
    newW = Math.max(minViewW, Math.min(level.VB.w, newW));
    const actual = view.w / newW;
    const newH = view.h / actual;
    const fx = (pt.x - view.x) / view.w;
    const fy = (pt.y - view.y) / view.h;
    view.x = pt.x - fx * newW;
    view.y = pt.y - fy * newH;
    view.w = newW;
    view.h = newH;
    clampView();
    applyView();
  }

  function boardCenterScreen() {
    const r = board.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  board.addEventListener('wheel', (e) => {
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.25 : 0.8);
  }, { passive: false });

  document.getElementById('zoomInBtn').addEventListener('click', () => {
    const c = boardCenterScreen();
    zoomAt(c.x, c.y, 1.4);
  });
  document.getElementById('zoomOutBtn').addEventListener('click', () => {
    const c = boardCenterScreen();
    zoomAt(c.x, c.y, 1 / 1.4);
  });
  document.getElementById('zoomResetBtn').addEventListener('click', resetView);

  // 平移：按住地图拖动（与托盘碎片拖拽互不冲突）
  let panning = null;
  board.addEventListener('pointerdown', (e) => {
    if (dragging || (e.pointerType === 'mouse' && e.button !== 0)) return;
    panning = { cx: e.clientX, cy: e.clientY, vx: view.x, vy: view.y };
    board.setPointerCapture(e.pointerId);
    board.classList.add('panning');
  });
  board.addEventListener('pointermove', (e) => {
    if (!panning) return;
    const rect = board.getBoundingClientRect();
    const unitsPerPixel = view.w / rect.width;
    view.x = panning.vx - (e.clientX - panning.cx) * unitsPerPixel;
    view.y = panning.vy - (e.clientY - panning.cy) * unitsPerPixel;
    clampView();
    applyView();
  });
  function endPan(e) {
    if (!panning) return;
    panning = null;
    board.classList.remove('panning');
    if (board.hasPointerCapture && board.hasPointerCapture(e.pointerId)) {
      board.releasePointerCapture(e.pointerId);
    }
  }
  board.addEventListener('pointerup', endPan);
  board.addEventListener('pointercancel', endPan);

  // ---------- 图例 ----------
  function renderLegend() {
    const isProvince = level.mode === 'province';
    legendEl.style.display = isProvince ? '' : 'none';
    legendTitleEl.style.display = isProvince ? '' : 'none';
    if (!isProvince) return;
    legendEl.innerHTML = '';
    for (const r of REGION_ORDER) {
      const b = document.createElement('span');
      b.className = 'legend-item';
      const i = document.createElement('i');
      i.style.background = REGION_COLORS[r];
      b.appendChild(i);
      b.appendChild(document.createTextNode(D.regions[r]));
      legendEl.appendChild(b);
    }
  }

  // ---------- 槽位（淡轮廓） ----------
  function renderSlots() {
    slotsG.innerHTML = '';
    for (const p of level.items) {
      slotsG.appendChild(svgEl('path', {
        d: p.pathD,
        fill: p.color,
        'fill-opacity': 0.12,
        stroke: '#9aa0a6',
        'stroke-width': 1,
        'stroke-dasharray': '3 2',
        'fill-rule': 'evenodd',
      }));
    }
    for (const b of smallClusterBoxes()) {
      slotsG.appendChild(svgEl('rect', {
        x: b.x0,
        y: b.y0,
        width: b.x1 - b.x0,
        height: b.y1 - b.y0,
        rx: 5,
        fill: b.color,
        'fill-opacity': 0.10,
        stroke: b.color,
        'stroke-width': 1.4,
        'stroke-dasharray': '4 3',
      }));
    }
  }

  // 小区域投放框：紧凑边距 + 相交合并
  function smallClusterBoxes() {
    const items = [];
    for (const p of level.items) {
      if (!p.small) continue;
      const pad = Math.min(8, Math.max(3, (SMALL_DIAG - p.diag) / 4));
      items.push({
        color: p.color,
        x0: p.bbox[0] - pad, y0: p.bbox[1] - pad,
        x1: p.bbox[2] + pad, y1: p.bbox[3] + pad,
      });
    }
    let merged = true;
    while (merged) {
      merged = false;
      outer:
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i], b = items[j];
          if (a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1) {
            a.x0 = Math.min(a.x0, b.x0); a.y0 = Math.min(a.y0, b.y0);
            a.x1 = Math.max(a.x1, b.x1); a.y1 = Math.max(a.y1, b.y1);
            items.splice(j, 1);
            merged = true;
            break outer;
          }
        }
      }
    }
    return items;
  }

  // 小区域引线 + 名签（答案层与已放置层共用）
  function appendLeaderLabel(g, p, text, fontSize, extraClass) {
    if (p.small) {
      g.appendChild(svgEl('line', {
        x1: p.center[0], y1: p.center[1],
        x2: p.labelPos[0], y2: p.labelPos[1],
        stroke: '#6b7280', 'stroke-width': 0.8,
      }));
    }
    const attrs = {
      x: p.labelPos[0],
      y: p.labelPos[1],
      'text-anchor': 'middle',
      'dominant-baseline': 'central',
      'font-size': p.small ? Math.max(fontSize, 11) : fontSize,
      'pointer-events': 'none',
    };
    if (extraClass) attrs.class = extraClass;
    else { attrs.fill = '#1f2933'; attrs['font-weight'] = 600; }
    const t = svgEl('text', attrs);
    t.textContent = text;
    g.appendChild(t);
  }

  // ---------- 答案层 ----------
  function labelSize(p, k) {
    return Math.min(20, Math.max(7, Math.min(p.w, p.h) * k));
  }
  function renderAnswer() {
    answerG.innerHTML = '';
    for (const p of level.items) {
      answerG.appendChild(svgEl('path', {
        d: p.pathD,
        fill: p.color,
        'fill-opacity': 0.55,
        stroke: '#555',
        'stroke-width': 0.8,
        'fill-rule': 'evenodd',
      }));
    }
    for (const p of level.items) {
      appendLeaderLabel(answerG, p, p.answerText, labelSize(p, 0.18));
    }
  }

  // ---------- 插页（南海诸岛 + 九段线，仅省级模式） ----------
  function renderInset() {
    insetG.innerHTML = '';
    if (!level.hasInset) return;
    const iv = D.inset.viewBox;
    const margin = 10;
    const tx = level.VB.w - iv.w - margin;
    const ty = level.VB.h - iv.h - margin;
    const g = svgEl('g', { transform: 'translate(' + tx + ' ' + ty + ')' });
    g.appendChild(svgEl('rect', {
      x: 0, y: 0, width: iv.w, height: iv.h,
      fill: '#fff', 'fill-opacity': 0.94, stroke: '#9aa0a6', 'stroke-width': 1,
    }));
    for (const line of D.inset.jiuduan) {
      g.appendChild(svgEl('path', {
        d: ringToPath(line, false),
        fill: 'none',
        stroke: '#c0392b',
        'stroke-width': 1.4,
        'stroke-dasharray': '4 2',
      }));
    }
    for (const ring of D.inset.islands) {
      g.appendChild(svgEl('path', {
        d: ringToPath(ring, true),
        fill: '#8fb3d9',
        stroke: '#56728f',
        'stroke-width': 0.5,
      }));
    }
    const t = svgEl('text', {
      x: iv.w / 2, y: iv.h - 6,
      'text-anchor': 'middle', 'font-size': 10, fill: '#333',
    });
    t.textContent = D.inset.label;
    g.appendChild(t);
    insetG.appendChild(g);
  }

  // ---------- 工具提示 ----------
  function showTooltip(p, e) {
    tooltip.innerHTML = level.tipHtml(p);
    tooltip.classList.add('show');
    moveTooltip(e);
  }
  function moveTooltip(e) {
    tooltip.style.left = (e.clientX + 14) + 'px';
    tooltip.style.top = (e.clientY + 14) + 'px';
  }
  function hideTooltip() { tooltip.classList.remove('show'); }

  // ---------- 托盘 ----------
  function renderTray() {
    tray.innerHTML = '';
    for (const p of level.items) {
      if (p.placed) continue;
      const item = document.createElement('div');
      item.className = 'piece';
      item.dataset.key = p.key;
      const pad = Math.max(4, Math.min(p.w, p.h) * 0.12);
      const svg = svgEl('svg', {
        viewBox: (p.bbox[0] - pad) + ' ' + (p.bbox[1] - pad) + ' ' + (p.w + pad * 2) + ' ' + (p.h + pad * 2),
        preserveAspectRatio: 'xMidYMid meet',
      });
      svg.appendChild(svgEl('path', {
        d: p.pathD,
        fill: p.color,
        'fill-opacity': 0.85,
        stroke: '#333',
        'stroke-width': 1.2,
        'fill-rule': 'evenodd',
      }));
      item.appendChild(svg);
      const name = document.createElement('span');
      name.className = 'piece-name';
      name.textContent = p.short;
      item.appendChild(name);

      item.addEventListener('pointerdown', onPointerDown);
      item.addEventListener('pointermove', onPointerMove);
      item.addEventListener('pointerup', onPointerUp);
      item.addEventListener('pointercancel', onPointerUp);
      item.addEventListener('pointerenter', (e) => showTooltip(p, e));
      item.addEventListener('pointermove', (e) => { if (tooltip.classList.contains('show') && !dragging) moveTooltip(e); });
      item.addEventListener('pointerleave', hideTooltip);
      tray.appendChild(item);
    }
  }

  // ---------- 拖拽 ----------
  let dragging = null; // { p, item, ghost, grabDx, grabDy }

  function screenToBoard(clientX, clientY) {
    const pt = board.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = board.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  function isInBoard(pt) {
    return pt.x >= 0 && pt.x <= level.VB.w && pt.y >= 0 && pt.y <= level.VB.h;
  }

  // ---------- 放大镜（仅小区域进入吸附范围时） ----------
  const lensG = document.getElementById('lens');
  const lensClipCircle = document.getElementById('lensClipCircle');
  const lensBg = document.getElementById('lensBg');
  const lensFrame = document.getElementById('lensFrame');
  const lensContent = document.getElementById('lensContent');
  const LENS_MAG = 3;
  const LENS_R_FRAC = 0.11;    // 半径 = 当前视图宽度的 11%（屏幕尺寸恒定）

  function updateLens(pt) {
    if (!dragging || !isInBoard(pt)) { hideLens(); return; }
    const p = dragging.p;
    if (!p.small) { hideLens(); return; }
    if (Math.hypot(pt.x - p.center[0], pt.y - p.center[1]) > p.snap) { hideLens(); return; }
    const r = LENS_R_FRAC * view.w;
    let lx = pt.x - r * 1.45;
    let ly = pt.y - r * 1.45;
    lx = Math.min(Math.max(lx, view.x + r), view.x + view.w - r);
    ly = Math.min(Math.max(ly, view.y + r), view.y + view.h - r);
    for (const c of [lensClipCircle, lensBg, lensFrame]) {
      c.setAttribute('cx', lx);
      c.setAttribute('cy', ly);
      c.setAttribute('r', r);
    }
    lensFrame.setAttribute('stroke-width', Math.max(1.5, view.w / 500));
    lensContent.setAttribute('transform',
      'translate(' + lx + ' ' + ly + ') scale(' + LENS_MAG + ') translate(' + (-pt.x) + ' ' + (-pt.y) + ')');
    lensG.style.display = '';
  }
  function hideLens() { lensG.style.display = 'none'; }

  function onPointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const item = e.currentTarget;
    const p = level.byKey[item.dataset.key];
    if (!p || p.placed || dragging) return;
    e.preventDefault();
    item.setPointerCapture(e.pointerId);
    hideTooltip();
    const ghost = svgEl('path', {
      d: p.pathD,
      fill: p.color,
      'fill-opacity': 0.85,
      stroke: '#222',
      'stroke-width': 1.6,
      'fill-rule': 'evenodd',
      'pointer-events': 'none',
    });
    ghostG.appendChild(ghost);
    item.classList.add('dragging');
    // 抓取点在托盘里、处于画板坐标系之外，不能用它算偏移；
    // 直接让碎块中心跟随光标（grabDx/grabDy = 0），落点判定同样以中心为准。
    dragging = { p, item, ghost, grabDx: 0, grabDy: 0 };
    moveGhostTo(e);
    startTimer();
  }

  function moveGhostTo(e) {
    if (!dragging) return;
    const pt = screenToBoard(e.clientX, e.clientY);
    const tx = pt.x - dragging.grabDx - dragging.p.center[0];
    const ty = pt.y - dragging.grabDy - dragging.p.center[1];
    dragging.ghost.setAttribute('transform', 'translate(' + tx + ' ' + ty + ')');
    updateLens(pt);
  }

  function onPointerMove(e) {
    if (!dragging) return;
    moveGhostTo(e);
  }

  function onPointerUp(e) {
    if (!dragging) return;
    const d = dragging;
    dragging = null;
    hideLens();
    const pt = screenToBoard(e.clientX, e.clientY);
    const cx = pt.x - d.grabDx;
    const cy = pt.y - d.grabDy;
    const dist = Math.hypot(cx - d.p.center[0], cy - d.p.center[1]);

    if (isInBoard(pt) && dist <= d.p.snap) {
      placePiece(d.p, d.item, d.ghost);
    } else {
      d.ghost.remove();
      d.item.classList.remove('dragging');
      if (isInBoard(pt)) recordMistake();
    }
    if (d.item.hasPointerCapture && d.item.hasPointerCapture(e.pointerId)) {
      d.item.releasePointerCapture(e.pointerId);
    }
  }

  function placePiece(p, item, ghost) {
    p.placed = true;
    ghost.remove();
    item.remove();

    const g = svgEl('g', { 'data-key': p.key });
    g.appendChild(svgEl('path', {
      d: p.pathD,
      fill: p.color,
      'fill-opacity': 0.62,
      stroke: '#333',
      'stroke-width': 1,
      'fill-rule': 'evenodd',
    }));
    appendLeaderLabel(g, p, p.labelText, labelSize(p, 0.15), 'placed-label');
    g.addEventListener('pointerenter', (e) => showTooltip(p, e));
    g.addEventListener('pointermove', (e) => { if (tooltip.classList.contains('show')) moveTooltip(e); });
    g.addEventListener('pointerleave', hideTooltip);
    placedG.appendChild(g);

    placedCount++;
    updateStats();
    checkComplete();
  }

  // ---------- 状态 ----------
  let placedCount = 0;
  let mistakes = 0;
  let startTime = null;
  let timerInt = null;
  let finished = false;

  function updateStats() {
    placedCountEl.textContent = placedCount;
    mistakesEl.textContent = mistakes;
  }
  function recordMistake() {
    mistakes++;
    mistakesEl.textContent = mistakes;
  }

  function startTimer() {
    if (startTime) return;
    startTime = Date.now();
    timerInt = setInterval(() => {
      const s = Math.floor((Date.now() - startTime) / 1000);
      const mm = String(Math.floor(s / 60)).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      timerEl.textContent = mm + ':' + ss;
    }, 500);
  }
  function stopTimer() {
    if (timerInt) { clearInterval(timerInt); timerInt = null; }
  }

  function checkComplete() {
    if (placedCount === level.items.length && !finished) finish();
  }

  function finish() {
    finished = true;
    stopTimer();
    // 星级阈值随碎片数量缩放（省级 34：≤2 / ≤8）
    const n = level.items.length;
    const t3 = Math.max(2, Math.round(n * 0.06));
    const t2 = Math.max(t3 + 1, Math.round(n * 0.25));
    let stars, msg;
    if (mistakes <= t3) {
      stars = 3;
      msg = '太棒了！几乎一次到位，你对这些位置非常熟悉。';
    } else if (mistakes <= t2) {
      stars = 2;
      msg = '不错！已经掌握大部分位置，再巩固一下更稳。';
    } else {
      stars = 1;
      msg = '完成了！失误较多没关系，多玩几次位置会更熟。';
    }
    // 星星逐个点亮跳动
    starsEl.innerHTML = '';
    '★★★'.split('').forEach((c, i) => {
      const s = document.createElement('span');
      s.textContent = c;
      if (i < stars) {
        s.className = 'lit';
        s.style.animationDelay = (0.3 + i * 0.28) + 's';
      } else {
        s.className = 'off';
      }
      starsEl.appendChild(s);
    });
    modalText.textContent = '用时 ' + timerEl.textContent + '，失误 ' + mistakes + ' 次。';
    modalCard.classList.remove('party');
    void modalCard.offsetWidth; // 重触发入场动画
    modalCard.classList.add('party');
    board.classList.remove('win-glow');
    void board.offsetWidth;
    board.classList.add('win-glow');
    modal.classList.remove('hidden');
    launchConfetti();
    playFanfare();
  }

  // ---------- 控制 ----------
  function restart() {
    placedCount = 0;
    mistakes = 0;
    startTime = null;
    finished = false;
    stopTimer();
    timerEl.textContent = '00:00';
    placedG.innerHTML = '';
    ghostG.innerHTML = '';
    hideLens();
    resetView();
    modal.classList.add('hidden');
    stopConfetti();
    modalCard.classList.remove('party');
    board.classList.remove('win-glow');
    answerG.classList.add('hidden');
    hintBtn.classList.remove('active');
    slotsG.style.display = '';
    outlineBtn.classList.remove('active');
    outlineBtn.textContent = '隐藏轮廓';
    for (const p of level.items) p.placed = false;
    renderTray();
    updateStats();
  }

  function toggleAnswer() {
    const hidden = answerG.classList.toggle('hidden');
    hintBtn.classList.toggle('active', !hidden);
  }

  function toggleOutline() {
    const on = slotsG.style.display !== 'none';
    slotsG.style.display = on ? 'none' : '';
    outlineBtn.classList.toggle('active', !on);
    outlineBtn.textContent = on ? '显示轮廓' : '隐藏轮廓';
  }

  hintBtn.addEventListener('click', toggleAnswer);
  outlineBtn.addEventListener('click', toggleOutline);
  restartBtn.addEventListener('click', restart);
  modalRestart.addEventListener('click', restart);

  // ---------- 胜利彩带 ----------
  const confettiCanvas = document.getElementById('confetti');
  let confettiTimer = null;
  function launchConfetti() {
    const colors = ['#e74c3c', '#e67e22', '#f1c40f', '#2ecc71', '#1abc9c', '#3498db', '#9b59b6', '#f5b301'];
    const cvs = confettiCanvas;
    cvs.width = window.innerWidth;
    cvs.height = window.innerHeight;
    cvs.style.display = 'block';
    const ctx = cvs.getContext('2d');
    const parts = [];
    function burst(x, dir, count) {
      for (let i = 0; i < count; i++) {
        parts.push({
          x: x + (Math.random() - 0.5) * 60,
          y: cvs.height + 10,
          vx: dir * (Math.random() * 3.5 + 0.8),
          vy: -(Math.random() * 8 + 8),
          w: 5 + Math.random() * 6,
          h: 9 + Math.random() * 8,
          r: Math.random() * Math.PI * 2,
          vr: (Math.random() - 0.5) * 0.3,
          c: colors[(Math.random() * colors.length) | 0],
          ph: Math.random() * Math.PI * 2,
        });
      }
    }
    burst(cvs.width * 0.08, 1, 90);
    burst(cvs.width * 0.92, -1, 90);
    setTimeout(() => { if (confettiTimer) burst(cvs.width * 0.5, 0, 70); }, 400);
    let t = 0;
    clearInterval(confettiTimer);
    confettiTimer = setInterval(() => {
      t++;
      // 持续庆祝：每隔约2.4秒再喷一波，直到点击「再玩一次」
      if (t % 150 === 0) {
        const dir = (t / 150) % 2 === 1 ? 1 : -1;
        burst(dir > 0 ? cvs.width * 0.15 : cvs.width * 0.85, dir, 50);
        if ((t / 150) % 3 === 0) burst(cvs.width * 0.5, 0, 40);
      }
      // 清理已出界的粒子，防止内存累积
      for (let i = parts.length - 1; i >= 0; i--) {
        if (parts[i].y > cvs.height + 40 && parts[i].vy > 0) parts.splice(i, 1);
      }
      ctx.clearRect(0, 0, cvs.width, cvs.height);
      for (const p of parts) {
        p.vy += 0.16;
        p.x += p.vx + Math.sin(t * 0.06 + p.ph) * 0.9;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.globalAlpha = p.y > cvs.height * 0.7
          ? Math.max(0, 1 - (p.y - cvs.height * 0.7) / (cvs.height * 0.35))
          : 1;
        ctx.fillStyle = p.c;
        // 高度随相位变化模拟翻转
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * (0.4 + 0.6 * Math.abs(Math.sin(t * 0.1 + p.ph))));
        ctx.restore();
      }
    }, 1000 / 60);
  }
  function stopConfetti() {
    clearInterval(confettiTimer);
    confettiTimer = null;
    const cvs = confettiCanvas;
    if (cvs) {
      cvs.getContext('2d').clearRect(0, 0, cvs.width, cvs.height);
      cvs.style.display = 'none';
    }
  }

  // ---------- 地貌图层（河流 + 山峰，仅全国视图模式可用） ----------
  const geoOn = { rivers: false, peaks: false };
  const ASSET_VER = '20261230c'; // 与 index.html 的 ?v= 保持一致，防旧缓存

  function ensureGeoData(cb) {
    if (window.CHINA_GEO) { cb(); return; }
    const s = document.createElement('script');
    s.src = 'data/geo.js?v=' + ASSET_VER;
    s.onload = cb;
    s.onerror = () => { /* 图层数据缺失时静默跳过 */ };
    document.head.appendChild(s);
  }

  function renderGeoLayers() {
    riversG.innerHTML = '';
    peaksG.innerHTML = '';
    const geo = window.CHINA_GEO;
    if (!geo || level.mode === 'city') return;
    if (geoOn.rivers) {
      const labelList = [];
      for (const r of geo.rivers) {
        // 按流域长度分级线宽：干流粗、支流细
        const w = r.len >= 250 ? 2.4 : (r.len >= 120 ? 1.8 : 1.2);
        for (const line of r.lines) {
          riversG.appendChild(svgEl('path', {
            d: ringToPath(line, false),
            fill: 'none',
            stroke: '#4a90d9',
            'stroke-width': w,
            'stroke-opacity': 0.9,
            'stroke-linejoin': 'round',
            'stroke-linecap': 'round',
          }));
        }
        // 河名标注（够长才标，白描边保证可读）
        if (r.lx !== undefined && r.len >= 60) {
          const t = svgEl('text', {
            x: r.lx,
            y: r.ly - 4,
            'text-anchor': 'middle',
            'font-size': 8,
            fill: '#2b6cb0',
            stroke: '#ffffff',
            'stroke-width': 2.2,
            'paint-order': 'stroke',
            'stroke-linejoin': 'round',
          });
          t.textContent = r.name;
          labelList.push(t);
        }
      }
      for (const t of labelList) riversG.appendChild(t); // 标签置于线条之上
    }
    if (geoOn.peaks) {
      for (const pk of geo.peaks) {
        const g = svgEl('g');
        g.appendChild(svgEl('path', {
          d: 'M' + pk.x + ' ' + (pk.y - 4.5) + 'L' + (pk.x + 4) + ' ' + (pk.y + 3) +
            'L' + (pk.x - 4) + ' ' + (pk.y + 3) + 'Z',
          fill: '#a05a2c',
          stroke: '#6b3f1d',
          'stroke-width': 0.6,
        }));
        const t = svgEl('text', {
          x: pk.x,
          y: pk.y + 12,
          'text-anchor': 'middle',
          'font-size': 9,
          fill: '#6b3f1d',
        });
        t.textContent = pk.name;
        g.appendChild(t);
        // 海拔标注（第二行）
        const e = svgEl('text', {
          x: pk.x,
          y: pk.y + 20,
          'text-anchor': 'middle',
          'font-size': 6.5,
          fill: '#a3765a',
        });
        e.textContent = pk.elev + 'm';
        g.appendChild(e);
        peaksG.appendChild(g);
      }
    }
  }

  function applyGeoToggles() {
    riversG.style.display = geoOn.rivers ? '' : 'none';
    peaksG.style.display = geoOn.peaks ? '' : 'none';
  }

  function applyGeoButtons() {
    const avail = level && level.mode !== 'city';
    riverBtn.style.display = avail ? '' : 'none';
    peakBtn.style.display = avail ? '' : 'none';
    riverBtn.classList.toggle('active', geoOn.rivers);
    peakBtn.classList.toggle('active', geoOn.peaks);
  }

  riverBtn.addEventListener('click', () => {
    geoOn.rivers = !geoOn.rivers;
    renderGeoLayers(); // 默认关闭时初始渲染为空，切换必须重画
    applyGeoToggles();
    applyGeoButtons();
  });
  peakBtn.addEventListener('click', () => {
    geoOn.peaks = !geoOn.peaks;
    renderGeoLayers(); // 同上
    applyGeoToggles();
    applyGeoButtons();
  });

  // ---------- 关卡进入 / 切换 ----------
  function setActiveTab(mode) {
    for (const t of tabs) t.classList.toggle('active', t.dataset.mode === mode);
  }

  function enterLevel(lv) {
    level = lv;
    minViewW = lv.VB.w / 8;
    document.title = lv.title;
    document.querySelector('h1').textContent = lv.title.split(' · ')[0];
    trayTitle.textContent = lv.trayLabel;
    totalCountEl.textContent = lv.items.length;
    renderLegend();
    renderSlots();
    renderAnswer();
    renderInset();
    setActiveTab(lv.mode);
    applyGeoButtons();
    ensureGeoData(() => { renderGeoLayers(); applyGeoToggles(); });
    restart(); // 复位状态并渲染托盘
  }

  function enterProvinceLevel() {
    enterLevel(buildProvinceLevel());
  }

  function enterRegionLevel() {
    enterLevel(buildRegionLevel());
  }

  // 市级数据按需加载：meta（省级列表/不可用名单）打开选择器即取；
  // 某省的市级边界（平均 7~76KB）在点进该省时才取，避免一次拉 2.27MB 大文件
  function getCityMeta() {
    if (window.CHINA_CITY_META) return window.CHINA_CITY_META;
    if (window.CHINA_CITIES) return window.CHINA_CITIES; // 兼容旧全量数据
    return null;
  }
  function getProv(adcode) {
    const key = String(adcode);
    if (window.CHINA_CITIES && window.CHINA_CITIES.provinces[key]) return window.CHINA_CITIES.provinces[key];
    if (window.CHINA_CITY_PROV && window.CHINA_CITY_PROV[key]) return window.CHINA_CITY_PROV[key];
    return null;
  }
  function getUnavailable() {
    const m = getCityMeta();
    return m ? m.unavailable : [];
  }

  let cityMetaLoading = false;
  function ensureCityMeta(cb, attempt) {
    if (getCityMeta()) { cb(); return; }
    if (cityMetaLoading) {
      const iv = setInterval(() => {
        if (getCityMeta()) { clearInterval(iv); cb(); }
      }, 120);
      return;
    }
    cityMetaLoading = true;
    const s = document.createElement('script');
    // 小文件偶发传输中断：失败自动重试（带随机参数绕过坏的边缘缓存）
    s.src = 'data/cities/meta.js?v=' + ASSET_VER + (attempt ? '&r=' + Date.now() : '');
    s.onload = () => { cityMetaLoading = false; cb(); };
    s.onerror = () => {
      cityMetaLoading = false;
      if (attempt < 2) {
        setTimeout(() => ensureCityMeta(cb, attempt + 1), 500);
      } else {
        showCityLoadError();
      }
    };
    document.head.appendChild(s);
  }

  const cityProvLoading = {};
  function ensureProvData(adcode, cb, attempt) {
    if (getProv(adcode)) { cb(); return; }
    const key = String(adcode);
    if (cityProvLoading[key]) {
      const iv = setInterval(() => {
        if (getProv(adcode)) { clearInterval(iv); cb(); }
      }, 120);
      return;
    }
    cityProvLoading[key] = true;
    const s = document.createElement('script');
    s.src = 'data/cities/' + key + '.js?v=' + ASSET_VER + (attempt ? '&r=' + Date.now() : '');
    s.onload = () => { delete cityProvLoading[key]; cb(); };
    s.onerror = () => {
      delete cityProvLoading[key];
      if (attempt < 2) {
        setTimeout(() => ensureProvData(adcode, cb, attempt + 1), 500);
      } else {
        showCityLoadError();
      }
    };
    document.head.appendChild(s);
  }

  // 首页空闲时后台逐个预取省份市级文件：每份 7~76KB，串行下载不抢带宽；
  // 用户点击时若已取到则零等待，未取到走 ensureProvData 正常加载
  let cityPrefetchStarted = false;
  function startCityPrefetch() {
    if (cityPrefetchStarted || window.CHINA_CITIES) return;
    cityPrefetchStarted = true;
    const start = () => {
      const skip = getUnavailable().map(String);
      const list = D.provinces.map((p) => String(p.adcode)).filter((a) => skip.indexOf(a) < 0);
      let i = 0;
      const next = () => {
        if (i >= list.length) return;
        const ad = list[i++];
        if (getProv(ad)) { next(); return; }
        if (cityProvLoading[ad]) { setTimeout(next, 600); return; }
        const s = document.createElement('script');
        s.src = 'data/cities/' + ad + '.js?v=' + ASSET_VER;
        s.onload = () => next();
        s.onerror = () => next(); // 预取失败静默跳过，点击时 ensureProvData 仍会加载重试
        document.head.appendChild(s);
      };
      next();
    };
    ensureCityMeta(start);
  }

  function showCityLoadError() {
    const modal = provGrid ? provGrid.closest('.modal') : null;
    if (modal && !modal.classList.contains('hidden')) {
      provGrid.innerHTML = '';
      const msg = document.createElement('div');
      msg.className = 'picker-error';
      msg.textContent = '市级数据加载失败，请检查网络后重试';
      const retry = document.createElement('button');
      retry.className = 'first-tip-btn primary';
      retry.textContent = '重试';
      retry.addEventListener('click', () => {
        provGrid.innerHTML = '<div class="picker-loading">市级数据加载中…</div>';
        ensureCityMeta(renderPicker);
      });
      provGrid.appendChild(msg);
      provGrid.appendChild(retry);
    } else {
      alert('市级数据加载失败，请稍后重试。');
    }
  }

  function enterCityLevel(adcode) {
    ensureProvData(adcode, () => {
      const pd = getProv(adcode);
      if (!pd) return;
      picker.classList.add('hidden');
      enterLevel(buildCityLevel(pd));
    });
  }

  const REGION_NAMES = { huabei: '华北', dongbei: '东北', huadong: '华东', huazhong: '华中', huanan: '华南', xinan: '西南', xibei: '西北' };

  // ---------- 省份选择器 ----------
  function renderPicker() {
    provGrid.innerHTML = '';
    const unavail = getUnavailable();
    for (const rk of REGION_ORDER) {
      const list = D.provinces.filter((p) => p.region === rk);
      if (!list.length) continue;
      const h = document.createElement('div');
      h.className = 'picker-group-title';
      const dot = document.createElement('i');
      dot.style.background = REGION_COLORS[rk] || '#888';
      h.appendChild(dot);
      h.appendChild(document.createTextNode(list[0].regionName || REGION_NAMES[rk]));
      provGrid.appendChild(h);
      for (const p of list) {
        const b = document.createElement('button');
        b.className = 'prov-btn';
        const off = unavail.indexOf(p.adcode) >= 0;
        b.disabled = off;
        b.title = off ? '该省暂无市级边界数据' : p.name;
        const dot = document.createElement('i');
        dot.style.background = REGION_COLORS[p.region] || '#888';
        b.appendChild(dot);
        b.appendChild(document.createTextNode(p.short));
        if (!off) {
          b.addEventListener('click', () => enterCityLevel(p.adcode));
        }
        provGrid.appendChild(b);
      }
    }
  }

  function openPicker() {
    if (!getCityMeta()) provGrid.innerHTML = '<div class="picker-loading">市级数据加载中…</div>';
    ensureCityMeta(renderPicker);
    picker.classList.remove('hidden');
  }

  pickerCancel.addEventListener('click', () => {
    picker.classList.add('hidden');
    if (!level || level.mode !== 'city') setActiveTab('province');
  });
  picker.addEventListener('click', (e) => {
    if (e.target === picker) pickerCancel.click();
  });

  for (const t of tabs) {
    if (t.disabled) continue;
    t.addEventListener('click', () => {
      if (t.dataset.mode === 'province') enterProvinceLevel();
      else if (t.dataset.mode === 'region') enterRegionLevel();
      else if (t.dataset.mode === 'city') openPicker();
    });
  }

  // ---------- 胜利音效（Web Audio 现场合成喜庆号角+烟花碎响，无音频文件、无版权问题） ----------
  let fanfareCtx = null;
  function getFanfareCtx() {
    if (!fanfareCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { fanfareCtx = new AC(); } catch (e) { return null; }
    }
    if (fanfareCtx.state === 'suspended') fanfareCtx.resume();
    return fanfareCtx.state === 'running' ? fanfareCtx : null;
  }
  // 首次交互预热 AudioContext，绕开浏览器自动播放限制（游戏中必然有点击，到胜利时早已就绪）
  document.addEventListener('pointerdown', () => { getFanfareCtx(); }, { once: true, capture: true });

  function playFanfare() {
    const ctx = getFanfareCtx();
    if (!ctx) return;
    const t0 = ctx.currentTime + 0.05;
    const master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    const note = (freq, start, dur, type, vol) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(vol, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      o.connect(g);
      g.connect(master);
      o.start(start);
      o.stop(start + dur + 0.05);
    };
    const C4 = 261.63, E4 = 329.63, G4 = 392.0, C5 = 523.25, E5 = 659.25, G5 = 783.99;
    // 号角上行：C E G C'
    note(C4, t0, 0.22, 'square', 0.15);
    note(E4, t0 + 0.14, 0.22, 'square', 0.15);
    note(G4, t0 + 0.28, 0.22, 'square', 0.15);
    note(C5, t0 + 0.42, 0.9, 'square', 0.18);
    // 和弦垫
    note(C5, t0 + 0.6, 1.2, 'triangle', 0.12);
    note(E5, t0 + 0.6, 1.2, 'triangle', 0.1);
    note(G5, t0 + 0.6, 1.2, 'triangle', 0.1);
    // 烟花碎响：随机高频短音撒 2.7 秒
    for (let i = 0; i < 14; i++) {
      const st = t0 + 0.5 + Math.random() * 2.2;
      note(1200 + Math.random() * 1600, st, 0.08, 'sine', 0.1);
    }
    // 结尾上行滑音收束
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(C5, t0 + 1.8);
    o.frequency.exponentialRampToValueAtTime(1046.5, t0 + 2.3);
    g.gain.setValueAtTime(0.0001, t0 + 1.8);
    g.gain.exponentialRampToValueAtTime(0.16, t0 + 1.85);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.5);
    o.connect(g);
    g.connect(master);
    o.start(t0 + 1.8);
    o.stop(t0 + 2.6);
  }

  // ---------- 启动 ----------
  enterProvinceLevel();

  // 页面空闲后开始后台预取市级数据
  if (window.requestIdleCallback) {
    window.requestIdleCallback(startCityPrefetch, { timeout: 8000 });
  } else {
    setTimeout(startCityPrefetch, 3000);
  }

  // 首访引导弹条：默认每次打开都提示；点「不再提示」写入 localStorage 后不再出现
  const tipToast = document.getElementById('firstTipToast');
  const tipClose = document.getElementById('firstTipClose');
  const tipNever = document.getElementById('firstTipNever');
  if (tipToast && !localStorage.getItem('cnpuzzle_tip_seen')) {
    tipToast.classList.remove('hidden');
    const dismissTip = () => {
      if (tipToast.classList.contains('leaving')) return;
      tipToast.classList.add('leaving');
      setTimeout(() => tipToast.classList.add('hidden'), 380);
    };
    tipClose.addEventListener('click', dismissTip); // 仅本次关闭
    if (tipNever) {
      tipNever.addEventListener('click', () => {
        try { localStorage.setItem('cnpuzzle_tip_seen', '1'); } catch (e) { /* 隐私模式忽略 */ }
        dismissTip();
      });
    }
    setTimeout(dismissTip, 9000); // 9 秒后自动收起，下次仍会提示
  }

  // 深链：?mode=city&prov=110000 直接进入某省市级模式
  const qs = new URLSearchParams(location.search);
  if (qs.get('mode') === 'city') {
    const prov = qs.get('prov');
    if (prov) enterCityLevel(prov);
  } else if (qs.get('mode') === 'region') {
    enterRegionLevel();
  }
})();
