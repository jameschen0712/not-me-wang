// 麥克風開關。聲音不離開裝置，只把「多大聲、多高、多長」交給遊戲。
import { createVoice } from './deps.js'
export const mic = {
  status: 'off', level: 0, onbark: null, onchange: null, v: null,
  async enable() {
    if (this.status === 'on' || this.status === 'asking') return
    this._set('asking')
    try {
      const v = await createVoice({ onBark: b => this.status === 'on' && this.onbark && this.onbark(b), onLevel: l => { this.level = l } })
      if (this.status !== 'asking') { v.stop(); return }
      this.v = v; this._set('on')
    } catch (e) { this._set(e && ['denied', 'none', 'unsupported'].includes(e.code) ? e.code : 'denied') }
  },
  disable() { if (this.v) { try { this.v.stop() } catch { /* 已停 */ } } this.v = null; this.level = 0; this._set('off') },
  toggle() { return this.status === 'on' || this.status === 'asking' ? this.disable() : this.enable() },
  mute(on) { try { this.v && this.v.setMuted(on) } catch { /* 沒關係 */ } },
  _set(s) { this.status = s; this.onchange && this.onchange(s) },
}
export const MIC_TEXT = {
  off: '麥克風關著，狗會自己亂叫', asking: '請按「允許」使用麥克風', on: '對手機出聲，狗就會叫',
  denied: '手機沒有允許麥克風，用按鈕叫也能玩', none: '找不到麥克風，用按鈕叫也能玩', unsupported: '這個瀏覽器不能收音，用按鈕叫也能玩',
}
