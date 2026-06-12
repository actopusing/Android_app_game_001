/* ============================================================
 * カバンバトル:ダッコフからの脱出 — ゲームエンジン
 * データ定義と純粋ロジック(UI非依存。Nodeからrequireしてテスト可能)
 * ============================================================ */
'use strict';

/* ============ 定数 ============ */
const COLS = 8, ROWS = 6;
const BASE_HP = 100;
const BATTLE_TIME_LIMIT = 40;
const MAX_POISON = 12;        // 毒スタックの上限
const SELL_FEE = 0.10;        // 市場売却の手数料
const FX_FEE = 0.02;          // 両替の手数料
const PRICE_HIST_LEN = 14;    // 価格履歴の保持日数
const ESCAPE_COST = { rub: 100000, usd: 1000, eur: 1000 };

const CUR = {
  rub: { sym: '₽', name: 'ルーブル' },
  usd: { sym: '$', name: 'ドル' },
  eur: { sym: '€', name: 'ユーロ' },
};
const FX_BASE = { usd: 90, eur: 100 }; // 1ドル/ユーロあたりのルーブル基準レート

/* ============ アイテムカタログ ============ */
// shape: [row, col] のリスト(回転0の形)
// rarity: 0=コモン 1=レア 2=エピック 3=レジェンド
// cur/base: 市場での取引通貨と基準価格(実価格は需給で変動)
const CATALOG = {
  /* --- バッグ --- */
  bag_pouch: { name: 'ポーチ', icon: '👝', type: 'bag', shape: [[0,0],[0,1]], rarity: 0, cur: 'rub', base: 1200,
    desc: '2マスぶんの収納を追加する。' },
  bag_small: { name: '布の袋', icon: '🎒', type: 'bag', shape: [[0,0],[0,1],[1,0],[1,1]], rarity: 0, cur: 'rub', base: 2600,
    desc: '4マスぶんの収納を追加する。' },
  bag_big: { name: '革のかばん', icon: '🧳', type: 'bag', shape: [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2]], rarity: 1, cur: 'rub', base: 5400,
    desc: '6マスぶんの収納を追加する。' },
  bag_military: { name: 'ミリタリーバッグ', icon: '🛄', type: 'bag', shape: [[0,0],[0,1],[0,2],[0,3],[1,0],[1,1],[1,2],[1,3]], rarity: 2, cur: 'rub', base: 12000,
    desc: '8マスぶんの収納を追加する。遠征の必需品。' },
  safe_pouch: { name: 'セーフポーチ', icon: '👛', type: 'bag', secure: true, shape: [[0,0],[0,1]], rarity: 3, cur: 'eur', base: 120,
    desc: '【特殊】この上に置いたアイテムは、死んでも失われない。' },

  /* --- 武器 --- */
  dagger: { name: '短剣', icon: '🔪', type: 'weapon', shape: [[0,0]], rarity: 0, cur: 'rub', base: 1400,
    stats: { dmg: 4, cd: 1.5, crit: 0.15 },
    desc: '攻撃が速く、クリティカルしやすい。' },
  wood_sword: { name: '木の剣', icon: '🗡️', type: 'weapon', shape: [[0,0],[0,1]], rarity: 0, cur: 'rub', base: 1100,
    stats: { dmg: 7, cd: 2.0 },
    desc: 'バランスのいい入門用の剣。' },
  iron_sword: { name: '鉄の剣', icon: '⚔️', type: 'weapon', shape: [[0,0],[0,1]], rarity: 1, cur: 'rub', base: 4200,
    stats: { dmg: 11, cd: 2.0 },
    desc: '頼れる鉄の剣。' },
  greatsword: { name: '大剣', icon: '🔱', type: 'weapon', shape: [[0,0],[0,1],[0,2]], rarity: 2, cur: 'rub', base: 8500,
    stats: { dmg: 20, cd: 3.0, crit: 0.10 },
    desc: '遅いが一撃が重い。' },
  bow: { name: '弓', icon: '🏹', type: 'weapon', shape: [[0,0],[0,1],[0,2]], rarity: 1, cur: 'rub', base: 5200,
    stats: { dmg: 8, cd: 1.4 },
    desc: '連射が得意。手数で勝負!' },
  fang: { name: '吸血の牙', icon: '🦇', type: 'weapon', shape: [[0,0]], rarity: 2, cur: 'rub', base: 9800,
    stats: { dmg: 5, cd: 1.8, lifesteal: 0.6 },
    desc: '与えたダメージの60%ぶんHPを吸収する。' },
  poison_dagger: { name: '毒の短剣', icon: '🐍', type: 'weapon', shape: [[0,0]], rarity: 1, cur: 'rub', base: 6200,
    stats: { dmg: 3, cd: 1.6, poison: 2 },
    desc: '攻撃のたびに毒を2スタック与える。' },
  pistol: { name: 'マカロフ拳銃', icon: '🔫', type: 'weapon', shape: [[0,0]], rarity: 1, cur: 'rub', base: 3600,
    stats: { dmg: 6, cd: 1.1 },
    desc: '小さくて速い。最初の相棒。' },
  smg: { name: 'サブマシンガン', icon: '🌀', type: 'weapon', shape: [[0,0],[0,1]], rarity: 2, cur: 'usd', base: 60,
    stats: { dmg: 4, cd: 0.6 },
    desc: '弾をばらまく。シナジーで化ける。' },
  shotgun: { name: 'ショットガン', icon: '💥', type: 'weapon', shape: [[0,0],[0,1]], rarity: 2, cur: 'rub', base: 8800,
    stats: { dmg: 26, cd: 3.0, crit: 0.15 },
    desc: '至近距離の一撃が重い。' },
  ak: { name: 'AK-47', icon: '🔥', type: 'weapon', shape: [[0,0],[0,1],[0,2]], rarity: 2, cur: 'usd', base: 180,
    stats: { dmg: 15, cd: 1.5 },
    desc: '信頼の自動小銃。ドル建てで取引される。' },
  sniper: { name: 'スナイパーライフル', icon: '☄️', type: 'weapon', shape: [[0,0],[0,1],[0,2],[0,3]], rarity: 3, cur: 'usd', base: 420,
    stats: { dmg: 44, cd: 4.4, crit: 0.30 },
    desc: '一発必中。クリティカルが刺さる。' },

  /* --- 防具 --- */
  wood_shield: { name: '木の盾', icon: '🛡️', type: 'armor', shape: [[0,0],[1,0]], rarity: 0, cur: 'rub', base: 1600,
    stats: { armor: 10 },
    desc: 'シールド+10。HPの前にシールドが削られる。' },
  iron_shield: { name: '鉄の盾', icon: '🔰', type: 'armor', shape: [[0,0],[1,0]], rarity: 1, cur: 'rub', base: 4800,
    stats: { armor: 22 },
    desc: 'シールド+22。固い。' },
  helmet: { name: '兜', icon: '🪖', type: 'armor', shape: [[0,0]], rarity: 0, cur: 'rub', base: 2400,
    stats: { armor: 8, maxHp: 5 },
    desc: 'シールド+8、最大HP+5。' },
  plate: { name: '鉄の鎧', icon: '🦺', type: 'armor', shape: [[0,0],[0,1],[1,0],[1,1]], rarity: 2, cur: 'rub', base: 9500,
    stats: { armor: 28, maxHp: 10 },
    desc: 'シールド+28、最大HP+10。重装備!' },
  vest: { name: 'タクティカルベスト', icon: '🎽', type: 'armor', shape: [[0,0],[0,1],[1,0],[1,1]], rarity: 2, cur: 'usd', base: 240,
    stats: { armor: 30, maxHp: 12 },
    desc: 'シールド+30、最大HP+12。輸入品。' },

  /* --- アクセサリー --- */
  amulet: { name: '命のお守り', icon: '📿', type: 'accessory', shape: [[0,0]], rarity: 0, cur: 'rub', base: 2600,
    stats: { maxHp: 18 },
    desc: '最大HP+18。' },
  ring: { name: '再生の指輪', icon: '💍', type: 'accessory', shape: [[0,0]], rarity: 1, cur: 'rub', base: 5200,
    stats: { regen: 1.5 },
    desc: '毎秒HPを1.5回復する。' },
  medkit: { name: '救急キット', icon: '⛑️', type: 'accessory', shape: [[0,0],[0,1]], rarity: 2, cur: 'rub', base: 7800,
    stats: { regen: 2.5 },
    desc: '毎秒HPを2.5回復する。' },
  whetstone: { name: '砥石', icon: '🪨', type: 'accessory', shape: [[0,0]], rarity: 0, cur: 'rub', base: 2000,
    syn: { target: 'weapon', dmg: 3 },
    desc: '【シナジー】隣接する武器の攻撃力+3。' },
  glove: { name: '革手袋', icon: '🧤', type: 'accessory', shape: [[0,0]], rarity: 1, cur: 'rub', base: 4400,
    syn: { target: 'weapon', cdMul: 0.85 },
    desc: '【シナジー】隣接する武器の攻撃間隔-15%。' },
  mushroom: { name: '毒キノコ', icon: '🍄', type: 'accessory', shape: [[0,0]], rarity: 1, cur: 'rub', base: 4200,
    syn: { target: 'weapon', poison: 2 },
    desc: '【シナジー】隣接する武器に毒+2を付与。' },
  charm: { name: '聖印', icon: '✨', type: 'accessory', shape: [[0,0]], rarity: 1, cur: 'rub', base: 4400,
    syn: { target: 'armor', armor: 6 },
    desc: '【シナジー】隣接する防具のシールド+6。' },
  scope: { name: 'スコープ', icon: '🔭', type: 'accessory', shape: [[0,0]], rarity: 2, cur: 'usd', base: 65,
    syn: { target: 'weapon', crit: 0.15 },
    desc: '【シナジー】隣接する武器の会心率+15%。' },
  ammo_box: { name: '弾薬箱', icon: '📦', type: 'accessory', shape: [[0,0]], rarity: 2, cur: 'rub', base: 5600,
    syn: { target: 'weapon', dmg: 4 },
    desc: '【シナジー】隣接する武器の攻撃力+4。' },
  duck_charm: { name: 'アヒルのお守り', icon: '🐤', type: 'accessory', shape: [[0,0]], rarity: 2, cur: 'eur', base: 55,
    stats: { maxHp: 30 },
    desc: '最大HP+30。クワッ。' },

  /* --- ポーション(戦闘中に効果) --- */
  heal_potion: { name: '回復ポーション', icon: '🧪', type: 'potion', shape: [[0,0]], rarity: 0, cur: 'rub', base: 2200,
    stats: { healOnce: 30 },
    desc: '戦闘中、HPが50%を切ると一度だけ30回復する。' },
  poison_flask: { name: '毒瓶', icon: '☠️', type: 'potion', shape: [[0,0]], rarity: 1, cur: 'rub', base: 3400,
    stats: { startPoison: 6 },
    desc: '戦闘開始時、敵に毒を6スタック与える。' },
  str_potion: { name: '力のポーション', icon: '💪', type: 'potion', shape: [[0,0]], rarity: 1, cur: 'rub', base: 4200,
    stats: { buffDmg: 2 },
    desc: '戦闘中、すべての自分の武器の攻撃力+2。' },

  /* --- 食料(レイド中に使ってHP回復) --- */
  bread: { name: 'パン', icon: '🍞', type: 'food', shape: [[0,0]], rarity: 0, cur: 'rub', base: 350,
    food: { heal: 20 },
    desc: 'レイド中に使うとHPが20回復する。' },
  canned: { name: '缶詰', icon: '🥫', type: 'food', shape: [[0,0]], rarity: 0, cur: 'rub', base: 800,
    food: { heal: 40 },
    desc: 'レイド中に使うとHPが40回復する。' },
  mre: { name: '軍用レーション', icon: '🍱', type: 'food', shape: [[0,0]], rarity: 1, cur: 'rub', base: 1800,
    food: { heal: 80 },
    desc: 'レイド中に使うとHPが80回復する。' },

  /* --- 戦利品(換金用。戦闘効果なし) --- */
  cigarettes: { name: 'タバコ', icon: '🚬', type: 'loot', shape: [[0,0]], rarity: 0, cur: 'rub', base: 450,
    desc: '換金用。需要は安定している…はず。' },
  coin: { name: '古銭', icon: '🪙', type: 'loot', shape: [[0,0]], rarity: 0, cur: 'rub', base: 700,
    desc: '換金用。コレクターに人気。' },
  herbs: { name: '薬草', icon: '🌿', type: 'loot', shape: [[0,0]], rarity: 0, cur: 'rub', base: 550,
    desc: '換金用。薬の材料になる。' },
  vodka: { name: 'ウォッカ', icon: '🍾', type: 'loot', shape: [[0,0],[1,0]], rarity: 1, cur: 'rub', base: 1900,
    desc: '換金用。いつの時代も売れる。' },
  watch: { name: '金時計', icon: '⌚', type: 'loot', shape: [[0,0]], rarity: 1, cur: 'rub', base: 3200,
    desc: '換金用。小さくて高い、理想の戦利品。' },
  toolbox: { name: '工具箱', icon: '🧰', type: 'loot', shape: [[0,0],[0,1],[1,0],[1,1]], rarity: 1, cur: 'rub', base: 4200,
    desc: '換金用。かさばるが、そこそこの値段。' },
  circuit: { name: '電子基板', icon: '💾', type: 'loot', shape: [[0,0]], rarity: 1, cur: 'usd', base: 28,
    desc: '換金用。ドル建てで取引される。' },
  gpu: { name: 'グラフィックボード', icon: '🖥️', type: 'loot', shape: [[0,0],[0,1]], rarity: 2, cur: 'usd', base: 150,
    desc: '換金用。なぜかみんな欲しがる。' },
  gold_bar: { name: '金の延べ棒', icon: '🧈', type: 'loot', shape: [[0,0],[0,1]], rarity: 2, cur: 'eur', base: 170,
    desc: '換金用。ユーロ建ての貴金属。' },
  medal: { name: '勲章', icon: '🎖️', type: 'loot', shape: [[0,0]], rarity: 1, cur: 'eur', base: 60,
    desc: '換金用。誰かの栄光の記録。' },
  caviar: { name: '高級キャビア', icon: '🫙', type: 'loot', shape: [[0,0]], rarity: 1, cur: 'eur', base: 45,
    desc: '換金用。富裕層に人気。' },
  duck_figure: { name: '黄金のアヒル像', icon: '🦆', type: 'loot', shape: [[0,0],[0,1],[1,0],[1,1]], rarity: 3, cur: 'eur', base: 350,
    desc: '換金用。伝説の超レア品。これを見つけたら勝ち。' },
};

