/* ============================================================
 * カバンバトル:ダッコフからの脱出 — UI層
 * engine.js のデータ・ロジックを使って画面を動かす
 * ============================================================ */
'use strict';

(function () {
if (typeof window === 'undefined') return; // Node読み込み時はUIなし

const $ = sel => document.querySelector(sel);
const SAVE_KEY = 'duckpack_save_v2';

const screens = {
  title: $('#screen-title'), base: $('#screen-base'), raid: $('#screen-raid'),
  battle: $('#screen-battle'), result: $('#screen-result'),
};

function showScreen(name) {
  for (const s of Object.values(screens)) s.classList.remove('active');
  screens[name].classList.add('active');
}

function fmtN(n) { return Math.round(n).toLocaleString('ja-JP'); }
function money(cur, n) { return CUR[cur].sym + fmtN(n); }
function mapById(id) { return MAPS.find(m => m.id === id); }

/* ============ 状態 ============ */
let state = null;
const ui = {
  tab: 'sortie',
  sel: null,            // {kind:'grid',uid} | {kind:'stash',defId} | {kind:'tray',idx}
  selectedMap: 'warehouse',
  overlayOpen: false,   // レイド中の漁り/カバンオーバーレイ
  newArmed: false,      // はじめからの上書き確認
};

function newGameState() {
  let uid = 1;
  const mk = (defId, r, c, rot) => ({ uid: uid++, defId, r, c, rot: rot || 0 });
  return {
    day: 1,
    wallet: { rub: 15000, usd: 0, eur: 0 },
    bag: [mk('bag_big', 2, 2), mk('wood_sword', 2, 2), mk('pistol', 2, 4), mk('bread', 3, 2)],
    stash: { bread: 2, heal_potion: 1, helmet: 1 },
    market: newMarket(),
    graves: {},   // mapId -> { x, y, items: [defId] }
    raid: null,
    escaped: false,
    stats: { raids: 0, extracts: 0, deaths: 0, kills: 0 },
    uidCounter: uid,
  };
}

function newItem(defId, r, c, rot) {
  return { uid: state.uidCounter++, defId, r: r | 0, c: c | 0, rot: rot | 0 };
}

function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* 容量超過等は無視 */ }
}
function loadSave() {
  try {
    const s = localStorage.getItem(SAVE_KEY);
    return s ? JSON.parse(s) : null;
  } catch (e) { return null; }
}

/* ============ 共通ヘルパー ============ */
function inRaid() { return !!state.raid; }
function curLoadout() { return computeLoadout(state.bag); }

// ルーブル換算の価格(資産表示用)
function rubPriceOf(defId) {
  const def = CATALOG[defId];
  const p = priceOf(state.market, defId);
  return def.cur === 'rub' ? p : Math.round(p * fxRateOf(state.market, def.cur));
}

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2000);
}

function sparkSVG(hist, current) {
  const data = (hist || []).concat(current != null ? [current] : []);
  if (data.length < 2) return '';
  const min = Math.min(...data), max = Math.max(...data);
  const span = Math.max(1e-9, max - min);
  const W = 64, H = 20;
  const pts = data.map((v, i) =>
    (i / (data.length - 1) * W).toFixed(1) + ',' + (H - 2 - (v - min) / span * (H - 4)).toFixed(1)
  ).join(' ');
  const up = data[data.length - 1] >= data[0];
  const color = up ? '#5ddb6e' : '#ff5d6e';
  return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '">' +
    '<polyline points="' + pts + '" fill="none" stroke="' + color + '" stroke-width="1.5"/></svg>';
}

function trendHTML(pct) {
  const cls = pct > 0.5 ? 'up' : pct < -0.5 ? 'down' : 'flat';
  const arrow = pct > 0.5 ? '▲' : pct < -0.5 ? '▼' : '─';
  return '<span class="trend ' + cls + '">' + arrow + Math.abs(pct).toFixed(1) + '%</span>';
}

/* ============ パックパネル(カバン+情報。拠点とレイドで共用) ============ */
function movePack(slot) {
  const panel = $('#pack-panel');
  const target = slot === 'raid' ? $('#pack-slot-raid') : $('#pack-slot-base');
  if (panel.parentElement !== target) target.appendChild(panel);
}

function cellPx() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cell'));
}

function renderGrid() {
  const grid = $('#grid');
  const cs = cellPx();
  grid.style.width = (COLS * cs + 6) + 'px';
  grid.style.height = (ROWS * cs + 6) + 'px';
  grid.innerHTML = '';
  const storage = bagCells(state.bag);
  const secure = new Set();
  for (const it of state.bag) {
    const def = CATALOG[it.defId];
    if (def.type === 'bag' && def.secure) {
      for (const [r, c] of itemCells(it)) secure.add(cellKey(r, c));
    }
  }
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const d = document.createElement('div');
      const k = cellKey(r, c);
      d.className = 'cell' + (storage.has(k) ? ' storage' : '') + (secure.has(k) ? ' secure' : '');
      d.style.left = (c * cs + 3) + 'px';
      d.style.top = (r * cs + 3) + 'px';
      d.dataset.r = r; d.dataset.c = c;
      grid.appendChild(d);
    }
  }
  for (const it of state.bag) grid.appendChild(makeItemEl(it, cs));
}

function makeItemEl(it, cs) {
  const def = CATALOG[it.defId];
  const cells = rotatedShape(def.shape, it.rot);
  const maxR = Math.max(...cells.map(c => c[0])) + 1;
  const maxC = Math.max(...cells.map(c => c[1])) + 1;
  const el = document.createElement('div');
  const selected = ui.sel && ui.sel.kind === 'grid' && ui.sel.uid === it.uid;
  el.className = 'gitem' + (def.type === 'bag' ? ' bag' : '') + (selected ? ' selected' : '');
  el.style.left = (it.c * cs + 3) + 'px';
  el.style.top = (it.r * cs + 3) + 'px';
  el.style.width = (maxC * cs) + 'px';
  el.style.height = (maxR * cs) + 'px';
  el.dataset.uid = it.uid;
  for (const [r, c] of cells) {
    const b = document.createElement('div');
    b.className = 'cellblock ' + (def.type === 'bag' ? (def.secure ? 'secureblock' : 'bagblock') : 'rar-' + def.rarity);
    b.style.left = (c * cs) + 'px';
    b.style.top = (r * cs) + 'px';
    el.appendChild(b);
  }
  const ic = document.createElement('div');
  ic.className = 'icon';
  ic.textContent = def.icon;
  el.appendChild(ic);
  return el;
}

