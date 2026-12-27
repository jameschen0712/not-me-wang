// 畫面要的音效名稱 → 聲音模組的名稱；聲音壞掉不能影響遊戲
import { sound } from './deps.js'
// 坐在一起時，偷咬東西的手機不能出聲（主人聽得出是哪支手機在響）：只放大家手機都會響的聲音，其餘改成震動
const PUBLIC = new Set(['shout', 'camwarn', 'camon', 'keys', 'door', 'ownerSigh', 'knock', 'tick', 'bell'])
const BUZZ = { chew: 14, level: [45, 40, 70], deny: [25, 50, 25], rub: [30, 30, 30], shoutHeard: [90, 50, 90] }
let secret = () => false, buzz = () => {}
export function setSecret(when, vibrate) { secret = when; buzz = vibrate }
export const log = []   // 只有自動測試會開（log.on = true）
export function sfx(name, o) { const mum = secret() && !PUBLIC.has(name); if (log.on) log.push([name, !mum]); if (mum) { if (BUZZ[name]) buzz(BUZZ[name]); return } try { sound.play(name, o) } catch { /* 沒聲音也要能玩 */ } }
export function tailSound(v) { try { sound.tail && sound.tail(v) } catch { /* 同上 */ } }
// 按住叫：按下就出聲，回傳 { set(音高), end() → 叫了幾秒 }
export function holdBark(dog, o) { try { return sound.hold(dog, o) } catch { return null } }
export function barkSound(dog, o) { try { sound.bark(dog, o) } catch { /* 同上 */ } }
export function music(name, o) { try { sound.music(name, o) } catch { /* 同上 */ } }
export function unlock() { try { sound.unlock() } catch { /* 同上 */ } }
export function volume(v) { try { sound.setVolume(v) } catch { /* 同上 */ } }