const TYPE_NAMES = {
  bag: 'バッグ', weapon: '武器', armor: '防具', accessory: 'アクセサリー',
  potion: 'ポーション', food: '食料', loot: '戦利品',
};
const TYPE_ORDER = ['bag', 'weapon', 'armor', 'accessory', 'potion', 'food', 'loot'];

/* ============ 敵 ============ */
const ENEMIES = {
  rat:      { name: 'ドブネズミ', icon: '🐀', hp: 60,  items: ['dagger'] },
  dog:      { name: '野犬', icon: '🐕', hp: 80,  items: ['dagger', 'dagger'] },
  looter:   { name: 'コソ泥', icon: '🥷', hp: 95,  items: ['wood_sword', 'wood_shield'] },
  rat_king: { name: 'ネズミの王', icon: '👑', hp: 105, items: ['poison_dagger', 'dagger', 'wood_shield'] },
  scav:     { name: 'スカブ', icon: '🧟', hp: 115, items: ['pistol', 'helmet', 'heal_potion'] },
  bandit:   { name: '山賊', icon: '🪓', hp: 125, items: ['iron_sword', 'wood_shield'], mods: { dmgAll: 2 } },
  hunter:   { name: '密猟者', icon: '🏹', hp: 110, items: ['bow', 'poison_dagger'] },
  bear:     { name: 'ヒグマ', icon: '🐻', hp: 160, items: ['greatsword', 'dagger', 'dagger'] },
  merc:     { name: '傭兵', icon: '🪖', hp: 150, items: ['ak', 'helmet', 'heal_potion'] },
  sniper_e: { name: 'スナイパー', icon: '🎯', hp: 135, items: ['sniper', 'pistol', 'helmet'] },
  heavy:    { name: '重装兵', icon: '🛡️', hp: 175, items: ['shotgun', 'plate', 'iron_shield'] },
  warlord:  { name: 'ウォーロード', icon: '⚜️', hp: 180, items: ['ak', 'iron_shield', 'plate', 'heal_potion'], mods: { dmgAll: 2, cdMulAll: 0.9, regenPlus: 1 } },
};

