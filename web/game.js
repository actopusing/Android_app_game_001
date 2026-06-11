/* ============================================================
 * カバンバトル (Backpack Brawl)
 * バックパック・バトル風 オートバトラー
 * ============================================================ */
'use strict';

/* ============ アイテムカタログ ============ */
// shape: [row, col] のリスト(回転0の形)
// rarity: 0=コモン 1=レア 2=エピック 3=レジェンド
const CATALOG = {
  /* --- バッグ --- */
  bag_pouch: { name: 'ポーチ', icon: '👝', type: 'bag', shape: [[0,0],[0,1]], cost: 3, rarity: 0,
    desc: '2マスぶんの収納を追加する。' },
  bag_small: { name: '布の袋', icon: '🎒', type: 'bag', shape: [[0,0],[0,1],[1,0],[1,1]], cost: 5, rarity: 0,
    desc: '4マスぶんの収納を追加する。' },
  bag_big: { name: '革のかばん', icon: '🧳', type: 'bag', shape: [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2]], cost: 8, rarity: 1,
    desc: '6マスぶんの収納を追加する。' },

  /* --- 武器 --- */
  dagger: { name: '短剣', icon: '🔪', type: 'weapon', shape: [[0,0]], cost: 3, rarity: 0,
    stats: { dmg: 4, cd: 1.5, crit: 0.15 },
    desc: '攻撃が速く、クリティカルしやすい。' },
  wood_sword: { name: '木の剣', icon: '🗡️', type: 'weapon', shape: [[0,0],[0,1]], cost: 4, rarity: 0,
    stats: { dmg: 7, cd: 2.0 },
    desc: 'バランスのいい入門用の剣。' },
  iron_sword: { name: '鉄の剣', icon: '⚔️', type: 'weapon', shape: [[0,0],[0,1]], cost: 7, rarity: 1,
    stats: { dmg: 11, cd: 2.0 },
    desc: '頼れる鉄の剣。' },
  greatsword: { name: '大剣', icon: '🔱', type: 'weapon', shape: [[0,0],[0,1],[0,2]], cost: 10, rarity: 2,
    stats: { dmg: 20, cd: 3.0, crit: 0.10 },
    desc: '遅いが一撃が重い。' },
  bow: { name: '弓', icon: '🏹', type: 'weapon', shape: [[0,0],[0,1],[0,2]], cost: 8, rarity: 1,
    stats: { dmg: 8, cd: 1.4 },
    desc: '連射が得意。手数で勝負!' },
  fang: { name: '吸血の牙', icon: '🦇', type: 'weapon', shape: [[0,0]], cost: 8, rarity: 2,
    stats: { dmg: 5, cd: 1.8, lifesteal: 0.6 },
    desc: '与えたダメージの60%ぶんHPを吸収する。' },
  poison_dagger: { name: '毒の短剣', icon: '🐍', type: 'weapon', shape: [[0,0]], cost: 7, rarity: 1,
    stats: { dmg: 3, cd: 1.6, poison: 2 },
    desc: '攻撃のたびに毒を2スタック与える。' },

  /* --- 防具 --- */
  wood_shield: { name: '木の盾', icon: '🛡️', type: 'armor', shape: [[0,0],[1,0]], cost: 4, rarity: 0,
    stats: { armor: 10 },
    desc: 'シールド+10。HPの前にシールドが削られる。' },
  iron_shield: { name: '鉄の盾', icon: '🔰', type: 'armor', shape: [[0,0],[1,0]], cost: 8, rarity: 1,
    stats: { armor: 22 },
    desc: 'シールド+22。固い。' },
  helmet: { name: '兜', icon: '🪖', type: 'armor', shape: [[0,0]], cost: 5, rarity: 0,
    stats: { armor: 8, maxHp: 5 },
    desc: 'シールド+8、最大HP+5。' },
  plate: { name: '鉄の鎧', icon: '🦺', type: 'armor', shape: [[0,0],[0,1],[1,0],[1,1]], cost: 10, rarity: 2,
    stats: { armor: 28, maxHp: 10 },
    desc: 'シールド+28、最大HP+10。重装備!' },

  /* --- アクセサリー --- */
  amulet: { name: '命のお守り', icon: '📿', type: 'accessory', shape: [[0,0]], cost: 5, rarity: 0,
    stats: { maxHp: 18 },
    desc: '最大HP+18。' },
  ring: { name: '再生の指輪', icon: '💍', type: 'accessory', shape: [[0,0]], cost: 6, rarity: 1,
    stats: { regen: 1.5 },
    desc: '毎秒HPを1.5回復する。' },
  whetstone: { name: '砥石', icon: '🪨', type: 'accessory', shape: [[0,0]], cost: 4, rarity: 0,
    syn: { target: 'weapon', dmg: 3 },
    desc: '【シナジー】隣接する武器の攻撃力+3。' },
  glove: { name: '革手袋', icon: '🧤', type: 'accessory', shape: [[0,0]], cost: 5, rarity: 1,
    syn: { target: 'weapon', cdMul: 0.85 },
    desc: '【シナジー】隣接する武器の攻撃間隔-15%。' },
  mushroom: { name: '毒キノコ', icon: '🍄', type: 'accessory', shape: [[0,0]], cost: 5, rarity: 1,
    syn: { target: 'weapon', poison: 1 },
    desc: '【シナジー】隣接する武器に毒+1を付与。' },
  charm: { name: '聖印', icon: '✨', type: 'accessory', shape: [[0,0]], cost: 5, rarity: 1,
    syn: { target: 'armor', armor: 6 },
    desc: '【シナジー】隣接する防具のシールド+6。' },

  /* --- ポーション --- */
  heal_potion: { name: '回復ポーション', icon: '🧪', type: 'potion', shape: [[0,0]], cost: 4, rarity: 0,
    stats: { healOnce: 30 },
    desc: 'HPが50%を切ると一度だけ30回復する。' },
  poison_flask: { name: '毒瓶', icon: '☠️', type: 'potion', shape: [[0,0]], cost: 5, rarity: 1,
    stats: { startPoison: 4 },
    desc: '戦闘開始時、敵に毒を4スタック与える。' },
  str_potion: { name: '力のポーション', icon: '💪', type: 'potion', shape: [[0,0]], cost: 6, rarity: 1,
    stats: { buffDmg: 2 },
    desc: '戦闘中、すべての自分の武器の攻撃力+2。' },
};