function describeGridItem(it) {
  const def = CATALOG[it.defId];
  const lo = curLoadout();
  let html = '<b>' + def.icon + ' ' + def.name + '</b> … ' + def.desc;
  if (def.type === 'weapon') {
    const b = lo.buffs.get(it.uid);
    const st = def.stats;
    const dmg = st.dmg + (b ? b.dmg : 0);
    const cd = Math.max(0.4, st.cd * (b ? b.cdMul : 1));
    const crit = Math.min(1, (st.crit || 0) + (b ? b.crit : 0));
    const poison = (st.poison || 0) + (b ? b.poison : 0);
    html += '<br>攻撃 <b>' + dmg + '</b> / 間隔 <b>' + (Math.round(cd * 10) / 10) + '秒</b>';
    if (crit) html += ' / 会心 ' + Math.round(crit * 100) + '%';
    if (poison) html += ' / 毒 ' + poison;
    if (b && (b.dmg || b.cdMul !== 1 || b.poison || b.crit)) html += ' <span class="syn">(シナジー適用中!)</span>';
  }
  if (def.type === 'armor') {
    const b = lo.buffs.get(it.uid);
    const armor = (def.stats.armor || 0) + (b ? b.armor : 0);
    html += '<br>シールド <b>' + armor + '</b>';
    if (b && b.armor) html += ' <span class="syn">(シナジー適用中!)</span>';
  }
  html += '<br>市場価格: <b>' + money(def.cur, priceOf(state.market, it.defId)) + '</b>';
  return html;
}

function describeDef(defId, extra) {
  const def = CATALOG[defId];
  let html = '<b>' + def.icon + ' ' + def.name + '</b> … ' + def.desc;
  html += '<br>市場価格: <b>' + money(def.cur, priceOf(state.market, defId)) + '</b>';
  if (extra) html += '<br>' + extra;
  return html;
}

function renderInfo() {
  const text = $('#info-text');
  const actions = $('#info-actions');
  const btnUse = $('#btn-use');
  const btnStow = $('#btn-stow');
  actions.classList.add('hidden');
  btnUse.classList.add('hidden');

  if (!ui.sel) {
    text.innerHTML = inRaid()
      ? '拾ったものをカバンへドラッグ。カバンの外へドラッグで降ろす。'
      : 'アイテムをタップで詳細。倉庫⇔カバンはドラッグで移動。';
    return;
  }
  if (ui.sel.kind === 'grid') {
    const it = state.bag.find(x => x.uid === ui.sel.uid);
    if (!it) { ui.sel = null; renderInfo(); return; }
    const def = CATALOG[it.defId];
    text.innerHTML = describeGridItem(it);
    actions.classList.remove('hidden');
    btnStow.textContent = inRaid() ? '⬇️ おろす' : '📥 しまう';
    const isBag = def.type === 'bag';
    btnStow.disabled = isBag && bagHasContents(state.bag, it);
    if (inRaid() && def.type === 'food') {
      btnUse.classList.remove('hidden');
      btnUse.textContent = def.icon + ' 使う(HP+' + def.food.heal + ')';
    }
  } else if (ui.sel.kind === 'stash') {
    const n = state.stash[ui.sel.defId] || 0;
    text.innerHTML = describeDef(ui.sel.defId, '所持数 x' + n + ' … カバンへドラッグで装備');
  } else if (ui.sel.kind === 'tray') {
    const tray = curTray();
    const defId = tray && tray[ui.sel.idx];
    if (defId == null) { ui.sel = null; renderInfo(); return; }
    text.innerHTML = describeDef(defId, 'カバンへドラッグで持ち出す。入れなかった分はこの場に残る');
  }
}

function renderSummary() {
  const lo = curLoadout();
  const dps = lo.weapons.reduce((s, w) => s + w.dmg * (1 + w.crit) / w.cd, 0);
  const value = state.bag.reduce((s, it) => s + rubPriceOf(it.defId), 0);
  const parts = [
    '❤️HP ' + lo.maxHp,
    '🛡️シールド ' + lo.armor,
    '⚔️DPS ' + (Math.round(dps * 10) / 10),
    '💼資産 ₽' + fmtN(value),
  ];
  if (lo.regen) parts.push('💚再生 ' + (Math.round(lo.regen * 10) / 10) + '/秒');
  if (lo.healOnce) parts.push('🧪回復 ' + lo.healOnce);
  if (lo.startPoison) parts.push('☠️開幕毒 ' + lo.startPoison);
  $('#summary-bar').innerHTML = parts.map(p => '<span>' + p + '</span>').join('');
}

function renderPack() {
  renderGrid();
  renderInfo();
  renderSummary();
}

/* ============ 拠点画面 ============ */
function renderBaseTopbar() {
  $('#ui-day').textContent = '📅 ' + state.day + '日目' + (state.escaped ? ' 👑' : '');
  $('#ui-rub').textContent = '₽' + fmtN(state.wallet.rub);
  $('#ui-usd').textContent = '$' + fmtN(state.wallet.usd);
  $('#ui-eur').textContent = '€' + fmtN(state.wallet.eur);
}

function setTab(tab) {
  ui.tab = tab;
  for (const b of document.querySelectorAll('.tab-btn')) {
    b.classList.toggle('active', b.dataset.tab === tab);
  }
  $('#tab-sortie').classList.toggle('hidden', tab !== 'sortie');
  $('#tab-market').classList.toggle('hidden', tab !== 'market');
  $('#tab-fx').classList.toggle('hidden', tab !== 'fx');
  renderBase();
}

function renderBase() {
  renderBaseTopbar();
  if (ui.tab === 'sortie') {
    movePack('base');
    renderPack();
    renderStash();
    renderMaps();
  } else if (ui.tab === 'market') {
    renderMarket();
  } else {
    renderFx();
  }
}

function stashEntries() {
  const ids = Object.keys(state.stash).filter(id => state.stash[id] > 0);
  ids.sort((a, b) => {
    const ta = TYPE_ORDER.indexOf(CATALOG[a].type), tb = TYPE_ORDER.indexOf(CATALOG[b].type);
    if (ta !== tb) return ta - tb;
    return CATALOG[b].rarity - CATALOG[a].rarity;
  });
  return ids;
}

function renderStash() {
  const wrap = $('#stash-cards');
  wrap.innerHTML = '';
  const ids = stashEntries();
  if (ids.length === 0) {
    wrap.innerHTML = '<div class="stash-empty">倉庫は空っぽ。レイドで稼ごう!</div>';
    return;
  }
  for (const id of ids) {
    const def = CATALOG[id];
    const card = document.createElement('div');
    const selected = ui.sel && ui.sel.kind === 'stash' && ui.sel.defId === id;
    card.className = 'stash-card' + (selected ? ' selected' : '');
    card.dataset.defid = id;
    card.innerHTML =
      '<div class="s-rar rar-' + def.rarity + '"></div>' +
      '<div class="s-icon">' + def.icon + '</div>' +
      '<div class="s-name">' + def.name + '</div>' +
      '<div class="s-count">x' + state.stash[id] + '</div>';
    wrap.appendChild(card);
  }
}