/* ============ マップ ============ */
// loot: [defId, weight] のリスト。depth: 最深部(到達で自動脱出)
const MAPS = [
  { id: 'warehouse', name: '廃倉庫街', icon: '🏚️', depth: 6, danger: 1,
    desc: '初心者向け。ネズミと野犬の縄張り。',
    enemies: ['rat', 'dog', 'looter'], elite: 'rat_king',
    loot: [
      ['cigarettes', 5], ['coin', 5], ['herbs', 4], ['bread', 4], ['canned', 3],
      ['vodka', 2], ['watch', 1.5], ['toolbox', 1.5], ['dagger', 1.2], ['pistol', 1],
      ['wood_shield', 1], ['helmet', 0.8], ['bag_pouch', 1], ['heal_potion', 1],
      ['whetstone', 1], ['amulet', 0.7],
    ] },
  { id: 'forest', name: '針葉樹の森', icon: '🌲', depth: 7, danger: 2,
    desc: '中級者向け。スカブと密猟者がうろつく。',
    enemies: ['scav', 'bandit', 'hunter'], elite: 'bear',
    loot: [
      ['herbs', 5], ['vodka', 3], ['canned', 3], ['mre', 2], ['watch', 2],
      ['coin', 2], ['toolbox', 2], ['medal', 1], ['bow', 1.2], ['iron_sword', 1],
      ['iron_shield', 1], ['mushroom', 1], ['ring', 0.8], ['glove', 0.8],
      ['bag_small', 1], ['poison_dagger', 0.7], ['medkit', 0.6], ['charm', 0.7],
      ['heal_potion', 1], ['circuit', 0.8],
    ] },
  { id: 'military', name: '軍事基地', icon: '🪖', depth: 8, danger: 3,
    desc: '上級者向け。傭兵が守る、お宝の山。',
    enemies: ['merc', 'sniper_e', 'heavy'], elite: 'warlord',
    loot: [
      ['circuit', 4], ['mre', 3], ['caviar', 2], ['medal', 2], ['gpu', 1.5],
      ['gold_bar', 1.2], ['duck_figure', 0.5], ['ak', 1], ['shotgun', 1], ['smg', 1],
      ['vest', 0.9], ['plate', 0.8], ['scope', 0.9], ['ammo_box', 0.9], ['sniper', 0.4],
      ['str_potion', 0.8], ['poison_flask', 0.8], ['bag_military', 0.5],
      ['safe_pouch', 0.25], ['duck_charm', 0.5], ['fang', 0.5], ['greatsword', 0.7],
      ['heal_potion', 0.8],
    ] },
];