/* ============ 敵ビルド(ラウンドごと) ============ */
// items: カタログID、mods: シナジーぶんの補正
const ENEMY_BUILDS = [
  { name: 'スライム', icon: '🟢', hp: 90,  items: ['wood_sword', 'dagger'] },
  { name: 'ゴブリン', icon: '👺', hp: 100, items: ['iron_sword', 'wood_shield', 'heal_potion'] },
  { name: 'コボルト', icon: '🐀', hp: 110, items: ['iron_sword', 'dagger', 'helmet'], mods: { dmgAll: 2 } },
  { name: 'オーク', icon: '👹', hp: 120, items: ['greatsword', 'wood_shield', 'heal_potion'], mods: { hpPlus: 15 } },
  { name: 'ダークエルフ', icon: '🧝', hp: 125, items: ['bow', 'poison_dagger', 'iron_shield'] },
  { name: 'ナイト', icon: '🛡️', hp: 140, items: ['iron_sword', 'iron_sword', 'plate', 'heal_potion'], mods: { dmgAll: 3 } },
  { name: 'バーサーカー', icon: '😡', hp: 150, items: ['greatsword', 'fang', 'iron_shield', 'helmet'], mods: { cdMulAll: 0.85 } },
  { name: 'スナイパー', icon: '🎯', hp: 165, items: ['bow', 'bow', 'plate', 'poison_flask', 'heal_potion'], mods: { dmgAll: 3 } },
  { name: 'ウォーロード', icon: '⚜️', hp: 180, items: ['greatsword', 'iron_sword', 'plate', 'ring'], mods: { dmgAll: 4, cdMulAll: 0.85, regenPlus: 0.5 } },
  { name: 'まおう', icon: '👿', hp: 200, items: ['greatsword', 'fang', 'poison_dagger', 'plate', 'heal_potion', 'heal_potion'], mods: { dmgAll: 3, cdMulAll: 0.9, regenPlus: 1 } },
];

/* ============ 定数 ============ */
const COLS = 8, ROWS = 6;
const BASE_HP = 100;
const MAX_WINS = 10;
const MAX_LOSSES = 3;
const BATTLE_TIME_LIMIT = 40;
const SELL_RATE = 0.75;
const SHOP_SIZE = 6;

