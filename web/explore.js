/* ============================================================
 * カバンバトル:ダッコフからの脱出 — トップダウン探索ランタイム
 * Canvas描画・仮想ジョイスティック・敵AI(パトロール+視野角アグロ)
 * game.js から Explore.start()/stop() で制御する
 * ============================================================ */
'use strict';

const Explore = (function () {
if (typeof window === 'undefined') return null;

/* ---- チューニング ---- */
const PLAYER_SPEED = 3.4;     // タイル/秒
const PLAYER_R = 0.32;        // 当たり判定半径
const ENEMY_PATROL_SPEED = 1.5;
const ENEMY_CHASE_SPEED = 2.7;
const ENEMY_R = 0.34;
const VISION_RANGE = 5.5;     // 視野距離(タイル)
const VISION_HALF_ANGLE = Math.PI * 0.32; // 視野半角(約58度)
const LOSE_SIGHT_SEC = 2.5;   // 見失ってから諦めるまで
const CATCH_DIST = 0.85;      // 捕捉=戦闘開始距離
const INTERACT_DIST = 1.25;   // あさる/回収できる距離
const EXTRACT_SEC = 3.0;      // 脱出ゾーン滞在時間
const TILE = 44;              // 描画タイルサイズ(px)

const THEME = {
  warehouse: { floor: '#2a2433', floorAlt: '#2e2838', wall: '#4a3f5c', wallTop: '#5d5172', deco: '🛢️' },
  forest:    { floor: '#1f2e22', floorAlt: '#243527', wall: '#2e4a33', wallTop: '#3d6344', deco: '🌲' },
  military:  { floor: '#2b2d26', floorAlt: '#30332a', wall: '#4d4f3e', wallTop: '#62644e', deco: '🧱' },
};
const CONTAINER_ICONS = { box: '📦', rare: '🎁', grave: '🪦', drop: '🎒' };

/* ---- 内部状態 ---- */
let canvas, ctx, mini, miniCtx;
let ex = null;          // state.raid.explore への参照
let layout = null;      // parseLayout 結果
let theme = null;
let api = null;         // { onBattle(i), onContainer(i), onExtract(), onMove(), getEnemyDef(id) }
let rafId = 0;
let lastT = 0;
let paused = false;
let running = false;
let graceT = 0;         // 戦闘後の無敵時間
let extractT = 0;       // 脱出ゲージ
let joy = { active: false, id: -1, cx: 0, cy: 0, dx: 0, dy: 0 };
let nearIdx = -1;       // 近くのコンテナindex
let runtime = [];       // 敵ごとのAIランタイム {state, face, wx, wy, wait, loseT, cool}
let decos = [];         // 装飾の位置(見た目のみ)

/* ---- 起動/停止 ---- */
function start(exploreState, apiIn) {
  ex = exploreState;
  api = apiIn;
  layout = parseLayout(ex.mapId);
  theme = THEME[ex.mapId] || THEME.warehouse;
  canvas = document.getElementById('explore-canvas');
  ctx = canvas.getContext('2d');
  mini = document.getElementById('explore-minimap');
  miniCtx = mini.getContext('2d');

  runtime = ex.enemies.map(e => ({
    state: 'patrol', face: Math.random() * Math.PI * 2,
    wx: e.x, wy: e.y, wait: Math.random() * 2, loseT: 0,
  }));

  // 装飾(壁際の床にテーマ絵文字を疑似ランダム配置)
  decos = [];
  for (let r = 1; r < layout.h - 1; r++) {
    for (let c = 1; c < layout.w - 1; c++) {
      if (!layout.walls[r][c] && ((r * 31 + c * 17) % 23 === 0) && layout.walls[r - 1][c]) {
        decos.push({ x: c + 0.5, y: r + 0.55 });
      }
    }
  }

  resize();
  paused = false;
  graceT = 1.0;
  extractT = 0;
  joy.active = false; joy.dx = 0; joy.dy = 0;
  if (!running) {
    running = true;
    lastT = performance.now();
    rafId = requestAnimationFrame(loop);
  }
  renderMinimapBase();
}

function stop() {
  running = false;
  cancelAnimationFrame(rafId);
  ex = null;
}

function setPaused(p) {
  paused = p;
  if (!p) lastT = performance.now();
}

function isRunning() { return running; }

// 戦闘から戻った直後など、敵を一時的に大人しくさせる
function calmEnemy(idx, sec) {
  if (runtime[idx]) runtime[idx].state = 'patrol';
  if (ex && ex.enemies[idx]) ex.enemies[idx].cool = sec || 4;
  graceT = Math.max(graceT, 1.2);
}

function resize() {
  if (!canvas) return;
  const wrap = canvas.parentElement;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = wrap.clientWidth * dpr;
  canvas.height = wrap.clientHeight * dpr;
  canvas.style.width = wrap.clientWidth + 'px';
  canvas.style.height = wrap.clientHeight + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/* ---- 衝突付き移動 ---- */
function moveCircle(px, py, dx, dy, rad) {
  // 軸ごとに分けて壁ずり移動
  let nx = px + dx;
  if (!circleHitsWall(nx, py, rad)) px = nx;
  let ny = py + dy;
  if (!circleHitsWall(px, ny, rad)) py = ny;
  return [px, py];
}

function circleHitsWall(x, y, rad) {
  const minC = Math.floor(x - rad), maxC = Math.floor(x + rad);
  const minR = Math.floor(y - rad), maxR = Math.floor(y + rad);
  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      if (r < 0 || c < 0 || r >= layout.h || c >= layout.w || layout.walls[r][c]) {
        // 円と矩形の距離判定
        const cx = clampN(x, c, c + 1), cy = clampN(y, r, r + 1);
        if ((x - cx) ** 2 + (y - cy) ** 2 < rad * rad) return true;
      }
    }
  }
  return false;
}
function clampN(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

/* ---- メインループ ---- */
function loop(now) {
  if (!running) return;
  rafId = requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (!ex) return;
  if (!paused) update(dt);
  render();
}

function update(dt) {
  const p = ex.player;
  if (graceT > 0) graceT -= dt;

  // プレイヤー移動
  if (joy.active && (joy.dx || joy.dy)) {
    const len = Math.hypot(joy.dx, joy.dy);
    if (len > 0.12) {
      const sp = PLAYER_SPEED * Math.min(1, len);
      const vx = joy.dx / len * sp * dt, vy = joy.dy / len * sp * dt;
      [p.x, p.y] = moveCircle(p.x, p.y, vx, vy, PLAYER_R);
    }
  }

  // 敵AI
  for (let i = 0; i < ex.enemies.length; i++) {
    const e = ex.enemies[i];
    if (!e.alive) continue;
    const rt = runtime[i];
    if (e.cool > 0) e.cool -= dt;
    const distP = Math.hypot(p.x - e.x, p.y - e.y);

    // 視界判定
    let sees = false;
    if (e.cool <= 0 && graceT <= 0 && distP < VISION_RANGE) {
      const ang = Math.atan2(p.y - e.y, p.x - e.x);
      let dAng = Math.abs(ang - rt.face);
      if (dAng > Math.PI) dAng = Math.PI * 2 - dAng;
      if ((dAng < VISION_HALF_ANGLE || distP < 1.2) && losClear(layout, e.x, e.y, p.x, p.y)) sees = true;
    }

    if (rt.state === 'patrol') {
      if (sees) { rt.state = 'chase'; rt.loseT = 0; }
      else {
        if (rt.wait > 0) { rt.wait -= dt; }
        else {
          const dw = Math.hypot(rt.wx - e.x, rt.wy - e.y);
          if (dw < 0.3) {
            // ホーム周辺の新しい巡回先
            for (let tr = 0; tr < 8; tr++) {
              const a = Math.random() * Math.PI * 2;
              const d = 1.5 + Math.random() * 3;
              const tx = e.hx + Math.cos(a) * d, ty = e.hy + Math.sin(a) * d;
              if (!isWallAt(layout, tx, ty)) { rt.wx = tx; rt.wy = ty; break; }
            }
            rt.wait = 0.6 + Math.random() * 1.6;
          } else {
            const a = Math.atan2(rt.wy - e.y, rt.wx - e.x);
            rt.face = a;
            const [nx, ny] = moveCircle(e.x, e.y, Math.cos(a) * ENEMY_PATROL_SPEED * dt, Math.sin(a) * ENEMY_PATROL_SPEED * dt, ENEMY_R);
            if (Math.abs(nx - e.x) < 1e-4 && Math.abs(ny - e.y) < 1e-4) { rt.wx = e.x; rt.wy = e.y; } // 詰まったら諦め
            e.x = nx; e.y = ny;
          }
        }
      }
    } else { // chase
      if (sees) rt.loseT = 0; else rt.loseT += dt;
      if (rt.loseT > LOSE_SIGHT_SEC) { rt.state = 'patrol'; rt.wx = e.hx; rt.wy = e.hy; continue; }
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      rt.face = a;
      [e.x, e.y] = moveCircle(e.x, e.y, Math.cos(a) * ENEMY_CHASE_SPEED * dt, Math.sin(a) * ENEMY_CHASE_SPEED * dt, ENEMY_R);
      if (Math.hypot(p.x - e.x, p.y - e.y) < CATCH_DIST && graceT <= 0) {
        api.onBattle(i);
        return;
      }
    }
  }

  // 近くのコンテナ
  nearIdx = -1;
  let best = INTERACT_DIST;
  for (let i = 0; i < ex.containers.length; i++) {
    const c = ex.containers[i];
    const d = Math.hypot(p.x - c.x, p.y - c.y);
    if (d < best) { best = d; nearIdx = i; }
  }
  const btn = document.getElementById('btn-interact');
  if (nearIdx >= 0) {
    const kind = ex.containers[nearIdx].kind;
    btn.textContent = kind === 'grave' ? '🪦 回収する' : CONTAINER_ICONS[kind] + ' あさる';
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }

  // 脱出ゾーン
  let onExit = false;
  for (const z of ex.exits) {
    if (Math.hypot(p.x - z.x, p.y - z.y) < 0.9) { onExit = true; break; }
  }
  const bar = document.getElementById('extract-bar');
  if (onExit) {
    extractT += dt;
    bar.classList.remove('hidden');
    document.getElementById('extract-fill').style.width = Math.min(100, extractT / EXTRACT_SEC * 100) + '%';
    if (extractT >= EXTRACT_SEC) {
      bar.classList.add('hidden');
      api.onExtract();
      return;
    }
  } else {
    extractT = 0;
    bar.classList.add('hidden');
  }
}

/* ---- 描画 ---- */
function render() {
  if (!ex || !ctx) return;
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const p = ex.player;
  // カメラはプレイヤー中心、ただしマップ外をなるべく見せない
  const mapW = layout.w * TILE, mapH = layout.h * TILE;
  const clampCam = (v, size, mapSize) =>
    mapSize <= size ? (mapSize - size) / 2 : clampN(v, -TILE, mapSize - size + TILE);
  const camX = clampCam(p.x * TILE - W / 2, W, mapW);
  const camY = clampCam(p.y * TILE - H / 2, H, mapH);

  ctx.fillStyle = '#0d0a12';
  ctx.fillRect(0, 0, W, H);

  const c0 = Math.max(0, Math.floor(camX / TILE)), c1 = Math.min(layout.w - 1, Math.ceil((camX + W) / TILE));
  const r0 = Math.max(0, Math.floor(camY / TILE)), r1 = Math.min(layout.h - 1, Math.ceil((camY + H) / TILE));

  // 床と壁
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const x = c * TILE - camX, y = r * TILE - camY;
      if (layout.walls[r][c]) {
        ctx.fillStyle = theme.wall;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = theme.wallTop;
        ctx.fillRect(x, y, TILE, TILE * 0.22);
      } else {
        ctx.fillStyle = (r + c) % 2 ? theme.floor : theme.floorAlt;
        ctx.fillRect(x, y, TILE, TILE);
      }
    }
  }

  const drawEmoji = (em, x, y, size) => {
    ctx.font = size + 'px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(em, x, y);
  };
  const toScr = (wx, wy) => [wx * TILE - camX, wy * TILE - camY];
  const onScreen = (x, y, m) => x > -m && x < W + m && y > -m && y < H + m;

  // 装飾
  for (const d of decos) {
    const [x, y] = toScr(d.x, d.y);
    if (onScreen(x, y, TILE)) { ctx.globalAlpha = 0.5; drawEmoji(theme.deco, x, y, TILE * 0.6); ctx.globalAlpha = 1; }
  }

  // 脱出ゾーン
  const t = performance.now() / 1000;
  for (const z of ex.exits) {
    const [x, y] = toScr(z.x, z.y);
    if (!onScreen(x, y, TILE * 2)) continue;
    const pulse = 0.55 + 0.25 * Math.sin(t * 3);
    ctx.fillStyle = 'rgba(70, 220, 130, ' + (pulse * 0.35) + ')';
    ctx.beginPath();
    ctx.arc(x, y, TILE * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 220, 130, ' + pulse + ')';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawEmoji('🚪', x, y, TILE * 0.7);
  }

  // コンテナ
  for (let i = 0; i < ex.containers.length; i++) {
    const c = ex.containers[i];
    const [x, y] = toScr(c.x, c.y);
    if (!onScreen(x, y, TILE)) continue;
    if (i === nearIdx) {
      ctx.fillStyle = 'rgba(255, 215, 80, 0.25)';
      ctx.beginPath(); ctx.arc(x, y, TILE * 0.6, 0, Math.PI * 2); ctx.fill();
    }
    drawEmoji(CONTAINER_ICONS[c.kind] || '📦', x, y, TILE * 0.75);
  }

  // 敵 + 視野コーン
  for (let i = 0; i < ex.enemies.length; i++) {
    const e = ex.enemies[i];
    if (!e.alive) continue;
    const [x, y] = toScr(e.x, e.y);
    if (!onScreen(x, y, TILE * (VISION_RANGE + 1))) continue;
    const rt = runtime[i];
    const chasing = rt.state === 'chase';
    // 視野コーン
    ctx.fillStyle = chasing ? 'rgba(255, 80, 80, 0.16)' : 'rgba(255, 220, 100, 0.10)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, VISION_RANGE * TILE, rt.face - VISION_HALF_ANGLE, rt.face + VISION_HALF_ANGLE);
    ctx.closePath();
    ctx.fill();
    // 本体
    const def = api.getEnemyDef(e.id);
    drawEmoji(def.icon, x, y, TILE * (e.elite ? 1.0 : 0.8));
    if (e.elite) drawEmoji('👑', x, y - TILE * 0.65, TILE * 0.45);
    if (chasing) drawEmoji('❗', x + TILE * 0.4, y - TILE * 0.55, TILE * 0.5);
  }

  // プレイヤー
  {
    const [x, y] = toScr(p.x, p.y);
    if (graceT > 0) {
      ctx.fillStyle = 'rgba(120, 200, 255, 0.2)';
      ctx.beginPath(); ctx.arc(x, y, TILE * 0.55, 0, Math.PI * 2); ctx.fill();
    }
    drawEmoji('🧑', x, y, TILE * 0.85);
  }

  renderMinimapOverlay();
}

