// 六隻狗的長相設定。頭的輪廓分正面（face，單位約 200 的畫布）與側面（side，以頭半徑為 1）。
export const SPEC = {
  // 冤冤：歪頭馬鈴薯臉、左耳黑色垂下、粗黑八字眉。招牌。
  yuan: {
    fur: '#fdf7ea', shade: '#e2d2c0', deep: '#cbb6a3', mark: '#2e282b', ear: '#fdf7ea', earIn: '#eda89c', muzzle: '#fdf7ea', nose: '#2b2226', lid: '#ecdcc8', line: '#2a2025',
    collar: '#d9412f', iris: '#3b2a26', eye: { x: 19, y: -5, rx: 14.5, ry: 16, asym: 1.12 }, brow: { w: 11, len: 31, y: -30, color: '#2e282b', fix: -0.56 }, my: 22, nr: 10,
    wrong: true, // 冤：眼皮永遠往外垮、嘴角永遠往下、右眼永遠含一滴淚
    body: { bw: 1, y: 0 }, fs: 1, bark: 1,
    side: { L: 54, leg: 25, T: 33, chest: 4, tuck: 4, lw: 6.6, r: 32, hx: 17, hy: 19, speed: 10 },
  },
  // 麻糬：扁寬臉、大三角立耳、白色倒水滴臉紋、永遠吐一小截舌頭、短腿長身
  mochi: {
    fur: '#f2a14c', shade: '#d98230', deep: '#b9661f', mark: '#fff6e4', ear: '#f2a14c', earIn: '#ffd9b8', muzzle: '#fff6e4', nose: '#2b2226', lid: '#dd8a38', line: '#2a2025',
    collar: '#f2c230', iris: '#4a2a17', eye: { x: 26, y: -5, rx: 12.5, ry: 14, asym: 1 }, brow: { w: 5.5, len: 15, y: -26, color: '#a9581a', fix: 0 }, my: 22, nr: 8.5,
    body: { bw: 1.22, y: 0 }, fs: 0.97, bark: 1, blep: true,
    side: { L: 72, leg: 11, T: 36, chest: 2, tuck: 0, lw: 7.6, r: 30, hx: 17, hy: 14, speed: 15 },
  },
  // 阿嗚：最大隻、白面具、臉頰炸毛、異色瞳、捲尾
  awoo: {
    fur: '#76869c', shade: '#5a6980', deep: '#46536a', mark: '#fbfaf5', ear: '#5f6e85', earIn: '#fbfaf5', muzzle: '#fbfaf5', nose: '#2b2226', lid: '#dfe3e8', line: '#2a2025',
    collar: '#2f9aa0', iris: '#58b7e6', iris2: '#7a4a25', eye: { x: 21, y: -5, rx: 13, ry: 14, asym: 1 }, brow: { w: 7, len: 17, y: -26, color: '#fbfaf5', fix: 0, ink: true }, my: 23, nr: 10,
    body: { bw: 1.26, y: 0 }, fs: 1, bark: 1, howl: true,
    side: { L: 74, leg: 34, T: 40, chest: 7, tuck: 3, lw: 8.6, r: 35, hx: 20, hy: 20, speed: 8 },
  },
  // 小辣椒：蘋果頭、蝙蝠耳、外凸大眼、細腿
  chili: {
    fur: '#dda677', shade: '#bf8254', deep: '#9d6238', mark: '#7a3f22', ear: '#c98f63', earIn: '#f4b9a4', muzzle: '#f7dcbb', nose: '#2b2226', lid: '#c98f63', line: '#2a2025',
    collar: '#e0457b', iris: '#2f1c16', eye: { x: 27, y: -1, rx: 18, ry: 19, asym: 1.08 }, brow: { w: 5, len: 14, y: -29, color: '#7a3f22', fix: 0 }, my: 25, nr: 6.5,
    body: { bw: 0.62, y: 0 }, fs: 0.9, bark: 1.45,
    side: { L: 32, leg: 17, T: 19, chest: 2, tuck: 3, lw: 3.4, r: 24, hx: 9, hy: 18, speed: 18 },
  },
  // 黑糖：楔形臉、缺角立耳、鐵口黃眉點、死魚眼、鐮刀尾
  sugar: {
    fur: '#4d4549', shade: '#383034', deep: '#2f272b', mark: '#d9a05c', ear: '#4d4549', earIn: '#8d6a62', muzzle: '#d9a05c', nose: '#1d1518', lid: '#3b3337', line: '#1d1518',
    collar: '#7fa03c', iris: '#8a5418', eye: { x: 19, y: -5, rx: 12, ry: 11, asym: 1 }, brow: { w: 9, len: 11, y: -22, color: '#d9a05c', fix: 0 }, my: 25, nr: 9,
    body: { bw: 0.98, y: 0 }, fs: 0.99, bark: 0.8, cool: true,
    side: { L: 68, leg: 37, T: 28, chest: 6, tuck: 9, lw: 6, r: 28, hx: 16, hy: 21, speed: 9 },
  },
  // 豆豆：雲朵頭、毛球垂耳、紫色蝴蝶結、長睫毛、毛球尾巴與腳球
  dou: {
    fur: '#b87750', shade: '#925837', deep: '#744228', mark: '#6d3f27', ear: '#945836', earIn: '#945836', muzzle: '#d9a078', nose: '#3a2320', lid: '#c98f86', line: '#2a2025',
    collar: '#8a5fc4', iris: '#3a221a', eye: { x: 17, y: -1, rx: 12.5, ry: 14.5, asym: 1 }, brow: { w: 5, len: 14, y: -22, color: '#5b321e', fix: 0 }, my: 27, nr: 8,
    body: { bw: 0.86, y: 0 }, fs: 0.98, bark: 1, lash: true,
    side: { L: 48, leg: 30, T: 27, chest: 3, tuck: 5, lw: 4, r: 27, hx: 11, hy: 22, speed: 12 },
  },
};

// crumbColor：色碼、色碼陣列，或直接給物品 id（'sofa' 等）
const CHEW = { sofa: ['#fffdf6', '#fffdf6', '#d9573f'], slipper: ['#4f9aa8', '#e9c48f', '#38798a'], cake: ['#c07f60', '#fff3dc', '#985a42'], plant: ['#6aa957', '#7b4a2a', '#4a8646'], paper: ['#fffdf6', '#fffdf6', '#e6ded6'], pillow: ['#fffdf6', '#f2b6c4', '#fffdf6'],
  beanbag: ['#fffdf6', '#fffdf6', '#9cc23c'], chair: ['#e9c48f', '#e9c48f', '#4f86d8'], trash: ['#fff8e8', '#f3cf3c', '#d9573f'], flour: ['#fffdf6', '#fffdf6', '#fffdf6'], shoe: ['#9c4a24', '#e9c48f', '#6d3017'], bear: ['#fffdf6', '#dda04a', '#fffdf6'] };
export const chewColors = c => (Array.isArray(c) && c.length ? c : CHEW[c] || (c ? [c] : ['#fff3dc', '#fff3dc', '#e8b98a']));