/* ============ ユーティリティ ============ */
function randInt(n) { return Math.floor(Math.random() * n); }
function pick(arr) { return arr[randInt(arr.length)]; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function fmt1(n) { return Math.round(n * 10) / 10; }

// 形を90度回転×rot回して正規化
function rotatedShape(shape, rot) {
  let cells = shape.map(([r, c]) => [r, c]);
  for (let i = 0; i < (rot % 4 + 4) % 4; i++) {
    cells = cells.map(([r, c]) => [c, -r]);
    const minR = Math.min(...cells.map(c => c[0]));
    const minC = Math.min(...cells.map(c => c[1]));
    cells = cells.map(([r, c]) => [r - minR, c - minC]);
  }
  return cells;
}

function itemCells(item) {
  return rotatedShape(CATALOG[item.defId].shape, item.rot).map(([r, c]) => [r + item.r, c + item.c]);
}

function cellKey(r, c) { return r + ',' + c; }

/* ============ ゲーム状態 ============ */
let state = null;
let uidCounter = 1;

function newItem(defId, r, c, rot) {
  return { uid: uidCounter++, defId, r: r | 0, c: c | 0, rot: rot | 0 };
}

function newGame() {
  state = {
    round: 1, wins: 0, losses: 0, gold: 12,
    items: [],          // 配置済みアイテム
    shop: [],           // {defId, sold}
    selectedUid: null,
  };
  // 初期装備:革のかばん + 木の剣
  state.items.push(newItem('bag_big', 2, 2, 0));
  state.items.push(newItem('wood_sword', 2, 2, 0));
  rollShop();
}

/* ============ 配置ロジック ============ */
function bagCells() {
  const set = new Set();
  for (const it of state.items) {
    if (CATALOG[it.defId].type !== 'bag') continue;
    for (const [r, c] of itemCells(it)) set.add(cellKey(r, c));
  }
  return set;
}

function occupiedCells(excludeUid, bagsOnly) {
  const set = new Set();
  for (const it of state.items) {
    if (it.uid === excludeUid) continue;
    const isBag = CATALOG[it.defId].type === 'bag';
    if (bagsOnly !== isBag) continue;
    for (const [r, c] of itemCells(it)) set.add(cellKey(r, c));
  }
  return set;
}

// item(defId, rot)を(r,c)に置けるか
function canPlace(defId, r, c, rot, excludeUid) {
  const def = CATALOG[defId];
  const cells = rotatedShape(def.shape, rot).map(([dr, dc]) => [dr + r, dc + c]);
  for (const [cr, cc] of cells) {
    if (cr < 0 || cc < 0 || cr >= ROWS || cc >= COLS) return false;
  }
  if (def.type === 'bag') {
    const bags = occupiedCells(excludeUid, true);
    for (const [cr, cc] of cells) if (bags.has(cellKey(cr, cc))) return false;
  } else {
    const storage = bagCells();
    const items = occupiedCells(excludeUid, false);
    for (const [cr, cc] of cells) {
      const k = cellKey(cr, cc);
      if (!storage.has(k) || items.has(k)) return false;
    }
  }
  return true;
}

// バッグの上に他アイテムが乗っているか(乗っていたら動かせない)
function bagHasContents(bagItem) {
  const cells = new Set(itemCells(bagItem).map(([r, c]) => cellKey(r, c)));
  for (const it of state.items) {
    if (it.uid === bagItem.uid || CATALOG[it.defId].type === 'bag') continue;
    for (const [r, c] of itemCells(it)) {
      if (cells.has(cellKey(r, c))) return true;
    }
  }
  return false;
}

/* ============ シナジー計算 ============ */
// 各アイテムの隣接セット(上下左右)
function adjacencyMap() {
  const cellOwner = new Map(); // key -> [items]
  const nonBags = state.items.filter(it => CATALOG[it.defId].type !== 'bag');
  for (const it of nonBags) {
    for (const [r, c] of itemCells(it)) {
      const k = cellKey(r, c);
      if (!cellOwner.has(k)) cellOwner.set(k, []);
      cellOwner.get(k).push(it);
    }
  }
  const adj = new Map(); // uid -> Set(uid)
  for (const it of nonBags) {
    const s = new Set();
    for (const [r, c] of itemCells(it)) {
      for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
        const owners = cellOwner.get(cellKey(r + dr, c + dc)) || [];
        for (const o of owners) if (o.uid !== it.uid) s.add(o.uid);
      }
    }
    adj.set(it.uid, s);
  }
  return adj;
}

// 配置から「戦闘用ステータス」を計算する
// 戻り値: { maxHp, armor, regen, weapons:[...], healOnce, startPoison, buffs:Map(uid->{dmg,cdMul,poison,armor}) }
function computeLoadout() {
  const adj = adjacencyMap();
  const byUid = new Map(state.items.map(it => [it.uid, it]));
  const buffs = new Map(); // uid -> {dmg, cdMul, poison, armor}
  const getBuff = uid => {
    if (!buffs.has(uid)) buffs.set(uid, { dmg: 0, cdMul: 1, poison: 0, armor: 0 });
    return buffs.get(uid);
  };

  let buffAllDmg = 0;
  // ポーションの全体バフ
  for (const it of state.items) {
    const st = CATALOG[it.defId].stats;
    if (st && st.buffDmg) buffAllDmg += st.buffDmg;
  }
  // 隣接シナジー
  for (const it of state.items) {
    const def = CATALOG[it.defId];
    if (!def.syn) continue;
    for (const nUid of (adj.get(it.uid) || [])) {
      const nDef = CATALOG[byUid.get(nUid).defId];
      if (nDef.type !== def.syn.target) continue;
      const b = getBuff(nUid);
      if (def.syn.dmg) b.dmg += def.syn.dmg;
      if (def.syn.cdMul) b.cdMul *= def.syn.cdMul;
      if (def.syn.poison) b.poison += def.syn.poison;
      if (def.syn.armor) b.armor += def.syn.armor;
    }
  }

  const out = { maxHp: BASE_HP, armor: 0, regen: 0, weapons: [], healOnce: 0, startPoison: 0, buffs };
  for (const it of state.items) {
    const def = CATALOG[it.defId];
    const st = def.stats || {};
    const b = buffs.get(it.uid) || { dmg: 0, cdMul: 1, poison: 0, armor: 0 };
    if (def.type === 'weapon') {
      out.weapons.push({
        name: def.name, icon: def.icon,
        dmg: st.dmg + b.dmg + buffAllDmg,
        cd: Math.max(0.5, st.cd * b.cdMul),
        crit: st.crit || 0,
        lifesteal: st.lifesteal || 0,
        poison: (st.poison || 0) + b.poison,
      });
    }
    if (st.armor) out.armor += st.armor;
    if (b.armor && def.type === 'armor') out.armor += b.armor;
    if (st.maxHp) out.maxHp += st.maxHp;
    if (st.regen) out.regen += st.regen;
    if (st.healOnce) out.healOnce += st.healOnce;
    if (st.startPoison) out.startPoison += st.startPoison;
  }
  return out;
}