function renderMaps() {
  const wrap = $('#map-cards');
  wrap.innerHTML = '';
  for (const m of MAPS) {
    const card = document.createElement('div');
    card.className = 'map-card' + (ui.selectedMap === m.id ? ' selected' : '');
    card.dataset.mapid = m.id;
    const grave = state.graves[m.id];
    card.innerHTML =
      '<div class="m-top">' + m.icon + ' <b>' + m.name + '</b> <span class="danger">' + '☠️'.repeat(m.danger) + '</span></div>' +
      '<div class="m-desc">' + m.desc + ' (危険ゾーン ' + m.depth + '段階)</div>' +
      (grave ? '<div class="m-grave">🪦 墓標あり — アイテム' + grave.items.length + '個が落ちている</div>' : '');
    wrap.appendChild(card);
  }
  const hasWeapon = state.bag.some(it => CATALOG[it.defId].type === 'weapon');
  $('#btn-sortie').disabled = !hasWeapon;
  $('#sortie-warn').textContent = hasWeapon ? '' : '⚠️ 武器をカバンに入れないと出撃できない';
}

/* ---------- マーケット ---------- */
function renderMarket() {
  const m = state.market;
  $('#news-bar').innerHTML = (m.newsToday || []).map(t => '<div>' + t + '</div>').join('');

  // 脱出チケット
  const w = state.wallet;
  const ok = c => w[c] >= ESCAPE_COST[c];
  const costHTML = ['rub', 'usd', 'eur'].map(c =>
    '<span class="' + (ok(c) ? 'cost-ok' : 'cost-ng') + '">' + money(c, ESCAPE_COST[c]) + '</span>'
  ).join(' + ');
  if (state.escaped) {
    $('#ticket-row').innerHTML = '<span class="t-icon">🎫</span><div class="t-main"><b>脱出チケット</b><br><span class="cost-ok">👑 クリア済み!おつかれさま</span></div>';
  } else {
    $('#ticket-row').innerHTML =
      '<span class="t-icon">🎫</span>' +
      '<div class="t-main"><b>脱出チケット</b> — これを買えばダッコフから脱出できる<br>' + costHTML + '</div>' +
      '<button id="btn-ticket" class="btn btn-small btn-primary"' + (ok('rub') && ok('usd') && ok('eur') ? '' : ' disabled') + '>購入</button>';
  }

  // アイテム一覧(種別ごと)
  const list = $('#market-list');
  list.innerHTML = '';
  for (const type of TYPE_ORDER) {
    const ids = Object.keys(CATALOG).filter(id => CATALOG[id].type === type);
    if (ids.length === 0) continue;
    const head = document.createElement('div');
    head.className = 'm-head';
    head.textContent = TYPE_NAMES[type];
    list.appendChild(head);
    for (const id of ids) {
      const def = CATALOG[id];
      const p = priceOf(m, id);
      const hist = m.prices[id].hist;
      const pct = changePct(hist.slice(0, -1), p);
      const own = state.stash[id] || 0;
      const canBuy = state.wallet[def.cur] >= p;
      const row = document.createElement('div');
      row.className = 'm-row';
      row.dataset.defid = id;
      row.innerHTML =
        '<span class="m-icon">' + def.icon + '</span>' +
        '<div class="m-main">' +
          '<div class="m-name">' + def.name + (own ? ' <span class="m-own">x' + own + '</span>' : '') + '</div>' +
          '<div class="m-sub"><b>' + money(def.cur, p) + '</b> ' + trendHTML(pct) + '</div>' +
        '</div>' +
        sparkSVG(hist) +
        '<div class="m-btns">' +
          '<button class="btn btn-small m-buy"' + (canBuy ? '' : ' disabled') + '>買</button>' +
          '<button class="btn btn-small m-sell"' + (own ? '' : ' disabled') + '>売 ' + money(def.cur, sellValueOf(m, id)) + '</button>' +
        '</div>';
      list.appendChild(row);
    }
  }
}

function buyFromMarket(defId) {
  const def = CATALOG[defId];
  const p = priceOf(state.market, defId);
  if (state.wallet[def.cur] < p) { toast('⚠️ ' + CUR[def.cur].name + 'が足りない'); return; }
  state.wallet[def.cur] -= p;
  state.stash[defId] = (state.stash[defId] || 0) + 1;
  pushPressure(state.market, defId, -0.1);
  toast(def.icon + ' ' + def.name + ' を購入 (-' + money(def.cur, p) + ')');
  save();
  renderBaseTopbar();
  renderMarket();
}

function sellToMarket(defId) {
  const def = CATALOG[defId];
  if (!(state.stash[defId] > 0)) return;
  const v = sellValueOf(state.market, defId);
  state.stash[defId]--;
  if (state.stash[defId] <= 0) delete state.stash[defId];
  state.wallet[def.cur] += v;
  pushPressure(state.market, defId, 0.15);
  toast(def.icon + ' ' + def.name + ' を売却 (+' + money(def.cur, v) + ') 売りすぎると値が下がるぞ');
  save();
  renderBaseTopbar();
  renderMarket();
}

function buyTicket() {
  const w = state.wallet;
  for (const c of ['rub', 'usd', 'eur']) {
    if (w[c] < ESCAPE_COST[c]) { toast('⚠️ 資金が足りない'); return; }
  }
  for (const c of ['rub', 'usd', 'eur']) w[c] -= ESCAPE_COST[c];
  state.escaped = true;
  save();
  const st = state.stats;
  showResult({
    emoji: '👑', title: '脱出成功!!',
    detail: state.day + '日目、ついにダッコフからの脱出を果たした!\n\n' +
      '出撃 ' + st.raids + '回 / 生還 ' + st.extracts + '回 / 死亡 ' + st.deaths + '回 / 撃破 ' + st.kills + '体\n\n' +
      'クリア後もこの世界で続けて遊べます。',
    label: 'つづけて遊ぶ',
    cb: () => { showScreen('base'); renderBase(); },
  });
}

