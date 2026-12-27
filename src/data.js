// 全遊戲共用的常數。改數字先改這裡；docs/SPEC.md 是說明。
export const VERSION = '0.1.0';

export const DOGS = [
  { id: 'yuan',  name: '冤冤',   breed: '米克斯',   trait: '不管有沒有做，永遠一臉被冤枉', color: '#f4efe6', mark: '#2e2a2b', pattern: 'ear',    voice: { base: 420, size: 1.0 } },
  { id: 'mochi', name: '麻糬',   breed: '柯基',     trait: '嘴邊永遠有碎屑',             color: '#e8964a', mark: '#fff6e6', pattern: 'bib',    voice: { base: 520, size: 0.9 } },
  { id: 'awoo',  name: '阿嗚',   breed: '哈士奇',   trait: '一句話要嚎十秒',             color: '#8b97a8', mark: '#ffffff', pattern: 'mask',   voice: { base: 300, size: 1.2 } },
  { id: 'chili', name: '小辣椒', breed: '吉娃娃',   trait: '體型最小，嗓門最大',         color: '#c98f63', mark: '#7a3f22', pattern: 'spots',  voice: { base: 820, size: 0.6 } },
  { id: 'sugar', name: '黑糖',   breed: '台灣犬',   trait: '話很少，一開口全場安靜',     color: '#3a3436', mark: '#c9955c', pattern: 'socks',  voice: { base: 220, size: 1.3 } },
  { id: 'dou',   name: '豆豆',   breed: '貴賓',     trait: '剛美容完，拒絕弄髒',         color: '#a86a45', mark: '#6d3f27', pattern: 'curls',  voice: { base: 640, size: 0.8 } },
];
export const CAT = { id: 'cat', name: '處長', color: '#9a9aa2', mark: '#6f6f78' };

export const ROOMS = [
  { id: 'living',  name: '客廳' },
  { id: 'kitchen', name: '廚房' },
  { id: 'bedroom', name: '臥室' },
];

// x 0..100（左→右）、y 0..30（後→前，2.5D 地板深度）。lv = 每一級「額外」要咬的秒數
export const OBJECTS = [
  { id: 'sofa',    name: '沙發',     room: 0, x: 30, y: 7,  lv: [9, 12, 14], noise: [0.06, 0.13, 0.20], crumb: 'white', face: [0.45, 0.60, 0.75], crumbName: '棉花' },
  { id: 'slipper', name: '拖鞋',     room: 0, x: 74, y: 21, lv: [4, 8, 14],  noise: [0.02, 0.05, 0.10], crumb: 'brown', face: [0.35, 0.55, 0.75], crumbName: '皮屑' },
  { id: 'cake',    name: '肉泥蛋糕', room: 1, x: 32, y: 9,  lv: [4, 6, 8],   noise: [0.01, 0.03, 0.05], crumb: 'brown', face: [0.85, 0.95, 1.00], crumbName: '肉泥' },
  { id: 'plant',   name: '盆栽',     room: 1, x: 76, y: 17, lv: [5, 9, 13],  noise: [0.20, 0.10, 0.10], crumb: 'brown', face: [0.50, 0.70, 0.85], crumbName: '泥土' },
  { id: 'paper',   name: '衛生紙',   room: 2, x: 28, y: 20, lv: [6, 9, 16],  noise: [0.03, 0.05, 0.08], crumb: 'white', face: [0.45, 0.65, 0.85], crumbName: '紙屑' },
  { id: 'pillow',  name: '枕頭',     room: 2, x: 70, y: 8,  lv: [6, 10, 13], noise: [0.04, 0.08, 0.14], crumb: 'white', face: [0.55, 0.75, 0.95], crumbName: '羽毛' },
];
export const CRUMBS = { white: { name: '白色碎屑', color: '#fffdf5' }, brown: { name: '褐色碎屑', color: '#7b4a2a' } };

export const RULES = {
  minPlayers: 3, maxPlayers: 6,
  time: { leave: 5, mischief: 60, pick: 15, keys: 8, interrogate: 75, verdict: 25, truth: 0 /* 依內容長度 */, score: 12 },
  truthItemFull: 6, truthItemQuick: 4.5, truthEnd: 7,   // 真相階段：每件幾秒（完整版／只玩審問）、背叛名單＋點心結算幾秒
  points: [1, 2, 3],            // 第 n 級值 n 塊點心
  looks: 1, camWarn: 0.7, camOn: 3,
  asks: 3, askReact: 4, askReveal: 3,
  maxAccuse: 2,                 // 每隻狗最多被指幾件
  catObjects: (players) => Math.max(1, 7 - players),
  guiltyTail: 1.8, coneStillsTail: true,   // coneStillsTail：戴羞恥圈的狗尾巴不晃（改 false 就照晃）
  dogSpeed: 30, biteRange: 9, rubRange: 7, rubCooldown: 3,
  autoBarkEvery: 20,            // 沒開麥的狗平均幾秒忍不住叫一聲
};
export const objById = Object.fromEntries(OBJECTS.map(o => [o.id, o]));
export const dogById = Object.fromEntries(DOGS.map(d => [d.id, d]));