/* ============ 探索マップレイアウト(トップダウン) ============ */
// 固定デザイン。記号: #=壁 .=床 S=スタート E=脱出 L=物資 R=レア物資 e=敵 K=エリート
const MAP_LAYOUTS = {
  warehouse: [
    '####################################',
    '#S........#....L...#...........e..##',
    '#.........#........#....######....##',
    '#...##....#...e....#....#L...#....##',
    '#...##....#####.####....#....#....##',
    '#.........#........#....##.###....##',
    '#....e....#..L.....#..............##',
    '#.........#........#......e.....L.##',
    '##.####.###.....####.###########.###',
    '#..........e........#..........#..##',
    '#..####...........L.#..L...R...#..##',
    '#..#..#...####......#..........#.E##',
    '#...L.#...#..#......##.#######.#..##',
    '#..#..#...#..#..e......#......##..##',
    '#..####...####.........#..K.......##',
    '#...............####...#......#.L.##',
    '#...L......e....#..#...#.R....#...##',
    '#................L.#...########...##',
    '####.#########.....#..............##',
    '#..................#....e.....##..##',
    '#...e....######....#..........##..##',
    '#........#....#....##.####........##',
    '#..L.....#.L............#....L....##',
    '#........#....#....e....#.........##',
    '#E.......#....#.........#......E..##',
    '####################################',
  ],
  forest: [
    '######################################',
    '#....##....#...........##.......E...##',
    '#.....#........L...........##.......##',
    '#..........##......e......###...L...##',
    '#...L......###..........R..#........##',
    '#............#......###.........e...##',
    '#..##........#..K...###.....##......##',
    '#..###....e.....R....#......##......##',
    '#...##...............#..............##',
    '#.........###........#....L....##...##',
    '#....e....###....e...........###....##',
    '#..........#.................###..L.##',
    '#...L...........##..........#.......##',
    '#.....##.......####....e....#.......##',
    '#.....##.......###...........e......##',
    '#..........L....#...................##',
    '#..e.................##....L....##..##',
    '#...........e.......###.........##..##',
    '#...##..........L...##...e..........##',
    '#..###......##.......#.........##...##',
    '#...#......####......#....L...###...##',
    '#..........###.....................###',
    '#...L........#......e.....##......####',
    '#......e..............L...##.......###',
    '#..........##.......................##',
    '#.....S....###...........e......E...##',
    '#..........##.......................##',
    '######################################',
  ],
  military: [
    '######################################',
    '#E...........#..........#.....L....E##',
    '#......e.....#....e......#..........##',
    '#...L........#...........#....e.....##',
    '#............#...L.......#..........##',
    '#..####......#......######......L...##',
    '#..#.........#......#....#..........##',
    '#..#..e......##..####.R..#.....##...##',
    '#..#..............#......#.....##...##',
    '#..####...####....#..K...###.....e..##',
    '#.........#..#....#......L.#........##',
    '#....L.....R.#....##..##.###....L...##',
    '#.........#..#.........#............##',
    '#..e......####.....e...#......e.....##',
    '#.....................##......###...##',
    '#...####....L....###...........##...##',
    '#...#..#.........###....L...........##',
    '#...#..#....e........................#',
    '#...####.........e........####....L.##',
    '#..........L.............##..#......##',
    '#...e..........####......#...#..e...##',
    '#..............#..#......#.L.#......##',
    '#...L......e...#L.#......#...##.....##',
    '#..............#.##......##.........##',
    '#.....................e..........e..##',
    '#..S.........L......................##',
    '######################################',
  ],
};