/* ============ 敵生成 ============ */
function enemyLoadout(round) {
  const idx = Math.min(round, ENEMY_BUILDS.length) - 1;
  const build = ENEMY_BUILDS[idx];
  const over = Math.max(0, round - ENEMY_BUILDS.length); // 10R以降は強化
  const mods = build.mods || {};
  const out = {
    name: build.name, icon: build.icon,
    maxHp: build.hp + (mods.hpPlus || 0) + over * 25,
    armor: 0, regen: (mods.regenPlus || 0), weapons: [], healOnce: 0, startPoison: 0,
    icons: [],
  };
  for (const id of build.items) {
    const def = CATALOG[id];
    const st = def.stats || {};
    out.icons.push(def.icon);
    if (def.type === 'weapon') {
      out.weapons.push({
        name: def.name, icon: def.icon,
        dmg: (st.dmg + (mods.dmgAll || 0)) * (1 + over * 0.15),
        cd: Math.max(0.5, st.cd * (mods.cdMulAll || 1)),
        crit: st.crit || 0,
        lifesteal: st.lifesteal || 0,
        poison: (st.poison || 0) + (mods.poisonAll || 0),
      });
    }
    if (st.armor) out.armor += st.armor;
    if (st.maxHp) out.maxHp += st.maxHp;
    if (st.regen) out.regen += st.regen;
    if (st.healOnce) out.healOnce += st.healOnce;
    if (st.startPoison) out.startPoison += st.startPoison;
  }
  out.armor += over * 10;
  return out;
}

/* ============ バトルシミュレーション ============ */
// 結果: { result: 'win'|'lose'|'draw', events: [...] }
function simulateBattle(pLoad, eLoad) {
  const mkFighter = (load) => ({
    hp: load.maxHp, maxHp: load.maxHp, armor: load.armor, regen: load.regen,
    poison: 0, healOnce: load.healOnce, healUsed: false,
    weapons: load.weapons.map(w => ({ ...w, t: w.cd })),
  });
  const P = mkFighter(pLoad), E = mkFighter(eLoad);
  P.poison = eLoad.startPoison;
  E.poison = pLoad.startPoison;

  const events = [];
  const snap = () => ({
    ph: Math.max(0, Math.ceil(P.hp)), pa: Math.max(0, Math.ceil(P.armor)), pp: P.poison,
    eh: Math.max(0, Math.ceil(E.hp)), ea: Math.max(0, Math.ceil(E.armor)), ep: E.poison,
  });
  const push = (t, ev) => events.push(Object.assign(ev, { t }, snap()));

  if (pLoad.startPoison > 0) push(0, { type: 'applypoison', side: 'e', amt: pLoad.startPoison });
  if (eLoad.startPoison > 0) push(0, { type: 'applypoison', side: 'p', amt: eLoad.startPoison });

  const dealDamage = (tgt, raw) => {
    let dmg = raw;
    let toArmor = 0;
    if (tgt.armor > 0) {
      toArmor = Math.min(tgt.armor, dmg);
      tgt.armor -= toArmor;
      dmg -= toArmor;
    }
    tgt.hp -= dmg;
    return { toArmor, toHp: dmg };
  };

  const checkHealPot = (F, side, t) => {
    if (!F.healUsed && F.healOnce > 0 && F.hp > 0 && F.hp < F.maxHp * 0.5) {
      F.healUsed = true;
      const amt = Math.min(F.healOnce, F.maxHp - F.hp);
      F.hp += amt;
      push(t, { type: 'healpot', side, amt: Math.round(amt) });
    }
  };

  const dt = 0.05;
  let fatigue = 0;
  let nextSec = 1;
  for (let t = dt; t <= 120; t += dt) {
    const tt = Math.round(t * 100) / 100;
    // 武器攻撃
    for (const [F, T, side] of [[P, E, 'p'], [E, P, 'e']]) {
      for (const w of F.weapons) {
        w.t -= dt;
        if (w.t <= 1e-9) {
          w.t += w.cd;
          const isCrit = Math.random() < w.crit;
          const raw = Math.round(w.dmg * (isCrit ? 2 : 1));
          dealDamage(T, raw);
          let heal = 0;
          if (w.lifesteal > 0) {
            heal = Math.round(raw * w.lifesteal * 10) / 10;
            F.hp = Math.min(F.maxHp, F.hp + heal);
          }
          if (w.poison > 0) T.poison += w.poison;
          push(tt, { type: 'hit', side, icon: w.icon, name: w.name, dmg: raw, crit: isCrit, heal, poisonAdd: w.poison || 0 });
        }
      }
    }
    // 毎秒処理:毒・リジェネ・疲労
    if (tt >= nextSec) {
      for (const [F, side] of [[P, 'p'], [E, 'e']]) {
        if (F.poison > 0 && F.hp > 0) {
          F.hp -= F.poison; // 毒はシールド無視
          push(tt, { type: 'poison', side, dmg: F.poison });
          if (nextSec % 2 === 0) F.poison = Math.max(0, F.poison - 1);
        }
        if (F.regen > 0 && F.hp > 0 && F.hp < F.maxHp) {
          F.hp = Math.min(F.maxHp, F.hp + F.regen);
          push(tt, { type: 'regen', side, amt: fmt1(F.regen) });
        }
      }
      if (nextSec > BATTLE_TIME_LIMIT) {
        fatigue += 3;
        P.hp -= fatigue; E.hp -= fatigue;
        push(tt, { type: 'fatigue', dmg: fatigue });
      }
      nextSec++;
    }
    checkHealPot(P, 'p', tt);
    checkHealPot(E, 'e', tt);

    if (P.hp <= 0 || E.hp <= 0) {
      const result = (P.hp <= 0 && E.hp <= 0) ? 'draw' : (E.hp <= 0 ? 'win' : 'lose');
      push(tt, { type: 'end', result });
      return { result, events };
    }
  }
  push(120, { type: 'end', result: 'draw' });
  return { result: 'draw', events };
}