/* ---------- 両替 ---------- */
function renderFx() {
  const m = state.market;
  $('#fx-wallet').innerHTML =
    '<div class="fx-w"><span>₽</span><b>' + fmtN(state.wallet.rub) + '</b><small>ルーブル</small></div>' +
    '<div class="fx-w"><span>$</span><b>' + fmtN(state.wallet.usd) + '</b><small>ドル</small></div>' +
    '<div class="fx-w"><span>€</span><b>' + fmtN(state.wallet.eur) + '</b><small>ユーロ</small></div>';

  const rows = $('#fx-rows');
  rows.innerHTML = '';
  for (const cur of ['usd', 'eur']) {
    const rate = fxRateOf(m, cur);
    const hist = m.fx[cur].hist;
    const pct = changePct(hist.slice(0, -1), rate);
    const row = document.createElement('div');
    row.className = 'fx-row';
    const btns = [100, 1000].map(amt => {
      const cost = Math.ceil(amt * rate * (1 + FX_FEE));
      const gain = Math.floor(amt * rate * (1 - FX_FEE));
      return '<button class="btn btn-small fx-btn" data-cur="' + cur + '" data-amt="' + amt + '" data-dir="buy"' +
          (state.wallet.rub >= cost ? '' : ' disabled') + '>買' + CUR[cur].sym + amt + '<small>₽' + fmtN(cost) + '</small></button>' +
        '<button class="btn btn-small fx-btn" data-cur="' + cur + '" data-amt="' + amt + '" data-dir="sell"' +
          (state.wallet[cur] >= amt ? '' : ' disabled') + '>売' + CUR[cur].sym + amt + '<small>₽' + fmtN(gain) + '</small></button>';
    }).join('');
    row.innerHTML =
      '<div class="fx-top"><b>' + CUR[cur].sym + ' ' + CUR[cur].name + '</b> ' +
      '<span class="fx-rate">1' + CUR[cur].sym + ' = ₽' + (Math.round(rate * 10) / 10) + '</span> ' +
      trendHTML(pct) + ' ' + sparkSVG(hist) + '</div>' +
      '<div class="fx-btns">' + btns + '</div>';
    rows.appendChild(row);
  }
  $('#fx-note').textContent = '両替手数料 ' + Math.round(FX_FEE * 100) + '%。安く買って高く売れ!ドル建て・ユーロ建てのアイテムを買うには両替が必要。';
}

function exchange(cur, amt, dir) {
  const rate = fxRateOf(state.market, cur);
  if (dir === 'buy') {
    const cost = Math.ceil(amt * rate * (1 + FX_FEE));
    if (state.wallet.rub < cost) { toast('⚠️ ルーブルが足りない'); return; }
    state.wallet.rub -= cost;
    state.wallet[cur] += amt;
    toast(CUR[cur].sym + amt + ' を購入 (-₽' + fmtN(cost) + ')');
  } else {
    if (state.wallet[cur] < amt) { toast('⚠️ ' + CUR[cur].name + 'が足りない'); return; }
    const gain = Math.floor(amt * rate * (1 - FX_FEE));
    state.wallet[cur] -= amt;
    state.wallet.rub += gain;
    toast(CUR[cur].sym + amt + ' を売却 (+₽' + fmtN(gain) + ')');
  }
  save();
  renderBaseTopbar();
  renderFx();
}

/* ============ レイド(トップダウン探索) ============ */
let hudTimer = null;

function startRaid(mapId) {
  const lo = curLoadout();
  if (lo.weapons.length === 0) { toast('⚠️ 武器をカバンに入れよう'); return; }
  const map = mapById(mapId);
  state.raid = {
    mapId, hp: lo.maxHp,
    explore: genExplore(map, state.graves[mapId]),
    openIdx: -1, blessing: 0,
  };
  state.stats.raids++;
  ui.sel = null;
  ui.overlayOpen = false;
  save();
  enterRaidScreen();
  toast('🧭 ' + map.name + 'に到着。緑の🚪が脱出ゾーンだ');
}

// レイド画面へ入る(出撃時・戦闘から復帰時・セーブ再開時 共通)
function enterRaidScreen() {
  showScreen('raid');
  $('#raid-overlay').classList.add('hidden');
  ui.overlayOpen = false;
  renderRaidHUD();
  Explore.bindOnce();
  Explore.start(state.raid.explore, exploreApi);
  clearInterval(hudTimer);
  hudTimer = setInterval(() => {
    if (state && state.raid && screens.raid.classList.contains('active')) renderRaidHUD();
  }, 400);
}

function leaveRaidScreen() {
  Explore.stop();
  clearInterval(hudTimer);
  hudTimer = null;
}

const exploreApi = {
  getEnemyDef: id => ENEMIES[id],
  onBattle: idx => {
    const e = state.raid.explore.enemies[idx];
    leaveRaidScreen();
    save();
    startRaidBattle(idx, e.id, e.elite, e.zone);
  },
  onContainer: idx => openContainer(idx),
  onExtract: () => { leaveRaidScreen(); extraction(); },
};

function renderRaidHUD() {
  const raid = state.raid;
  if (!raid) return;
  const map = mapById(raid.mapId);
  const lo = curLoadout();
  raid.hp = Math.min(raid.hp, lo.maxHp);
  const p = raid.explore.player;
  const zone = zoneOfPos(raid.explore, map.depth, p.x, p.y);
  $('#raid-name').textContent = map.icon + ' ' + map.name;
  $('#raid-zone').textContent = '☠️ ゾーン ' + zone + '/' + map.depth;
  $('#raid-day').textContent = '📅 ' + state.day + '日目';
  $('#raid-hp-fill').style.width = Math.max(0, Math.min(100, raid.hp / lo.maxHp * 100)) + '%';
  $('#raid-hp-text').textContent = '❤️ ' + Math.ceil(raid.hp) + '/' + lo.maxHp;
}

/* ---------- 漁り/カバンオーバーレイ ---------- */
const OVERLAY_TITLES = { box: '📦 物資', rare: '🎁 レアな物資', grave: '🪦 自分の墓標', drop: '🎒 置いた荷物' };

function curTray() {
  const raid = state.raid;
  if (!raid || !ui.overlayOpen || raid.openIdx < 0) return null;
  const c = raid.explore.containers[raid.openIdx];
  return c ? c.items : null;
}

function openContainer(idx) {
  const raid = state.raid;
  raid.openIdx = idx;
  ui.overlayOpen = true;
  ui.sel = null;
  Explore.setPaused(true);
  const c = raid.explore.containers[idx];
  $('#overlay-title').textContent = OVERLAY_TITLES[c.kind] || '📦 物資';
  $('#raid-overlay').classList.remove('hidden');
  renderOverlay();
  if (c.kind === 'grave') toast('🪦 置いていったアイテムを回収しよう');
}

function openBagOverlay() {
  const raid = state.raid;
  raid.openIdx = -1;
  ui.overlayOpen = true;
  ui.sel = null;
  Explore.setPaused(true);
  $('#overlay-title').textContent = '🎒 カバン整理';
  $('#raid-overlay').classList.remove('hidden');
  renderOverlay();
}

function closeOverlay() {
  const raid = state.raid;
  if (!raid) return;
  // 空になったコンテナを削除(墓標が空になったら墓標自体も消す)
  if (raid.openIdx >= 0) {
    const c = raid.explore.containers[raid.openIdx];
    if (c && c.items.length === 0) {
      raid.explore.containers.splice(raid.openIdx, 1);
      if (c.kind === 'grave') delete state.graves[raid.mapId];
    }
  }
  raid.openIdx = -1;
  ui.overlayOpen = false;
  ui.sel = null;
  $('#raid-overlay').classList.add('hidden');
  Explore.setPaused(false);
  save();
}