// レイアウトを解析して座標リストへ
function parseLayout(mapId) {
  const rows = MAP_LAYOUTS[mapId];
  const h = rows.length, w = rows[0].length;
  const out = { w, h, walls: rows.map(r => r.split('').map(ch => ch === '#')), spawn: null,
    exits: [], lootSpots: [], rareSpots: [], enemySpots: [], eliteSpot: null };
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const ch = rows[r][c];
      const p = { x: c + 0.5, y: r + 0.5 };
      if (ch === 'S') out.spawn = p;
      else if (ch === 'E') out.exits.push(p);
      else if (ch === 'L') out.lootSpots.push(p);
      else if (ch === 'R') out.rareSpots.push(p);
      else if (ch === 'e') out.enemySpots.push(p);
      else if (ch === 'K') out.eliteSpot = p;
    }
  }
  return out;
}

function isWallAt(layout, x, y) {
  const c = Math.floor(x), r = Math.floor(y);
  if (r < 0 || c < 0 || r >= layout.h || c >= layout.w) return true;
  return layout.walls[r][c];
}

// 視線が通るか(壁でさえぎられないか)
function losClear(layout, x0, y0, x1, y1) {
  const dx = x1 - x0, dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / 0.2));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isWallAt(layout, x0 + dx * t, y0 + dy * t)) return false;
  }
  return true;
}

// レア寄りのルート(重みを平坦化してレア品を出やすく)
function rollLootRare(map, n) {
  const pairs = map.loot.map(([id, w]) => [id, Math.pow(w, 0.45)]);
  const out = [];
  for (let i = 0; i < n; i++) out.push(pickWeighted(pairs));
  return out;
}

// 探索インスタンスを生成(湧きの有無はランダム、場所は固定)
// grave: { x, y, items } 前回死亡時の墓標
function genExplore(map, grave) {
  const L = parseLayout(map.id);
  let maxD = 1;
  const allSpots = L.lootSpots.concat(L.rareSpots, L.enemySpots, L.exits, L.eliteSpot ? [L.eliteSpot] : []);
  for (const p of allSpots) maxD = Math.max(maxD, Math.hypot(p.x - L.spawn.x, p.y - L.spawn.y));
  const zoneAt = (x, y) =>
    clamp(1 + Math.floor(Math.hypot(x - L.spawn.x, y - L.spawn.y) / (maxD / map.depth + 1e-9)), 1, map.depth);

  const containers = [];
  for (const p of L.lootSpots) {
    if (Math.random() < 0.62) {
      containers.push({ x: p.x, y: p.y, kind: 'box', items: rollLoot(map, 1 + (Math.random() < 0.45 ? 1 : 0)) });
    }
  }
  for (const p of L.rareSpots) {
    if (Math.random() < 0.78) {
      containers.push({ x: p.x, y: p.y, kind: 'rare', items: rollLootRare(map, 2 + (Math.random() < 0.5 ? 1 : 0)) });
    }
  }
  if (grave && grave.items && grave.items.length) {
    containers.push({ x: grave.x, y: grave.y, kind: 'grave', items: grave.items.slice() });
  }

  const enemies = [];
  for (const p of L.enemySpots) {
    if (Math.random() < 0.72) {
      enemies.push({ id: pick(map.enemies), x: p.x, y: p.y, hx: p.x, hy: p.y,
        zone: zoneAt(p.x, p.y), alive: true, elite: false, cool: 0 });
    }
  }
  if (L.eliteSpot) {
    enemies.push({ id: map.elite, x: L.eliteSpot.x, y: L.eliteSpot.y, hx: L.eliteSpot.x, hy: L.eliteSpot.y,
      zone: map.depth, alive: true, elite: true, cool: 0 });
  }

  return {
    mapId: map.id,
    player: { x: L.spawn.x, y: L.spawn.y },
    spawn: { x: L.spawn.x, y: L.spawn.y },
    maxD,
    exits: L.exits.map(p => ({ x: p.x, y: p.y })),
    containers, enemies,
  };
}

// 現在地の危険ゾーン(1..depth)。HUD表示と敵スケーリングに使う
function zoneOfPos(explore, depth, x, y) {
  const d = Math.hypot(x - explore.spawn.x, y - explore.spawn.y);
  return clamp(1 + Math.floor(d / (explore.maxD / depth + 1e-9)), 1, depth);
}

/* ============ レイドイベント ============ */
const RAID_EVENTS = [
  { id: 'spring',  icon: '⛲', name: '澄んだ湧き水', text: 'きれいな水で傷を洗った。HPが30回復!', heal: 30, w: 3 },
  { id: 'trap',    icon: '🪤', name: '仕掛け罠', text: '罠にかかってしまった!15ダメージ…', dmg: 15, w: 3 },
  { id: 'cache',   icon: '🎁', name: '隠し物資', text: '誰かの隠し物資を見つけた!', loot: 2, w: 3 },
  { id: 'supply',  icon: '🍱', name: '補給箱', text: '食料が入った補給箱を見つけた。', lootFood: 1, w: 2 },
  { id: 'shrine',  icon: '🛕', name: 'アヒルの祠', text: '祠に祈った。次の戦闘で攻撃力+3!', buff: 3, w: 1.5 },
  { id: 'nothing', icon: '🌫️', name: '静かな道', text: '何も起こらなかった。少し休めた気がする。HP+5', heal: 5, w: 2 },
];