/* ============ ショップ ============ */
function shopPool(round) {
  const pool = [];
  for (const [id, def] of Object.entries(CATALOG)) {
    // 高レアは序盤に出にくい
    let w = [6, 4, 2, 1][def.rarity] || 1;
    if (def.rarity >= 2 && round < 3) w = 0;
    if (def.rarity >= 1 && round < 2) w = Math.min(w, 1);
    if (def.type === 'bag') w = Math.max(2, w - Math.floor(round / 3)); // バッグは終盤少なめ
    for (let i = 0; i < w; i++) pool.push(id);
  }
  return pool;
}

function rollShop() {
  const pool = shopPool(state.round);
  state.shop = [];
  for (let i = 0; i < SHOP_SIZE; i++) {
    state.shop.push({ defId: pick(pool), sold: false });
  }
}

function sellPrice(defId) {
  return Math.max(1, Math.floor(CATALOG[defId].cost * SELL_RATE));
}

function incomeForRound(round) {
  return 8 + Math.min(round, 8);
}

/* ============ ここからUI ============ */
if (typeof window !== 'undefined') {

const $ = sel => document.querySelector(sel);
const screens = { title: $('#screen-title'), prep: $('#screen-prep'), battle: $('#screen-battle'), result: $('#screen-result') };

function showScreen(name) {
  for (const s of Object.values(screens)) s.classList.remove('active');
  screens[name].classList.add('active');
}

function cellPx() {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cell'));
}

/* ---------- 準備フェーズ描画 ---------- */
function renderTopbar() {
  $('#ui-round').textContent = 'ラウンド ' + state.round;
  $('#ui-lives').textContent = '❤️ ' + (MAX_LOSSES - state.losses);
  $('#ui-wins').textContent = '🏆 ' + state.wins + '/' + MAX_WINS;
  $('#ui-gold').textContent = '💰 ' + state.gold;
}

function renderGrid() {
  const grid = $('#grid');
  const cs = cellPx();
  grid.style.width = (COLS * cs + 6) + 'px';
  grid.style.height = (ROWS * cs + 6) + 'px';
  grid.innerHTML = '';
  const storage = bagCells();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const d = document.createElement('div');
      d.className = 'cell' + (storage.has(cellKey(r, c)) ? ' storage' : '');
      d.style.left = (c * cs + 3) + 'px';
      d.style.top = (r * cs + 3) + 'px';
      d.dataset.r = r; d.dataset.c = c;
      grid.appendChild(d);
    }
  }
  for (const it of state.items) grid.appendChild(makeItemEl(it, cs));
}