function renderOverlay() {
  const raid = state.raid;
  if (!raid || !ui.overlayOpen) return;
  const tray = curTray();
  const trayEl = $('#raid-tray');
  if (tray === null) {
    trayEl.innerHTML = '<div class="tray-empty">カバンの整理と食事ができる。アイテムをカバンの外へドラッグするとその場に置く。</div>';
  } else if (tray.length === 0) {
    trayEl.innerHTML = '<div class="tray-empty">空っぽだ</div>';
  } else {
    trayEl.innerHTML = tray.map((id, i) => {
      const def = CATALOG[id];
      const selected = ui.sel && ui.sel.kind === 'tray' && ui.sel.idx === i;
      return '<div class="tray-card' + (selected ? ' selected' : '') + '" data-idx="' + i + '">' +
        '<div class="s-rar rar-' + def.rarity + '"></div>' +
        '<div class="s-icon">' + def.icon + '</div><div class="s-name">' + def.name + '</div></div>';
    }).join('');
  }
  movePack('raid');
  renderPack();
}

function useFood(uid) {
  const raid = state.raid;
  const it = state.bag.find(x => x.uid === uid);
  if (!raid || !it) return;
  const def = CATALOG[it.defId];
  if (def.type !== 'food') return;
  const lo = curLoadout();
  raid.hp = Math.min(lo.maxHp, raid.hp + def.food.heal);
  state.bag = state.bag.filter(x => x.uid !== uid);
  ui.sel = null;
  toast(def.icon + ' ' + def.name + 'を食べた (HP+' + def.food.heal + ')');
  save();
  renderRaidHUD();
  renderOverlay();
}

function endDay() {
  state.day++;
  tickMarket(state.market);
  save();
}

// 漁り残した墓標の中身を state.graves に書き戻す(全部回収済みなら消す)
function syncGrave(raid) {
  const g = raid.explore.containers.find(c => c.kind === 'grave');
  if (g && g.items.length > 0) {
    state.graves[raid.mapId] = { x: g.x, y: g.y, items: g.items.slice() };
  } else if (state.graves[raid.mapId] && !g) {
    // 開いて空にした場合は closeOverlay で削除済み。残っていたら回収済みとみなす
    delete state.graves[raid.mapId];
  }
}

function extraction() {
  const raid = state.raid;
  const map = mapById(raid.mapId);
  syncGrave(raid);
  state.stats.extracts++;
  const value = state.bag.reduce((s, it) => s + rubPriceOf(it.defId), 0);
  state.raid = null;
  ui.sel = null;
  ui.overlayOpen = false;
  endDay();
  showResult({
    emoji: '✅', title: '生還!',
    detail: map.name + 'から無事に脱出した。\n\n' +
      '💼 持ち帰った装備・戦利品の総額: 約₽' + fmtN(value) + '\n' +
      '戦利品は「しまう」で倉庫に移してマーケットで売ろう。\n📅 ' + state.day + '日目になった。',
    label: '拠点に戻る',
    cb: () => { showScreen('base'); setTab('sortie'); },
  });
}

function playerDeath() {
  const raid = state.raid;
  const map = mapById(raid.mapId);
  const p = raid.explore.player;
  syncGrave(raid);
  const split = deathSplit(state.bag);
  state.bag = split.kept;
  if (split.lostIds.length > 0) {
    // 既存の墓標(漁り残し)があれば合流させ、死んだ場所に置き直す
    const prev = state.graves[raid.mapId];
    const items = (prev ? prev.items : []).concat(split.lostIds);
    state.graves[raid.mapId] = { x: p.x, y: p.y, items };
  }
  state.stats.deaths++;
  state.raid = null;
  ui.sel = null;
  ui.overlayOpen = false;
  endDay();
  showResult({
    emoji: '☠️', title: '死亡…',
    detail: map.name + 'で倒れてしまった。\n\n' +
      (split.lostIds.length > 0
        ? '🪦 アイテム' + split.lostIds.length + '個をその場に落とした。\n同じマップの同じ場所に「墓標」が残る。回収しに行こう。\n'
        : 'バッグとセーフポーチの中身は無事だった。\n') +
      '💰 所持金は失わない。📅 ' + state.day + '日目になった。',
    label: '拠点に戻る',
    cb: () => { showScreen('base'); setTab('sortie'); },
  });
}

/* ============ バトル ============ */
let battle = null;

function startRaidBattle(enemyIdx, enemyId, isElite, zone) {
  const raid = state.raid;
  const pLoad = computeLoadout(state.bag, raid.blessing);
  raid.blessing = 0;
  const eLoad = makeEnemy(enemyId, zone);
  const sim = simulateBattle(pLoad, eLoad, raid.hp);
  battle = {
    events: sim.events, idx: 0, simTime: 0, speed: 1,
    result: sim.result, pHp: sim.pHp, pLoad, eLoad, isElite, enemyIdx, done: false,
    startHp: Math.min(raid.hp, pLoad.maxHp),
  };
  setupBattleUI(pLoad, eLoad);
  showScreen('battle');
  battle.timer = setInterval(tickBattle, 50);
}

function setupBattleUI(pLoad, eLoad) {
  $('#e-name').textContent = eLoad.icon + ' ' + eLoad.name;
  $('#battle-log').innerHTML = '';
  $('#p-floats').innerHTML = '';
  $('#e-floats').innerHTML = '';
  $('#btn-speed').textContent = '▶️ x1';
  const chips = icons => icons.map(i => '<span class="chip">' + i + '</span>').join('');
  $('#p-items').innerHTML = chips(state.bag.filter(it => CATALOG[it.defId].type !== 'bag').map(it => CATALOG[it.defId].icon));
  $('#e-items').innerHTML = chips(eLoad.icons);
  updateBars({ ph: battle ? battle.startHp : pLoad.maxHp, pa: pLoad.armor, pp: 0, eh: eLoad.maxHp, ea: eLoad.armor, ep: 0 });
  logLine('lg-sys', '⚔️ バトル開始! vs ' + eLoad.icon + ' ' + eLoad.name);
}

function updateBars(s) {
  const pMax = battle.pLoad.maxHp, eMax = battle.eLoad.maxHp;
  const pArmorMax = Math.max(1, battle.pLoad.armor), eArmorMax = Math.max(1, battle.eLoad.armor);
  const clampPct = v => Math.max(0, Math.min(100, v));
  $('#p-hp-fill').style.width = clampPct(s.ph / pMax * 100) + '%';
  $('#p-hp-text').textContent = s.ph + '/' + pMax;
  $('#p-armor-fill').style.width = clampPct(s.pa / pArmorMax * 100) + '%';
  $('#p-armor-text').textContent = '🛡 ' + s.pa;
  $('#e-hp-fill').style.width = clampPct(s.eh / eMax * 100) + '%';
  $('#e-hp-text').textContent = s.eh + '/' + eMax;
  $('#e-armor-fill').style.width = clampPct(s.ea / eArmorMax * 100) + '%';
  $('#e-armor-text').textContent = '🛡 ' + s.ea;
  $('#p-status').textContent = s.pp > 0 ? '☠️ 毒 x' + s.pp : '';
  $('#e-status').textContent = s.ep > 0 ? '☠️ 毒 x' + s.ep : '';
}

