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

// 每局每間房抽兩樣：左位（slot L）一樣、右位（slot R）一樣，同 slot 的東西擺在同一個位置。第一局固定用 base 那六樣。
// x 0..100（左→右）、y 0..30（後→前，2.5D 地板深度）。lv = 每一級「額外」要咬的秒數、noise = 每秒出聲機率、face = 升級時沾到碎屑的機率
export const OBJECTS = [
  { id: 'sofa',     name: '沙發',     room: 0, slot: 'L', base: true, x: 30, y: 7,  lv: [3.9, 5, 6.5], noise: [0.12, 0.26, 0.40], crumb: 'white', face: [0.30, 0.45, 0.60], crumbName: '棉花' },
  { id: 'slipper',  name: '拖鞋',     room: 0, slot: 'R', base: true, x: 74, y: 21, lv: [2.5, 4, 5.5], noise: [0.04, 0.10, 0.20], crumb: 'brown', face: [0.35, 0.55, 0.75], crumbName: '皮屑' },
  { id: 'cake',     name: '肉泥蛋糕', room: 1, slot: 'L', base: true, x: 32, y: 9,  lv: [2.5, 3.5, 5], noise: [0.02, 0.06, 0.10], crumb: 'brown', face: [0.85, 0.95, 1.00], crumbName: '肉泥' },
  { id: 'plant',    name: '盆栽',     room: 1, slot: 'R', base: true, x: 76, y: 17, lv: [3, 3.5, 5], noise: [0.45, 0.20, 0.20], crumb: 'brown', face: [0.50, 0.70, 0.85], crumbName: '泥土' },
  { id: 'paper',    name: '衛生紙',   room: 2, slot: 'L', base: true, x: 28, y: 20, lv: [3, 4.5, 6], noise: [0.06, 0.10, 0.16], crumb: 'white', face: [0.45, 0.65, 0.85], crumbName: '紙屑' },
  { id: 'pillow',   name: '枕頭',     room: 2, slot: 'R', base: true, x: 70, y: 8,  lv: [3, 4.5, 5.5], noise: [0.08, 0.16, 0.28], crumb: 'white', face: [0.55, 0.75, 0.95], crumbName: '羽毛' },
  { id: 'beanbag',  name: '懶骨頭',   room: 0, slot: 'L', x: 30, y: 7,  lv: [3.5, 4.5, 6], noise: [0.10, 0.24, 0.44], crumb: 'white', face: [0.65, 0.80, 0.95], crumbName: '保麗龍粒' },
  { id: 'chair',    name: '木椅',     room: 0, slot: 'R', x: 74, y: 21, lv: [3.5, 5, 6.5], noise: [0.36, 0.44, 0.56], crumb: 'brown', face: [0.15, 0.25, 0.35], crumbName: '木屑' },
  { id: 'trash',    name: '垃圾桶',   room: 1, slot: 'L', x: 32, y: 9,  lv: [2.5, 3.5, 4.8], noise: [0.70, 0.12, 0.12], crumb: 'brown', face: [0.60, 0.75, 0.90], crumbName: '廚餘' },
  { id: 'flour',    name: '麵粉袋',   room: 1, slot: 'R', x: 76, y: 17, lv: [2.5, 3.5, 5.3], noise: [0.02, 0.04, 0.08], crumb: 'white', face: [0.92, 0.97, 1.00], crumbName: '麵粉' },
  { id: 'shoe',     name: '皮鞋',     room: 2, slot: 'L', x: 28, y: 20, lv: [3.5, 4.5, 6], noise: [0.04, 0.06, 0.12], crumb: 'brown', face: [0.40, 0.55, 0.75], crumbName: '皮屑' },
  { id: 'bear',     name: '布偶熊',   room: 2, slot: 'R', x: 70, y: 8,  lv: [3, 4.5, 6], noise: [0.12, 0.17, 0.22], crumb: 'white', face: [0.60, 0.70, 0.85], crumbName: '棉花' },
];
export const CRUMBS = { white: { name: '白色碎屑', color: '#fffdf5' }, brown: { name: '褐色碎屑', color: '#7b4a2a' } };