function makeItemEl(it, cs) {
  const def = CATALOG[it.defId];
  const cells = rotatedShape(def.shape, it.rot);
  const maxR = Math.max(...cells.map(c => c[0])) + 1;
  const maxC = Math.max(...cells.map(c => c[1])) + 1;
  const el = document.createElement('div');
  el.className = 'gitem' + (def.type === 'bag' ? ' bag' : '') + (state.selectedUid === it.uid ? ' selected' : '');
  el.style.left = (it.c * cs + 3) + 'px';
  el.style.top = (it.r * cs + 3) + 'px';
  el.style.width = (maxC * cs) + 'px';
  el.style.height = (maxR * cs) + 'px';
  el.dataset.uid = it.uid;
  for (const [r, c] of cells) {
    const b = document.createElement('div');
    b.className = 'cellblock ' + (def.type === 'bag' ? 'bagblock' : 'rar-' + def.rarity);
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

function renderShop() {
  const wrap = $('#shop-items');
  wrap.innerHTML = '';
  state.shop.forEach((slot, i) => {
    const def = CATALOG[slot.defId];
    const card = document.createElement('div');
    card.className = 'shop-card' + (slot.sold ? ' sold' : '') + (!slot.sold && def.cost > state.gold ? ' cant' : '');
    card.dataset.idx = i;
    card.innerHTML =
      '<div class="s-rar rar-' + def.rarity + '"></div>' +
      '<div class="s-icon">' + def.icon + '</div>' +
      '<div class="s-name">' + def.name + '</div>' +
      '<div class="s-cost">💰' + def.cost + '</div>';
    wrap.appendChild(card);
  });
  $('#btn-reroll').disabled = state.gold < 1;
}

function renderSummary() {
  const lo = computeLoadout();
  const dps = lo.weapons.reduce((s, w) => s + w.dmg * (1 + w.crit) / w.cd, 0);
  const parts = [
    '❤️HP ' + lo.maxHp,
    '🛡️シールド ' + lo.armor,
    '⚔️推定DPS ' + fmt1(dps),
  ];
  if (lo.regen) parts.push('💚再生 ' + fmt1(lo.regen) + '/秒');
  if (lo.healOnce) parts.push('🧪回復 ' + lo.healOnce);
  if (lo.startPoison) parts.push('☠️開幕毒 ' + lo.startPoison);
  $('#summary-bar').innerHTML = parts.map(p => '<span>' + p + '</span>').join('');
}

function describeItem(it) {
  const def = CATALOG[it.defId];
  const lo = computeLoadout();
  let html = '<b>' + def.icon + ' ' + def.name + '</b> … ' + def.desc;
  if (def.type === 'weapon') {
    const b = lo.buffs.get(it.uid);
    const st = def.stats;
    const dmg = st.dmg + (b ? b.dmg : 0);
    const cd = Math.max(0.5, st.cd * (b ? b.cdMul : 1));
    const poison = (st.poison || 0) + (b ? b.poison : 0);
    html += '<br>攻撃 <b>' + dmg + '</b> / 間隔 <b>' + fmt1(cd) + '秒</b>';
    if (st.crit) html += ' / 会心 ' + Math.round(st.crit * 100) + '%';
    if (poison) html += ' / 毒 ' + poison;
    if (b && (b.dmg || b.cdMul !== 1 || b.poison)) html += ' <span class="syn">(シナジー適用中!)</span>';
  }
  if (def.type === 'armor') {
    const b = lo.buffs.get(it.uid);
    const armor = (def.stats.armor || 0) + (b ? b.armor : 0);
    html += '<br>シールド <b>' + armor + '</b>';
    if (b && b.armor) html += ' <span class="syn">(シナジー適用中!)</span>';
  }
  html += '<br>売値: 💰' + sellPrice(it.defId);
  return html;
}

function renderInfo() {
  const it = state.items.find(x => x.uid === state.selectedUid);
  if (!it) {
    $('#info-text').innerHTML = 'アイテムをタップすると詳細を表示。ドラッグで移動、ショップへドラッグで売却。';
    $('#info-actions').classList.add('hidden');
    return;
  }
  $('#info-text').innerHTML = describeItem(it);
  $('#info-actions').classList.remove('hidden');
  const isBag = CATALOG[it.defId].type === 'bag';
  $('#btn-sell').disabled = isBag && bagHasContents(it);
}

function renderPrep() {
  renderTopbar();
  renderGrid();
  renderShop();
  renderSummary();
  renderInfo();
}

/* ---------- ドラッグ&ドロップ ---------- */
const drag = { active: false, from: null, defId: null, uid: null, rot: 0, shopIdx: -1, pointerId: null };
const ghost = $('#drag-ghost');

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
    b.className = 'cellblock ' + (def.type === 'bag' ? 'bagblock' : 'rar-' + def.rarity);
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
  // ゴーストの左上セル基準
  const c = Math.round((x - rect.left - cs / 2) / cs);
  const r = Math.round((y - rect.top - cs / 2) / cs);
  return { r, c };
}

function clearHighlight() {
  for (const el of document.querySelectorAll('.cell.hl-ok, .cell.hl-ng')) el.classList.remove('hl-ok', 'hl-ng');
  $('#shop').classList.remove('sell-hover');
}

function updateDrag(x, y) {
  const cs = cellPx();
  ghost.style.left = (x - cs / 2) + 'px';
  ghost.style.top = (y - cs / 2) + 'px';
  clearHighlight();
  // 売却ゾーン判定(配置済みアイテムのみ)
  if (drag.from === 'grid') {
    const sr = $('#shop').getBoundingClientRect();
    if (x >= sr.left && x <= sr.right && y >= sr.top && y <= sr.bottom) {
      $('#shop').classList.add('sell-hover');
      return;
    }
  }
  const { r, c } = dragTargetCell(x, y);
  const ok = canPlace(drag.defId, r, c, drag.rot, drag.uid);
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
  if (from === 'shop') {
    drag.shopIdx = opts.idx;
    drag.defId = state.shop[opts.idx].defId;
    drag.rot = 0;
    drag.uid = -1;
  } else {
    drag.uid = opts.uid;
    const it = state.items.find(i => i.uid === opts.uid);
    drag.defId = it.defId;
    drag.rot = it.rot;
    const el = document.querySelector('.gitem[data-uid="' + opts.uid + '"]');
    if (el) el.classList.add('dragging');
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

  // 売却判定
  if (drag.from === 'grid') {
    const sr = $('#shop').getBoundingClientRect();
    if (x >= sr.left && x <= sr.right && y >= sr.top && y <= sr.bottom) {
      const it = state.items.find(i => i.uid === drag.uid);
      if (it) {
        const isBag = CATALOG[it.defId].type === 'bag';
        if (isBag && bagHasContents(it)) {
          flashInfo('⚠️ 中にアイテムが入ったバッグは売れません');
        } else {
          state.gold += sellPrice(it.defId);
          state.items = state.items.filter(i => i.uid !== drag.uid);
          state.selectedUid = null;
        }
      }
      renderPrep();
      return;
    }
  }

  const { r, c } = dragTargetCell(x, y);
  if (canPlace(drag.defId, r, c, drag.rot, drag.uid)) {
    if (drag.from === 'shop') {
      const def = CATALOG[drag.defId];
      if (state.gold >= def.cost) {
        state.gold -= def.cost;
        state.shop[drag.shopIdx].sold = true;
        const it = newItem(drag.defId, r, c, drag.rot);
        state.items.push(it);
        state.selectedUid = it.uid;
      } else {
        flashInfo('⚠️ ゴールドが足りません');
      }
    } else {
      const it = state.items.find(i => i.uid === drag.uid);
      // バッグ移動は中身が乗っていない場合のみ
      if (CATALOG[it.defId].type === 'bag' && bagHasContents(it) && (it.r !== r || it.c !== c || it.rot !== drag.rot)) {
        flashInfo('⚠️ 中にアイテムが入ったバッグは動かせません');
      } else {
        it.r = r; it.c = c; it.rot = drag.rot;
        state.selectedUid = it.uid;
      }
    }
  }
  renderPrep();
}

let infoFlashTimer = null;
function flashInfo(msg) {
  $('#info-text').innerHTML = '<b>' + msg + '</b>';
  $('#info-actions').classList.add('hidden');
  clearTimeout(infoFlashTimer);
  infoFlashTimer = setTimeout(renderInfo, 1800);
}

// ポインター操作:タップ(選択) と ドラッグ(移動) を距離で判別
let pressInfo = null; // {x, y, from, opts, pointerId, started}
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
  if (!screens.prep.classList.contains('active')) return;
  const gitem = e.target.closest('.gitem');
  const card = e.target.closest('.shop-card');
  if (gitem) {
    pressInfo = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, from: 'grid', opts: { uid: +gitem.dataset.uid }, pointerId: e.pointerId, started: false };
  } else if (card && !card.classList.contains('sold')) {
    pressInfo = { x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, from: 'shop', opts: { idx: +card.dataset.idx }, pointerId: e.pointerId, started: false };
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
  } else {
    // タップ → 選択 or ショップ情報
    if (info.from === 'grid') {
      state.selectedUid = (state.selectedUid === info.opts.uid) ? null : info.opts.uid;
      renderGrid();
      renderInfo();
    } else {
      const slot = state.shop[info.opts.idx];
      const def = CATALOG[slot.defId];
      $('#info-text').innerHTML = '<b>' + def.icon + ' ' + def.name + '</b>(💰' + def.cost + ')… ' + def.desc + '<br>カバンへドラッグして購入!';
      $('#info-actions').classList.add('hidden');
    }
  }
});