/* ============ 市場ニュースイベント ============ */
// type: アイテム種別全体 / ids: 特定アイテム / fx: 為替
const MARKET_EVENTS = [
  { text: '🥶 寒波到来!食料の需要が急増', type: 'food', mul: 1.4 },
  { text: '🌾 豊作のニュースで食料が値崩れ', type: 'food', mul: 0.7 },
  { text: '⚔️ 紛争激化で武器の需要が増加', type: 'weapon', mul: 1.3 },
  { text: '📉 武器の横流し品が大量流通、価格下落', type: 'weapon', mul: 0.72 },
  { text: '🛡️ 防具の品薄が続き価格上昇', type: 'armor', mul: 1.3 },
  { text: '🚬 密輸摘発でタバコが高騰', ids: ['cigarettes'], mul: 1.6 },
  { text: '💾 電子部品の輸出規制で価格急騰', ids: ['circuit', 'gpu'], mul: 1.45 },
  { text: '⌚ コレクターが金時計を買い漁っている', ids: ['watch'], mul: 1.5 },
  { text: '🍾 ウォッカブーム到来!', ids: ['vodka'], mul: 1.5 },
  { text: '🧈 貴金属相場が上昇中', ids: ['gold_bar', 'medal'], mul: 1.35 },
  { text: '🦆 黄金のアヒル像の人気が爆発', ids: ['duck_figure'], mul: 1.5 },
  { text: '🌿 製薬会社が薬草を大量買い付け', ids: ['herbs'], mul: 1.45 },
  { text: '💵 ドル高が進行中', fx: 'usd', mul: 1.06 },
  { text: '💵 ドル安に振れている', fx: 'usd', mul: 0.94 },
  { text: '💶 ユーロ高が進行中', fx: 'eur', mul: 1.06 },
  { text: '💶 ユーロ安に振れている', fx: 'eur', mul: 0.94 },
];

/* ============ ユーティリティ ============ */
function randInt(n) { return Math.floor(Math.random() * n); }
function pick(arr) { return arr[randInt(arr.length)]; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function fmt1(n) { return Math.round(n * 10) / 10; }

function pickWeighted(pairs) {
  let total = 0;
  for (const [, w] of pairs) total += w;
  let r = Math.random() * total;
  for (const [v, w] of pairs) {
    r -= w;
    if (r <= 0) return v;
  }
  return pairs[pairs.length - 1][0];
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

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

/* ============ 配置ロジック(itemsリストに対する純関数) ============ */
function bagCells(items) {
  const set = new Set();
  for (const it of items) {
    if (CATALOG[it.defId].type !== 'bag') continue;
    for (const [r, c] of itemCells(it)) set.add(cellKey(r, c));
  }
  return set;
}

function occupiedCells(items, excludeUid, bagsOnly) {
  const set = new Set();
  for (const it of items) {
    if (it.uid === excludeUid) continue;
    const isBag = CATALOG[it.defId].type === 'bag';
    if (bagsOnly !== isBag) continue;
    for (const [r, c] of itemCells(it)) set.add(cellKey(r, c));
  }
  return set;
}

// item(defId, rot)を(r,c)に置けるか
function canPlace(items, defId, r, c, rot, excludeUid) {
  const def = CATALOG[defId];
  const cells = rotatedShape(def.shape, rot).map(([dr, dc]) => [dr + r, dc + c]);
  for (const [cr, cc] of cells) {
    if (cr < 0 || cc < 0 || cr >= ROWS || cc >= COLS) return false;
  }
  if (def.type === 'bag') {
    const bags = occupiedCells(items, excludeUid, true);
    for (const [cr, cc] of cells) if (bags.has(cellKey(cr, cc))) return false;
  } else {
    const storage = bagCells(items);
    const others = occupiedCells(items, excludeUid, false);
    for (const [cr, cc] of cells) {
      const k = cellKey(cr, cc);
      if (!storage.has(k) || others.has(k)) return false;
    }
  }
  return true;
}

// バッグの上に他アイテムが乗っているか(乗っていたら動かせない)
function bagHasContents(items, bagItem) {
  const cells = new Set(itemCells(bagItem).map(([r, c]) => cellKey(r, c)));
  for (const it of items) {
    if (it.uid === bagItem.uid || CATALOG[it.defId].type === 'bag') continue;
    for (const [r, c] of itemCells(it)) {
      if (cells.has(cellKey(r, c))) return true;
    }
  }
  return false;
}

// 空きマスを探して自動配置(見つからなければnull)
function findFreeSpot(items, defId) {
  for (let rot = 0; rot < 4; rot++) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (canPlace(items, defId, r, c, rot)) return { r, c, rot };
      }
    }
  }
  return null;
}