/* ---- ミニマップ ---- */
let miniBase = null;
function renderMinimapBase() {
  const scale = 3;
  miniBase = document.createElement('canvas');
  miniBase.width = layout.w * scale;
  miniBase.height = layout.h * scale;
  const m = miniBase.getContext('2d');
  m.fillStyle = 'rgba(15, 12, 20, 0.85)';
  m.fillRect(0, 0, miniBase.width, miniBase.height);
  m.fillStyle = 'rgba(255,255,255,0.28)';
  for (let r = 0; r < layout.h; r++) {
    for (let c = 0; c < layout.w; c++) {
      if (layout.walls[r][c]) m.fillRect(c * scale, r * scale, scale, scale);
    }
  }
  mini.width = miniBase.width;
  mini.height = miniBase.height;
  mini.style.width = (miniBase.width) + 'px';
  mini.style.height = (miniBase.height) + 'px';
}

function renderMinimapOverlay() {
  if (!miniBase) return;
  const scale = 3;
  miniCtx.clearRect(0, 0, mini.width, mini.height);
  miniCtx.drawImage(miniBase, 0, 0);
  for (const z of ex.exits) {
    miniCtx.fillStyle = '#46dc82';
    miniCtx.fillRect(z.x * scale - 2, z.y * scale - 2, 4, 4);
  }
  for (const c of ex.containers) {
    if (c.kind === 'grave') {
      miniCtx.fillStyle = '#cfa8ff';
      miniCtx.fillRect(c.x * scale - 2, c.y * scale - 2, 4, 4);
    }
  }
  const p = ex.player;
  miniCtx.fillStyle = '#7ec8ff';
  miniCtx.beginPath();
  miniCtx.arc(p.x * scale, p.y * scale, 2.5, 0, Math.PI * 2);
  miniCtx.fill();
}