function logLine(cls, text) {
  const log = $('#battle-log');
  const d = document.createElement('div');
  d.className = cls;
  d.textContent = text;
  log.prepend(d);
  while (log.children.length > 60) log.removeChild(log.lastChild);
}

function floatDmg(side, text, color) {
  const layer = $(side === 'p' ? '#p-floats' : '#e-floats');
  const d = document.createElement('div');
  d.className = 'float-dmg';
  d.textContent = text;
  d.style.color = color;
  d.style.left = (15 + Math.floor(Math.random() * 50)) + '%';
  d.style.top = (25 + Math.floor(Math.random() * 35)) + '%';
  layer.appendChild(d);
  setTimeout(() => d.remove(), 1000);
  const f = $(side === 'p' ? '#fighter-p' : '#fighter-e');
  f.classList.remove('shake');
  void f.offsetWidth;
  f.classList.add('shake');
}

function applyEvent(ev, animate) {
  const pn = 'あなた', en = battle.eLoad.name;
  const atkName = s => s === 'p' ? pn : en;
  const tgtSide = s => s === 'p' ? 'e' : 'p';
  switch (ev.type) {
    case 'hit': {
      const cls = ev.side === 'p' ? 'lg-p' : 'lg-e';
      let msg = atkName(ev.side) + 'の' + ev.icon + ev.name + '! ' + ev.dmg + 'ダメージ' + (ev.crit ? ' 会心!!' : '');
      if (ev.heal) msg += ' (HP+' + ev.heal + ')';
      if (ev.poisonAdd) msg += ' ☠️毒+' + ev.poisonAdd;
      logLine(cls, msg);
      if (animate) floatDmg(tgtSide(ev.side), (ev.crit ? '💥' : '') + ev.dmg, ev.crit ? '#ffd34d' : '#ff7b8a');
      break;
    }
    case 'poison':
      logLine('lg-poison', atkName(ev.side) + 'は毒で' + ev.dmg + 'ダメージ…');
      if (animate) floatDmg(ev.side, '☠' + ev.dmg, '#b06ee8');
      break;
    case 'regen':
      if (animate) floatDmg(ev.side, '+' + ev.amt, '#5ddb6e');
      break;
    case 'healpot':
      logLine('lg-heal', atkName(ev.side) + 'は🧪回復ポーションでHP+' + ev.amt + '!');
      if (animate) floatDmg(ev.side, '+' + ev.amt, '#5ddb6e');
      break;
    case 'applypoison':
      logLine('lg-poison', atkName(ev.side) + 'に☠️毒' + ev.amt + 'スタック!');
      break;
    case 'fatigue':
      logLine('lg-sys', '⏰ 時間切れが近い!両者に' + ev.dmg + 'ダメージ!');
      break;
  }
  updateBars(ev);
}

function tickBattle() {
  if (!battle || battle.done) return;
  battle.simTime += 0.05 * battle.speed;
  $('#battle-time').textContent = battle.simTime.toFixed(1) + 's';
  while (battle.idx < battle.events.length && battle.events[battle.idx].t <= battle.simTime) {
    applyEvent(battle.events[battle.idx], true);
    battle.idx++;
  }
  if (battle.idx >= battle.events.length) finishBattle();
}

function finishBattle() {
  if (battle.done) return;
  battle.done = true;
  clearInterval(battle.timer);
  setTimeout(onBattleEnd, 700);
}

function onBattleEnd() {
  const raid = state.raid;
  const map = mapById(raid.mapId);
  const result = battle.result;
  const enemyIdx = battle.enemyIdx;
  const enemy = raid.explore.enemies[enemyIdx];
  if (result === 'win') {
    state.stats.kills++;
    raid.hp = Math.max(1, battle.pHp);
    enemy.alive = false;
    // 落とした物資をその場にドロップ
    const drops = battle.isElite
      ? rollLootRare(map, battleDropCount(true))
      : rollLoot(map, battleDropCount(false));
    raid.explore.containers.push({ x: enemy.x, y: enemy.y, kind: 'drop', items: drops });
    toast('🎉 ' + battle.eLoad.icon + ' ' + battle.eLoad.name + 'を倒した!物資を落とした');
  } else if (result === 'draw') {
    raid.hp = 1;
    // お互いに退く:敵はホームに戻り、しばらく襲ってこない
    enemy.x = enemy.hx; enemy.y = enemy.hy; enemy.cool = 8;
    toast('🤝 死闘の末、お互いに退いた…。HPが1しか残っていない');
  } else {
    battle = null;
    playerDeath();
    return;
  }
  battle = null;
  ui.sel = null;
  save();
  enterRaidScreen();
  if (result === 'draw') Explore.calmEnemy(enemyIdx, 8);
}

/* ============ リザルト ============ */
let resultCb = null;
function showResult(opts) {
  $('#result-emoji').textContent = opts.emoji;
  $('#result-title').textContent = opts.title;
  $('#result-detail').textContent = opts.detail;
  $('#btn-result').textContent = opts.label;
  resultCb = opts.cb;
  showScreen('result');
}

/* ============ ドラッグ&ドロップ ============ */
const drag = { active: false, from: null, defId: null, uid: null, rot: 0, trayIdx: -1, pointerId: null };
const ghost = $('#drag-ghost');

function packActive() {
  return (screens.base.classList.contains('active') && ui.tab === 'sortie') ||
         (screens.raid.classList.contains('active') && ui.overlayOpen);
}

function ghostRender() {
  const cs = cellPx();
  const def = CATALOG[drag.defId];
  const cells = rotatedShape(def.shape, drag.rot);
  const maxR = Math.max(...cells.map(c => c[0])) + 1;
  const maxC = Math.max(...cells.map(c => c[1])) + 1;
  ghost.innerHTML = '';
  ghost.style.width = (maxC * cs) + 'px';
  ghost.style.height = (maxR * cs) + 'px';
  for (const [r, c] of cells) {
    const b = document.createElement('div');
    b.className = 'cellblock ' + (def.type === 'bag' ? (def.secure ? 'secureblock' : 'bagblock') : 'rar-' + def.rarity);
    b.style.cssText = 'position:absolute;width:' + cs + 'px;height:' + cs + 'px;left:' + (c * cs) + 'px;top:' + (r * cs) + 'px;border-radius:6px;border:2px solid #00000055;';
    ghost.appendChild(b);
  }
  const ic = document.createElement('div');
  ic.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:' + (cs * 0.72) + 'px;';
  ic.textContent = def.icon;
  ghost.appendChild(ic);
}