/* ============ シナジー計算 ============ */
function adjacencyMap(items) {
  const cellOwner = new Map();
  const nonBags = items.filter(it => CATALOG[it.defId].type !== 'bag');
  for (const it of nonBags) {
    for (const [r, c] of itemCells(it)) {
      const k = cellKey(r, c);
      if (!cellOwner.has(k)) cellOwner.set(k, []);
      cellOwner.get(k).push(it);
    }
  }
  const adj = new Map();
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
// extraDmg: 祠の祝福などの一時バフ
function computeLoadout(items, extraDmg) {
  const adj = adjacencyMap(items);
  const byUid = new Map(items.map(it => [it.uid, it]));
  const buffs = new Map(); // uid -> {dmg, cdMul, poison, armor, crit}
  const getBuff = uid => {
    if (!buffs.has(uid)) buffs.set(uid, { dmg: 0, cdMul: 1, poison: 0, armor: 0, crit: 0 });
    return buffs.get(uid);
  };

  let buffAllDmg = extraDmg || 0;
  for (const it of items) {
    const st = CATALOG[it.defId].stats;
    if (st && st.buffDmg) buffAllDmg += st.buffDmg;
  }
  for (const it of items) {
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
      if (def.syn.crit) b.crit += def.syn.crit;
    }
  }

  const out = { maxHp: BASE_HP, armor: 0, regen: 0, weapons: [], healOnce: 0, startPoison: 0, buffs };
  for (const it of items) {
    const def = CATALOG[it.defId];
    const st = def.stats || {};
    const b = buffs.get(it.uid) || { dmg: 0, cdMul: 1, poison: 0, armor: 0, crit: 0 };
    if (def.type === 'weapon') {
      out.weapons.push({
        name: def.name, icon: def.icon,
        dmg: st.dmg + b.dmg + buffAllDmg,
        cd: Math.max(0.4, st.cd * b.cdMul),
        crit: Math.min(1, (st.crit || 0) + b.crit),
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
// depthが深いほど強化される
function makeEnemy(enemyId, depth) {
  const e = ENEMIES[enemyId];
  const over = Math.max(0, (depth || 1) - 1);
  const mods = e.mods || {};
  const dmgPlus = (mods.dmgAll || 0) + Math.floor(over / 3);
  const out = {
    name: e.name, icon: e.icon,
    maxHp: Math.round(e.hp * (1 + over * 0.08)),
    armor: Math.floor(over / 3) * 4,
    regen: (mods.regenPlus || 0),
    weapons: [], healOnce: 0, startPoison: 0, icons: [],
  };
  for (const id of e.items) {
    const def = CATALOG[id];
    const st = def.stats || {};
    out.icons.push(def.icon);
    if (def.type === 'weapon') {
      out.weapons.push({
        name: def.name, icon: def.icon,
        dmg: st.dmg + dmgPlus,
        cd: Math.max(0.4, st.cd * (mods.cdMulAll || 1)),
        crit: st.crit || 0,
        lifesteal: st.lifesteal || 0,
        poison: st.poison || 0,
      });
    }
    if (st.armor) out.armor += st.armor;
    if (st.maxHp) out.maxHp += st.maxHp;
    if (st.regen) out.regen += st.regen;
    if (st.healOnce) out.healOnce += st.healOnce;
    if (st.startPoison) out.startPoison += st.startPoison;
  }
  return out;
}

/* ============ バトルシミュレーション ============ */
// pStartHp: レイド中の持ち越しHP(省略時は全快)
// 結果: { result: 'win'|'lose'|'draw', events: [...], pHp: 終了時のHP }
function simulateBattle(pLoad, eLoad, pStartHp) {
  const mkFighter = (load) => ({
    hp: load.maxHp, maxHp: load.maxHp, armor: load.armor, regen: load.regen,
    poison: 0, healOnce: load.healOnce, healUsed: false,
    weapons: load.weapons.map(w => ({ ...w, t: w.cd })),
  });
  const P = mkFighter(pLoad), E = mkFighter(eLoad);
  if (pStartHp != null) P.hp = clamp(pStartHp, 1, P.maxHp);
  P.poison = Math.min(MAX_POISON, eLoad.startPoison);
  E.poison = Math.min(MAX_POISON, pLoad.startPoison);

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
    if (tgt.armor > 0) {
      const toArmor = Math.min(tgt.armor, dmg);
      tgt.armor -= toArmor;
      dmg -= toArmor;
    }
    tgt.hp -= dmg;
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
          if (w.poison > 0) T.poison = Math.min(MAX_POISON, T.poison + w.poison);
          push(tt, { type: 'hit', side, icon: w.icon, name: w.name, dmg: raw, crit: isCrit, heal, poisonAdd: w.poison || 0 });
        }
      }
    }
    if (tt >= nextSec) {
      for (const [F, side] of [[P, 'p'], [E, 'e']]) {
        if (F.poison > 0 && F.hp > 0) {
          F.hp -= F.poison; // 毒はシールド無視
          push(tt, { type: 'poison', side, dmg: F.poison });
          F.poison = Math.max(0, F.poison - 1);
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
      return { result, events, pHp: Math.max(0, Math.ceil(P.hp)) };
    }
  }
  push(120, { type: 'end', result: 'draw' });
  return { result: 'draw', events, pHp: Math.max(1, Math.ceil(P.hp)) };
}

/* ============ 市場シミュレーション ============ */
function newMarket() {
  const m = {
    prices: {},   // defId -> { mul, hist:[価格...] }
    fx: { usd: { rate: FX_BASE.usd, hist: [] }, eur: { rate: FX_BASE.eur, hist: [] } },
    pressure: {}, // defId -> 需給圧力(売り+で値下がり方向)
    newsToday: [],
  };
  for (const id of Object.keys(CATALOG)) {
    m.prices[id] = { mul: 0.8 + Math.random() * 0.4, hist: [] };
  }
  // 履歴を埋めるため、ニュースなしで助走させる
  for (let i = 0; i < PRICE_HIST_LEN; i++) tickMarket(m, true);
  m.newsToday = ['📰 市場が開いた。良い取引を!'];
  return m;
}

// 1日ぶん市場を進める。silent=trueでニュースイベントなし
function tickMarket(m, silent) {
  if (!silent) {
    m.newsToday = [];
    const r = Math.random();
    const n = r < 0.2 ? 2 : (r < 0.85 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const ev = pick(MARKET_EVENTS);
      if (ev.fx) {
        m.fx[ev.fx].rate *= ev.mul;
      } else {
        for (const [id, def] of Object.entries(CATALOG)) {
          const hitType = ev.type && def.type === ev.type;
          const hitId = ev.ids && ev.ids.includes(id);
          if (hitType || hitId) m.prices[id].mul *= ev.mul;
        }
      }
      m.newsToday.push(ev.text);
    }
    if (n === 0) m.newsToday.push('📰 今日は特に大きなニュースはない。');
  }
  for (const [id, p] of Object.entries(m.prices)) {
    const pressure = m.pressure[id] || 0;
    p.mul += (1 - p.mul) * 0.06 + (Math.random() - 0.5) * 0.12 - pressure * 0.03;
    p.mul = clamp(p.mul, 0.35, 2.8);
    p.hist.push(priceOf(m, id));
    while (p.hist.length > PRICE_HIST_LEN) p.hist.shift();
  }
  for (const cur of ['usd', 'eur']) {
    const f = m.fx[cur];
    f.rate += (FX_BASE[cur] - f.rate) * 0.05 + f.rate * (Math.random() - 0.5) * 0.05;
    f.rate = clamp(f.rate, FX_BASE[cur] * 0.6, FX_BASE[cur] * 1.6);
    f.hist.push(Math.round(f.rate * 10) / 10);
    while (f.hist.length > PRICE_HIST_LEN) f.hist.shift();
  }
  for (const id of Object.keys(m.pressure)) m.pressure[id] *= 0.5;
}

// 現在価格(そのアイテムの取引通貨建て)
function priceOf(m, defId) {
  return Math.max(1, Math.round(CATALOG[defId].base * m.prices[defId].mul));
}

// 売却額(手数料込み)
function sellValueOf(m, defId) {
  return Math.max(1, Math.floor(priceOf(m, defId) * (1 - SELL_FEE)));
}

// 売買の需給圧力を記録(売れば値下がり、買えば値上がり方向)
function pushPressure(m, defId, amount) {
  m.pressure[defId] = (m.pressure[defId] || 0) + amount;
}

// 為替レート(1単位あたりのルーブル)
function fxRateOf(m, cur) {
  return m.fx[cur].rate;
}

// 前日比(%)。履歴が足りなければ0
function changePct(hist, current) {
  if (!hist || hist.length < 1) return 0;
  const prev = hist[hist.length - 1];
  if (!prev) return 0;
  return (current / prev - 1) * 100;
}

/* ============ レイド生成 ============ */
// その深度での選択肢カードを生成する
function genChoices(map, depth, grave) {
  const out = [];
  if (depth >= map.depth) {
    // 最深部:エリート・お宝・脱出が確定で出る
    out.push({ kind: 'elite', enemyId: map.elite });
    out.push({ kind: 'loot' });
    out.push({ kind: 'exit' });
  } else {
    const kinds = [];
    if (depth >= 3 && Math.random() < 0.35) kinds.push('exit');
    while (kinds.length < 3) {
      kinds.push(pickWeighted([['battle', 5], ['loot', 3.5], ['event', 2.5]]));
    }
    shuffle(kinds);
    for (const k of kinds) {
      if (k === 'battle') out.push({ kind: 'battle', enemyId: pick(map.enemies) });
      else if (k === 'event') out.push({ kind: 'event', evId: pickWeighted(RAID_EVENTS.map(e => [e.id, e.w])) });
      else out.push({ kind: k });
    }
  }
  if (grave && grave.depth === depth) {
    out.push({ kind: 'grave', count: grave.items.length });
  }
  return out;
}

// マップのテーブルからn個ルート
function rollLoot(map, n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(pickWeighted(map.loot));
  return out;
}

function lootNodeCount(depth) {
  return 2 + (depth >= 4 ? 1 : 0) + (Math.random() < 0.35 ? 1 : 0);
}

function battleDropCount(isElite) {
  return isElite ? 4 : 1 + (Math.random() < 0.6 ? 1 : 0);
}

/* ============ 死亡処理 ============ */
// バッグ類とセーフポーチ上のアイテムは手元に残り、それ以外は墓標行き
function deathSplit(items) {
  const safe = new Set();
  for (const it of items) {
    const def = CATALOG[it.defId];
    if (def.type === 'bag' && def.secure) {
      for (const [r, c] of itemCells(it)) safe.add(cellKey(r, c));
    }
  }
  const kept = [], lostIds = [];
  for (const it of items) {
    const def = CATALOG[it.defId];
    if (def.type === 'bag') { kept.push(it); continue; }
    if (itemCells(it).every(([r, c]) => safe.has(cellKey(r, c)))) kept.push(it);
    else lostIds.push(it.defId);
  }
  return { kept, lostIds };
}

/* ============ Node.js テスト用エクスポート ============ */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    COLS, ROWS, BASE_HP, BATTLE_TIME_LIMIT, SELL_FEE, FX_FEE, ESCAPE_COST,
    CUR, FX_BASE, CATALOG, TYPE_NAMES, TYPE_ORDER, ENEMIES, MAPS,
    RAID_EVENTS, MARKET_EVENTS,
    rotatedShape, itemCells, cellKey, bagCells, occupiedCells, canPlace,
    bagHasContents, findFreeSpot, adjacencyMap, computeLoadout,
    makeEnemy, simulateBattle,
    newMarket, tickMarket, priceOf, sellValueOf, pushPressure, fxRateOf, changePct,
    genChoices, rollLoot, lootNodeCount, battleDropCount, deathSplit,
    MAP_LAYOUTS, parseLayout, isWallAt, losClear, rollLootRare, genExplore, zoneOfPos,
    pickWeighted, shuffle,
  };
}