export const RULES = {
  minPlayers: 3, maxPlayers: 6,
  // 沒有獨立的判決階段：審問時隨時能掛證物，問過一次就能判決，時間到自動判決
  time: { leave: 3, mischief: 40, pick: 12, keys: 5, interrogate: 80, truth: 0 /* 依內容長度 */, score: 8 },
  timeQuick: { keys: 4 },       // 快玩時改用這些長度（其餘同 time）
  timeOf: (mode, phase) => (mode === 'quick' && RULES.timeQuick[phase]) || RULES.time[phase] || 0,
  // 真相階段：沒問過的幾秒；問過的看結果：抓錯或漏抓、抓對狗、真的是貓且判貓；最後的故事頁（沒故事就沒有）、什麼都沒壞時
  truthQuick: 3, truthMiss: 5.5, truthHit: 4.5, truthCat: 2.5, truthStory: 4, truthEmpty: 3,
  points: [1, 2, 3],            // 第 n 級值 n 塊點心
  looks: 2, camWarn: 0.7, camOn: 2.5,
  // 動靜：東西自己的 noise 再乘上這個倍數（狗少就調大聲，平均每局 12～16 次）；貓沒事也會弄出聲音，平均幾秒一次
  noiseScale: players => ({ 3: 5, 4: 3.6, 5: 2.8, 6: 2.3 })[players] ?? 3, catNoiseEvery: 9,
  wagBig: 0.45, wagLead: 0.1,   // 尾巴平均晃到多少算「晃很大」；第一名要比第二名多多少才點名
  // 喊話「不准咬！」：每局幾次、反應時間、定格檢查、兩次間隔、最後幾秒不能喊、喊完幾秒內回來咬同一樣可接續進度
  shouts: 2, shoutWarn: 0.9, shoutFreeze: 1.6, shoutGap: 6, shoutLastCall: 4, shoutGrace: 2,
  asks: 3, asksFor: (mode, players) => (mode === 'quick' && players >= 5 ? 4 : 3),   // 一局問幾次；只玩審問人多時線索少，多給一次
  whites: [2, 4],               // 每局白色碎屑的東西要有幾樣（最少、最多）
  askReact: 5, askFirst: 9, askReveal: 3,   // 反應幾秒（整場第一題給比較久）、揭曉幾秒
  // 主人的判決跟你指的一樣（每件一次）：你說的是真的 +1，是假話 +2
  believed: { true: 1, lie: 2 },
  framedTreat: 0,               // 冤枉補償：第二版拿掉了（改 1 就恢復，每局最多一次）
  catQuiet: 13,                 // 完整版：貓在前幾秒不佔東西
  pickFree: 5,                  // 只玩審問：剩幾秒時不再等還沒咬的人，可以咬第二樣
  maxAccuse: 2,                 // 每隻狗最多被指幾件
  catObjects: (players) => Math.max(1, 7 - players),
  guiltyTail: 1.8, coneStillsTail: false,   // 羞恥圈只是丟臉，尾巴照樣晃（改 true 就不晃）
  dogSpeed: 30, biteRange: 15, biteSide: 10, biteFront: 4, biteSlide: 0.25,   // 開咬時滑到東西旁邊 biteSide、前方 biteFront 的位置，花 biteSlide 秒
  knockGap: 1,                  // 主人敲門最少隔幾秒
  rubRange: 7, rubCooldown: 3,
  autoBarkEvery: 20,            // 沒開麥的狗平均幾秒忍不住叫一聲
};
// 狗離東西多遠（前後只算一半，因為畫面上前後看起來比較近）。能不能咬＝reach(狗, 東西) <= RULES.biteRange，引擎、電腦、介面都用這個
export const reach = (dog, obj) => Math.hypot(dog.x - obj.x, (dog.y - obj.y) * 0.5);
export const objById = Object.fromEntries(OBJECTS.map(o => [o.id, o]));
export const dogById = Object.fromEntries(DOGS.map(d => [d.id, d]));