/* ---- 仮想ジョイスティック ---- */
function bindJoystick() {
  const zone = document.getElementById('joy-zone');
  const base = document.getElementById('joy-base');
  const knob = document.getElementById('joy-knob');
  const RADIUS = 48;

  zone.addEventListener('pointerdown', e => {
    if (joy.active) return;
    joy.active = true;
    joy.id = e.pointerId;
    joy.cx = e.clientX; joy.cy = e.clientY;
    joy.dx = 0; joy.dy = 0;
    base.style.left = (e.clientX - zone.getBoundingClientRect().left) + 'px';
    base.style.top = (e.clientY - zone.getBoundingClientRect().top) + 'px';
    base.classList.add('on');
    knob.style.transform = 'translate(-50%, -50%)';
    zone.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  zone.addEventListener('pointermove', e => {
    if (!joy.active || e.pointerId !== joy.id) return;
    let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy;
    const len = Math.hypot(dx, dy);
    if (len > RADIUS) { dx = dx / len * RADIUS; dy = dy / len * RADIUS; }
    joy.dx = dx / RADIUS; joy.dy = dy / RADIUS;
    knob.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
    e.preventDefault();
  });
  const end = e => {
    if (!joy.active || e.pointerId !== joy.id) return;
    joy.active = false; joy.dx = 0; joy.dy = 0;
    base.classList.remove('on');
    knob.style.transform = 'translate(-50%, -50%)';
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);

  // キーボード(WASD/矢印)も対応 — PCテスト用
  const keys = {};
  const applyKeys = () => {
    const dx = (keys.d || keys.ArrowRight ? 1 : 0) - (keys.a || keys.ArrowLeft ? 1 : 0);
    const dy = (keys.s || keys.ArrowDown ? 1 : 0) - (keys.w || keys.ArrowUp ? 1 : 0);
    if (dx || dy) { joy.active = true; joy.id = -99; joy.dx = dx; joy.dy = dy; }
    else if (joy.id === -99) { joy.active = false; joy.dx = 0; joy.dy = 0; }
  };
  window.addEventListener('keydown', e => {
    if (!running || paused) return;
    if (['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) {
      keys[e.key] = true; applyKeys(); e.preventDefault();
    }
  });
  window.addEventListener('keyup', e => { keys[e.key] = false; applyKeys(); });
}

function bindInteract() {
  document.getElementById('btn-interact').addEventListener('click', () => {
    if (nearIdx >= 0 && api) api.onContainer(nearIdx);
  });
}

window.addEventListener('resize', () => { if (running) resize(); });

let bound = false;
function bindOnce() {
  if (bound) return;
  bound = true;
  bindJoystick();
  bindInteract();
}

return { start, stop, setPaused, isRunning, calmEnemy, bindOnce, resize };
})();
