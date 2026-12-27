// 畫面要的音效名稱 → 聲音模組的名稱；聲音壞掉不能影響遊戲
import { sound } from './deps.js'
export function sfx(name, o) { try { sound.play(name, o) } catch { /* 沒聲音也要能玩 */ } }
export function tailSound(v) { try { sound.tail && sound.tail(v) } catch { /* 同上 */ } }
export function barkSound(dog, o) { try { sound.bark(dog, o) } catch { /* 同上 */ } }
export function music(name, o) { try { sound.music(name, o) } catch { /* 同上 */ } }
export function unlock() { try { sound.unlock() } catch { /* 同上 */ } }
export function volume(v) { try { sound.setVolume(v) } catch { /* 同上 */ } }