function dragTargetCell(x, y) {
  const rect = $('#grid').getBoundingClientRect();
  const cs = cellPx();
  const c = Math.round((x - rect.left - cs / 2) / cs);
  const r = Math.round((y - rect.top - cs / 2) / cs);
  return { r, c };
}

function overGrid(x, y) {
  const rect = $('#grid').getBoundingClientRect();
  return x >= rect.left - 10 && x <= rect.right + 10 && y >= rect.top - 10 && y <= rect.bottom + 10;
}

function clearHighlight() {
  for (const el of document.querySelectorAll('.cell.hl-ok, .cell.hl-ng')) el.classList.remove('hl-ok', 'hl-ng');
}

function updateDrag(x, y) {
  const cs = cellPx();
  ghost.style.left = (x - cs / 2) + 'px';
  ghost.style.top = (y - cs / 2) + 'px';
  clearHighlight();
  if (!overGrid(x, y)) return;
  const { r, c } = dragTargetCell(x, y);
  const ok = canPlace(state.bag, drag.defId, r, c, drag.rot, drag.uid);
  const cells = rotatedShape(CATALOG[drag.defId].shape, drag.rot);
  for (const [dr, dc] of cells) {
    const cell = document.querySelector('.cell[data-r="' + (r + dr) + '"][data-c="' + (c + dc) + '"]');
    if (cell) cell.classList.add(ok ? 'hl-ok' : 'hl-ng');
  }
}

function startDrag(from, opts, x, y, pointerId) {
  drag.active = true;
  drag.from = from;
  drag.pointerId = pointerId;
  if (from === 'grid') {
    drag.uid = opts.uid;
    const it = state.bag.find(i => i.uid === opts.uid);
    drag.defId = it.defId;
    drag.rot = it.rot;
    const el = document.querySelector('.gitem[data-uid="' + opts.uid + '"]');
    if (el) el.classList.add('dragging');
  } else if (from === 'stash') {
    drag.defId = opts.defId;
    drag.rot = 0;
    drag.uid = -1;
  } else { // tray
    const tray = curTray();
    if (!tray) { drag.active = false; return; }
    drag.trayIdx = opts.idx;
    drag.defId = tray[opts.idx];
    drag.rot = 0;
    drag.uid = -1;
  }
  ghost.classList.remove('hidden');
  ghostRender();
  updateDrag(x, y);
}

function endDrag(x, y) {
  if (!drag.active) return;
  drag.active = false;
  ghost.classList.add('hidden');
  clearHighlight();
  for (const el of document.querySelectorAll('.gitem.dragging')) el.classList.remove('dragging');

  const onGrid = overGrid(x, y);
  const { r, c } = dragTargetCell(x, y);
  const placeable = onGrid && canPlace(state.bag, drag.defId, r, c, drag.rot, drag.uid);

  if (placeable) {
    if (drag.from === 'grid') {
      const it = state.bag.find(i => i.uid === drag.uid);
      if (CATALOG[it.defId].type === 'bag' && bagHasContents(state.bag, it) && (it.r !== r || it.c !== c || it.rot !== drag.rot)) {
        toast('⚠️ 中にアイテムが入ったバッグは動かせない');
      } else {
        it.r = r; it.c = c; it.rot = drag.rot;
        ui.sel = { kind: 'grid', uid: it.uid };
      }
    } else if (drag.from === 'stash') {
      if (state.stash[drag.defId] > 0) {
        state.stash[drag.defId]--;
        if (state.stash[drag.defId] <= 0) delete state.stash[drag.defId];
        const it = newItem(drag.defId, r, c, drag.rot);
        state.bag.push(it);
        ui.sel = { kind: 'grid', uid: it.uid };
      }
    } else { // tray
      const tray = curTray();
      if (tray && tray[drag.trayIdx] === drag.defId) {
        tray.splice(drag.trayIdx, 1);
        const it = newItem(drag.defId, r, c, drag.rot);
        state.bag.push(it);
        ui.sel = { kind: 'grid', uid: it.uid };
      }
    }
    save();
  } else if (!onGrid && drag.from === 'grid') {
    // カバンの外へドラッグ → 倉庫(拠点) / トレイ(レイド)へ降ろす
    stowItem(drag.uid, false);
    return; // stowItemが描画する
  }
  renderCurrent();
}

// カバン内のアイテムを倉庫(拠点)/トレイ(レイド)へ移す
function stowItem(uid, quiet) {
  const it = state.bag.find(i => i.uid === uid);
  if (!it) return;
  const def = CATALOG[it.defId];
  if (def.type === 'bag' && bagHasContents(state.bag, it)) {
    toast('⚠️ 中にアイテムが入ったバッグは降ろせない');
    renderCurrent();
    return;
  }
  state.bag = state.bag.filter(i => i.uid !== uid);
  if (inRaid()) {
    const tray = curTray();
    if (tray) {
      tray.push(it.defId);
    } else {
      // カバン整理オーバーレイ中 → プレイヤーの足元に「置いた荷物」を作る
      const ex = state.raid.explore;
      const p = ex.player;
      let dropC = ex.containers.find(c => c.kind === 'drop' && Math.hypot(c.x - p.x, c.y - p.y) < 1.0);
      if (!dropC) {
        dropC = { x: p.x, y: p.y, kind: 'drop', items: [] };
        ex.containers.push(dropC);
      }
      dropC.items.push(it.defId);
    }
    if (!quiet) toast(def.icon + ' ' + def.name + ' をその場に置いた');
  } else {
    state.stash[it.defId] = (state.stash[it.defId] || 0) + 1;
    if (!quiet) toast(def.icon + ' ' + def.name + ' を倉庫にしまった');
  }
  ui.sel = null;
  save();
  renderCurrent();
}

function renderCurrent() {
  if (screens.raid.classList.contains('active')) {
    renderRaidHUD();
    if (ui.overlayOpen) renderOverlay();
  } else if (screens.base.classList.contains('active')) {
    renderBase();
  }
}

/* ---------- ポインター操作(タップ=選択 / ドラッグ=移動) ---------- */
let pressInfo = null;
const DRAG_THRESHOLD = 8;

document.addEventListener('pointerdown', e => {
  // ドラッグ中に2本目の指 → 回転
  if (drag.active && e.pointerId !== drag.pointerId) {
    drag.rot = (drag.rot + 1) % 4;
    ghostRender();
    updateDrag(pressInfo ? pressInfo.lastX : e.clientX, pressInfo ? pressInfo.lastY : e.clientY);
    e.preventDefault();
    return;
  }
  if (!packActive()) return;
  const gitem = e.target.closest('.gitem');
  const stashCard = e.target.closest('.stash-card');
  const trayCard = e.target.closest('.tray-card');
  if (gitem) {
    pressInfo = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, from: 'grid', opts: { uid: +gitem.dataset.uid }, pointerId: e.pointerId, started: false };
  } else if (stashCard && !inRaid()) {
    pressInfo = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, from: 'stash', opts: { defId: stashCard.dataset.defid }, pointerId: e.pointerId, started: false };
  } else if (trayCard && inRaid()) {
    pressInfo = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, from: 'tray', opts: { idx: +trayCard.dataset.idx }, pointerId: e.pointerId, started: false };
  }
});