document.addEventListener('pointercancel', () => {
  pressInfo = null;
  if (drag.active) {
    drag.active = false;
    ghost.classList.add('hidden');
    clearHighlight();
    renderPrep();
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
  const it = state.items.find(x => x.uid === state.selectedUid);
  if (!it) return;
  const newRot = (it.rot + 1) % 4;
  if (CATALOG[it.defId].type === 'bag' && bagHasContents(it)) {
    flashInfo('⚠️ 中にアイテムが入ったバッグは回転できません');
    return;
  }
  if (canPlace(it.defId, it.r, it.c, newRot, it.uid)) {
    it.rot = newRot;
    renderPrep();
  } else {
    flashInfo('⚠️ そこでは回転できません');
  }
}

$('#btn-rotate').addEventListener('click', rotateSelected);
$('#btn-sell').addEventListener('click', () => {
  const it = state.items.find(x => x.uid === state.selectedUid);
  if (!it) return;
  if (CATALOG[it.defId].type === 'bag' && bagHasContents(it)) return;
  state.gold += sellPrice(it.defId);
  state.items = state.items.filter(i => i.uid !== it.uid);
  state.selectedUid = null;
  renderPrep();
});

$('#btn-reroll').addEventListener('click', () => {
  if (state.gold < 1) return;
  state.gold -= 1;
  rollShop();
  renderTopbar();
  renderShop();
});

/* ---------- バトル再生 ---------- */
let battle = null; // {events, idx, simTime, speed, timer, result, pLoad, eLoad}

$('#btn-fight').addEventListener('click', () => {
  const pLoad = computeLoadout();
  if (pLoad.weapons.length === 0) {
    flashInfo('⚠️ 武器がないと戦えません!ショップで武器を買おう');
    return;
  }
  state.selectedUid = null;
  const eLoad = enemyLoadout(state.round);
  const sim = simulateBattle(pLoad, eLoad);
  battle = { events: sim.events, idx: 0, simTime: 0, speed: 1, result: sim.result, pLoad, eLoad, done: false };
  setupBattleUI(pLoad, eLoad);
  showScreen('battle');
  battle.timer = setInterval(tickBattle, 50);
});

function setupBattleUI(pLoad, eLoad) {
  $('#e-name').textContent = eLoad.icon + ' ' + eLoad.name;
  $('#battle-log').innerHTML = '';
  $('#p-floats').innerHTML = '';
  $('#e-floats').innerHTML = '';
  $('#btn-speed').textContent = '▶️ x1';
  const chips = (icons) => icons.map(i => '<span class="chip">' + i + '</span>').join('');
  $('#p-items').innerHTML = chips(state.items.filter(it => CATALOG[it.defId].type !== 'bag').map(it => CATALOG[it.defId].icon));
  $('#e-items').innerHTML = chips(eLoad.icons);
  updateBars({ ph: pLoad.maxHp, pa: pLoad.armor, pp: 0, eh: eLoad.maxHp, ea: eLoad.armor, ep: 0 });
  logLine('lg-sys', '⚔️ バトル開始! vs ' + eLoad.icon + ' ' + eLoad.name);
}

function updateBars(s) {
  const pMax = battle.pLoad.maxHp, eMax = battle.eLoad.maxHp;
  const pArmorMax = Math.max(1, battle.pLoad.armor), eArmorMax = Math.max(1, battle.eLoad.armor);
  $('#p-hp-fill').style.width = clamp(s.ph / pMax * 100, 0, 100) + '%';
  $('#p-hp-text').textContent = s.ph + '/' + pMax;
  $('#p-armor-fill').style.width = clamp(s.pa / pArmorMax * 100, 0, 100) + '%';
  $('#p-armor-text').textContent = '🛡 ' + s.pa;
  $('#e-hp-fill').style.width = clamp(s.eh / eMax * 100, 0, 100) + '%';
  $('#e-hp-text').textContent = s.eh + '/' + eMax;
  $('#e-armor-fill').style.width = clamp(s.ea / eArmorMax * 100, 0, 100) + '%';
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
  d.style.left = (15 + randInt(50)) + '%';
  d.style.top = (25 + randInt(35)) + '%';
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
    case 'end':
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
  setTimeout(() => showResult(battle.result), 700);
}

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

/* ---------- リザルト ---------- */
function showResult(result) {
  const income = incomeForRound(state.round);
  let title, emoji, detail;
  if (result === 'win') {
    state.wins++;
    state.gold += income + 2;
    title = '勝利!'; emoji = '🎉';
    detail = '🏆 ' + state.wins + '勝目!\n💰 報酬 ' + (income + 2) + 'G を手に入れた';
  } else if (result === 'lose') {
    state.losses++;
    state.gold += income;
    title = '敗北…'; emoji = '💀';
    detail = '❤️ 残りライフ ' + (MAX_LOSSES - state.losses) + '\n💰 それでも ' + income + 'G を手に入れた';
  } else {
    state.gold += income;
    title = '引き分け'; emoji = '🤝';
    detail = 'ライフは減らない。\n💰 ' + income + 'G を手に入れた';
  }

  const gameWon = state.wins >= MAX_WINS;
  const gameOver = state.losses >= MAX_LOSSES;
  if (gameWon) {
    emoji = '👑'; title = '優勝!!';
    detail = MAX_WINS + '勝達成!あなたこそカバンバトルの王者だ!\n(ラウンド' + state.round + 'まで戦った)';
  } else if (gameOver) {
    emoji = '☠️'; title = 'ゲームオーバー';
    detail = '3敗してしまった…\n戦績: ' + state.wins + '勝 ' + state.losses + '敗(ラウンド' + state.round + ')';
  }

  $('#result-emoji').textContent = emoji;
  $('#result-title').textContent = title;
  $('#result-detail').textContent = detail;
  $('#btn-next').classList.toggle('hidden', gameWon || gameOver);
  $('#btn-restart').classList.toggle('hidden', !(gameWon || gameOver));
  showScreen('result');
}

$('#btn-next').addEventListener('click', () => {
  state.round++;
  rollShop();
  renderPrep();
  showScreen('prep');
});

$('#btn-restart').addEventListener('click', () => {
  newGame();
  renderPrep();
  showScreen('prep');
});

/* ---------- タイトル ---------- */
$('#btn-start').addEventListener('click', () => {
  newGame();
  renderPrep();
  showScreen('prep');
});
$('#btn-howto').addEventListener('click', () => $('#howto').classList.toggle('hidden'));
$('#btn-howto-close').addEventListener('click', () => $('#howto').classList.add('hidden'));

window.addEventListener('resize', () => {
  if (screens.prep.classList.contains('active')) renderGrid();
});

} /* end if window */

/* ============ Node.js テスト用エクスポート ============ */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CATALOG, ENEMY_BUILDS, rotatedShape, simulateBattle, enemyLoadout,
    COLS, ROWS, BASE_HP,
    _test: {
      newGame: () => { newGame(); return state; },
      getState: () => state,
      newItem, canPlace, bagHasContents, computeLoadout, itemCells,
    },
  };
}