document.addEventListener('pointermove', e => {
  if (!pressInfo || e.pointerId !== pressInfo.pointerId) return;
  pressInfo.lastX = e.clientX; pressInfo.lastY = e.clientY;
  if (!pressInfo.started) {
    const dx = e.clientX - pressInfo.x, dy = e.clientY - pressInfo.y;
    if (dx * dx + dy * dy > DRAG_THRESHOLD * DRAG_THRESHOLD) {
      pressInfo.started = true;
      startDrag(pressInfo.from, pressInfo.opts, e.clientX, e.clientY, e.pointerId);
    }
  } else if (drag.active) {
    updateDrag(e.clientX, e.clientY);
  }
});

document.addEventListener('pointerup', e => {
  if (!pressInfo || e.pointerId !== pressInfo.pointerId) return;
  const info = pressInfo;
  pressInfo = null;
  if (info.started) {
    endDrag(e.clientX, e.clientY);
    return;
  }
  // タップ → 選択トグル
  if (info.from === 'grid') {
    const cur = ui.sel && ui.sel.kind === 'grid' && ui.sel.uid === info.opts.uid;
    ui.sel = cur ? null : { kind: 'grid', uid: info.opts.uid };
  } else if (info.from === 'stash') {
    const cur = ui.sel && ui.sel.kind === 'stash' && ui.sel.defId === info.opts.defId;
    ui.sel = cur ? null : { kind: 'stash', defId: info.opts.defId };
  } else {
    const cur = ui.sel && ui.sel.kind === 'tray' && ui.sel.idx === info.opts.idx;
    ui.sel = cur ? null : { kind: 'tray', idx: info.opts.idx };
  }
  renderCurrent();
});

document.addEventListener('pointercancel', () => {
  pressInfo = null;
  if (drag.active) {
    drag.active = false;
    ghost.classList.add('hidden');
    clearHighlight();
    renderCurrent();
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'r' || e.key === 'R') {
    if (drag.active) {
      drag.rot = (drag.rot + 1) % 4;
      ghostRender();
      if (pressInfo) updateDrag(pressInfo.lastX, pressInfo.lastY);
    } else {
      rotateSelected();
    }
  }
});

function rotateSelected() {
  if (!ui.sel || ui.sel.kind !== 'grid') return;
  const it = state.bag.find(x => x.uid === ui.sel.uid);
  if (!it) return;
  const newRot = (it.rot + 1) % 4;
  if (CATALOG[it.defId].type === 'bag' && bagHasContents(state.bag, it)) {
    toast('⚠️ 中にアイテムが入ったバッグは回転できない');
    return;
  }
  if (canPlace(state.bag, it.defId, it.r, it.c, newRot, it.uid)) {
    it.rot = newRot;
    save();
    renderCurrent();
  } else {
    toast('⚠️ そこでは回転できない');
  }
}

/* ============ イベント配線 ============ */
$('#btn-rotate').addEventListener('click', rotateSelected);
$('#btn-stow').addEventListener('click', () => {
  if (ui.sel && ui.sel.kind === 'grid') stowItem(ui.sel.uid, false);
});
$('#btn-use').addEventListener('click', () => {
  if (ui.sel && ui.sel.kind === 'grid') useFood(ui.sel.uid);
});

for (const b of document.querySelectorAll('.tab-btn')) {
  b.addEventListener('click', () => setTab(b.dataset.tab));
}

$('#map-cards').addEventListener('click', e => {
  const card = e.target.closest('.map-card');
  if (!card) return;
  ui.selectedMap = card.dataset.mapid;
  renderMaps();
});

$('#btn-sortie').addEventListener('click', () => startRaid(ui.selectedMap));

$('#market-list').addEventListener('click', e => {
  const row = e.target.closest('.m-row');
  if (!row) return;
  const id = row.dataset.defid;
  if (e.target.closest('.m-buy')) buyFromMarket(id);
  else if (e.target.closest('.m-sell')) sellToMarket(id);
  else toast(CATALOG[id].icon + ' ' + CATALOG[id].name + ' — ' + CATALOG[id].desc);
});

$('#ticket-row').addEventListener('click', e => {
  if (e.target.closest('#btn-ticket')) buyTicket();
});

$('#fx-rows').addEventListener('click', e => {
  const btn = e.target.closest('.fx-btn');
  if (!btn || btn.disabled) return;
  exchange(btn.dataset.cur, +btn.dataset.amt, btn.dataset.dir);
});

$('#btn-overlay-close').addEventListener('click', closeOverlay);
$('#btn-bag-toggle').addEventListener('click', () => {
  if (inRaid() && !ui.overlayOpen) openBagOverlay();
});

$('#btn-speed').addEventListener('click', () => {
  if (!battle) return;
  battle.speed = battle.speed === 1 ? 2 : battle.speed === 2 ? 4 : 1;
  $('#btn-speed').textContent = '▶️ x' + battle.speed;
});

$('#btn-skip').addEventListener('click', () => {
  if (!battle || battle.done) return;
  while (battle.idx < battle.events.length) {
    applyEvent(battle.events[battle.idx], false);
    battle.idx++;
  }
  finishBattle();
});

$('#btn-result').addEventListener('click', () => { if (resultCb) resultCb(); });

/* ---------- タイトル ---------- */
function enterGame() {
  ui.sel = null;
  if (state.raid) {
    // レイド途中のセーブから再開
    enterRaidScreen();
  } else {
    showScreen('base');
    setTab('sortie');
  }
}

$('#btn-continue').addEventListener('click', () => {
  const s = loadSave();
  if (!s) return;
  state = s;
  enterGame();
});

$('#btn-new').addEventListener('click', () => {
  if (loadSave() && !ui.newArmed) {
    ui.newArmed = true;
    $('#btn-new').textContent = '⚠️ セーブを消してはじめる';
    return;
  }
  ui.newArmed = false;
  $('#btn-new').textContent = 'はじめから';
  state = newGameState();
  save();
  enterGame();
});

$('#btn-howto').addEventListener('click', () => $('#howto').classList.toggle('hidden'));
$('#btn-howto-close').addEventListener('click', () => $('#howto').classList.add('hidden'));

window.addEventListener('resize', () => {
  if (packActive()) renderGrid();
});

// レイド途中の進行を取りこぼさないように保存
window.addEventListener('beforeunload', () => { if (state) save(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && state) save();
});

/* ---------- 起動 ---------- */
$('#btn-continue').disabled = !loadSave();

// デバッグ/テスト用フック(E2Eテストから状態を覗くために使う)
window.__dbg = {
  get state() { return state; },
  save, renderCurrent,
};

})();
