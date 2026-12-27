# 不是我汪：開發合約

狗趁主人不在咬壞東西；主人回家替每樣壞掉的東西找兇手。被說中任何一件的狗，這局點心全部歸主人。
賣點是**審問**與**真相回放**。拆家、學狗叫只是配料。

## 共同規定
- 純前端 ES module，不用框架。`npm run build`（esbuild）把 `src/main.js` 打包成根目錄 `app.js`。
- 全部介面繁體中文（台灣用語）。**整個遊戲不准用 emoji**，圖示一律自己畫（SVG／canvas）。
- 不從 CDN 載入任何東西；外部套件放 `vendor/` 或由 esbuild 打包。
- 手機直向為第一優先（最小 360×640），電腦橫向也要好看。觸控目標至少 44px。支援 iOS Safari（安全區、100dvh、不要被雙擊放大）。
- 畫面同一時間只給一句提示。不出現開發術語。
- 沒有打狗的動作或音效。處罰只有戴羞恥圈、沒收點心。
- 只改自己負責的檔案；要別人的檔案改，寫在回報裡。**不要自己 git commit／push**，由負責人統一做。
- 不要為了通過測試而改測試；數字要改請改 `src/data.js` 並在回報寫原因（只有負責人和引擎可以改 data.js）。

## 規則（定案）
1. 六樣東西，誰先咬到第 1 級就算誰的（claimed）。未滿 1 級離開，進度清零、東西恢復自由。
2. 1／2／3 級值 1／2／3 塊點心。隨時停手；停手後可以再回來咬自己的，或咬下一樣。
3. 升級當下依機率沾上碎屑（白／褐）。身上有碎屑時碰到別隻狗，全部轉給對方（冷卻 3 秒，避免彈回）。
4. 開麥的人出聲 → 變成自己的狗叫。主人聽得出是誰，聽不出在哪個房間。沒開麥的狗平均 20 秒會自己忍不住叫一聲。
5. 主人每局看 1 次監視器：選房間 → 紅燈 0.7 秒 → 直播 3 秒，並存一張照片。那間房裡的狗只要沒在移動也沒在咬，就會坐好裝乖。
6. 貓會弄壞最多「7 − 玩家人數」樣沒人佔的東西（1～2 級）。
7. 審問 75 秒，主人問 3 次「這是誰咬的？」。每次：4 秒反應（所有狗同時叫、選人指、壓尾巴；指誰先保密）→ 3 秒揭曉（同時亮出來）。
   真兇的尾巴力道是 1.8 倍；戴羞恥圈的狗尾巴不晃。
8. 判決：主人把每樣壞掉的東西配給一隻狗或貓，每隻狗最多 2 件；沒選的算貓。
   狗只要被說中一件，這局點心全部歸主人；沒有就全部留著。被說中的狗下一局戴羞恥圈。
9. 播放真相，公布誰出賣了誰（問話時指了真兇＝出賣）。每人當過一次主人後，點心最多的人贏。

兩種玩法（mode）：
- `full` 完整版：leave → mischief 60s → keys 8s → interrogate → verdict → truth → score
- `quick` 只玩審問：leave → pick 15s → keys 8s → interrogate → verdict → truth → score
  pick：點東西＝咬一級（每次 1.6 秒，期間不能點別的），先搶先贏。keys：點一隻狗＝把碎屑蹭給牠。沒有監視器與動靜。

## 架構
房主的瀏覽器跑引擎（權威）。其他人只送 input、收「給自己看的」view。單人試玩 = 房主＋電腦玩家。

```
src/data.js            常數（負責人）
src/engine/engine.js   規則引擎，純 JS，不碰 DOM／時間／Math.random（用傳入的 seed）
src/engine/bots.js     電腦玩家（狗與主人）
src/net/net.js         PeerJS 開房／加入／重連
src/audio/voice.js     麥克風 → 狗叫事件
src/audio/sound.js     合成音效、狗叫、配樂
src/art/*.js           所有圖（canvas 2D）
src/ui/*.js, src/main.js, index.html, style.css   畫面與流程
```

### 引擎 API
```js
import { Game } from './engine/engine.js'
const g = new Game({ mode:'full'|'quick', seed:123, players:[{id,name,dog,bot:false,mic:false}], firstOwner:id? })
g.input(playerId, msg)      // 不合法的輸入一律安靜忽略，絕不丟例外
g.tick(dtSeconds)           // 固定用 1/30 秒累積；一次傳大 dt 也要正確
g.viewFor(playerId)         // 可 JSON 序列化的 view（下述），不能洩漏該玩家不該知道的事
g.drainEvents(playerId)     // 給該玩家的一次性事件陣列（音效、提示），取完清空
g.setConnected(playerId, bool); g.setBot(playerId, bool); g.setMic(playerId,bool)
g.done                      // 整場結束
```
電腦玩家由引擎在 tick 裡呼叫 bots.js 產生 input（看到的資訊只能是 viewFor(該玩家)）。斷線超過 10 秒的玩家由電腦代打，回來就交還。

### input（全部 `{t, ...}`）
| t | 欄位 | 階段／誰 |
|---|---|---|
| move | x,y ∈ [-1,1] 方向向量（持續生效到下一個 move） | mischief、keys／狗 |
| bite | on:boolean | mischief／狗 |
| pick | objId | pick／狗 |
| rub | target:pid | quick 的 keys／狗 |
| bark | loud 0..1, pitch 0..1（0.5=自己正常音高）, dur 秒 | 任何時候／狗 |
| cam | room 0..2 | mischief／主人 |
| ask | objId | interrogate／主人 |
| point | target: pid 或 'cat' | 問話反應期／狗 |
| tail | v ∈ [-1,1]（0＝壓在正中間）約每秒 10 次 | 問話反應期／狗 |
| assign | objId, to: pid／'cat'／null | interrogate、verdict／主人 |
| submit | | interrogate（提早結束審問進判決）、verdict（送出）／主人 |
| ready | | truth、score／所有人（真人都 ready 就提早往下） |

### view
```js
{
  phase:'leave|mischief|pick|keys|interrogate|verdict|truth|score|final', mode,
  left: 秒, total: 秒,          // 這個階段剩多久／總長
  round: 1, rounds: 4, ownerId,
  me: { id, role:'owner'|'dog' },
  players: [{ id, name, dog, bot, on, score, cone, ready }],   // 順序固定
  // 狗在 mischief / keys(full)：
  house: { dogs:[{id,room,x,y,dir:1|-1,act:'idle|walk|bite|sit',crumbs:['white'],barkAt}], cat:{room,x,y,dir,act:'walk|sit|swipe'},
           objects:[{id,owner:pid|'cat'|null,level,prog:0..1}], cam:{room,state:'warn'|'on'}|null },
  // 主人在 mischief / keys(full)：沒有 house
  office: { feed:[{at:秒,kind:'noise',room}|{at,kind:'bark',id}], looks, cam:{room,state}|null, live:{ room, dogs,cat,objects }|null（on 時才有，只含那間房）, photo:{room,at,dogs:[{id,x,y,act}],cat,objects}|null },
  // 狗在 pick / keys(quick)：
  pick: { objects:[{id,owner,level}], busy:{objId,left}|null, dogs:[{id,crumbs}] },
  // 主人在 pick：waiting:{ hint } 即可
  // interrogate / verdict（所有人）：
  court: {
    objects:[{id,level}],                       // 壞掉的東西
    dogs:[{id,crumbs,cone,barkAt,loud,pitch,tail:-1..1,point:pid|'cat'|null,pointed:boolean}],  // 反應期別人的 point 為 null、只給 pointed
    asksLeft, ask:{objId,stage:'react'|'reveal',left}|null,
    log:[{objId,points:{pid:target},tails:{pid:0..1 平均晃動}}],
    feed, photo,                                 // 跟 office 一樣，所有人都看得到
    assign:{objId:to}                            // 即時顯示主人目前的選擇
  },
  mine: ['sofa'],            // 只有狗看得到：自己咬的
  truthMap: {sofa:pid},      // 只有狗看得到（牠們都在現場）
  tailForce: 1|1.8|0,        // 問話反應期，只給自己
  // truth：
  truth: { items:[{objId,level,culprit:pid|'cat',accused:pid|'cat',hit:boolean,clip:{room,frames:[{dogs:[{id,x,y,dir,act}],cat}],fps:10}|null}],
           betrayals:[{from,to,objId}], results:[{id,treats,caught,gain}], ownerGain },
  // score / final：
  score: { rows:[{id,before,gain,after}], winnerIds（final 才有） , awards:[{id,title,why}]（final 才有，3 個好笑的獎） }
}
```
尾巴的物理在玩家自己的裝置上跑（才不會延遲），力道用 `tailForce`，只回報位置。

### events（drainEvents）
`{e:'bark',id,loud,pitch,dur,room?}`（主人在 mischief 拿不到 room）、`{e:'noise',room}`、`{e:'chew',objId}`、`{e:'level',objId,level,id}`、`{e:'rub',from,to}`、`{e:'camWarn',room}`、`{e:'camOn',room}`、`{e:'catBreak',objId}`、`{e:'ask',objId}`、`{e:'reveal'}`、`{e:'phase',phase}`、`{e:'taken',objId}`。主人在 mischief 只會拿到 bark（無 room）、noise、cam*、phase。

### net API
```js
import { hostRoom, joinRoom } from './net/net.js'
const h = await hostRoom({ onJoin(pid,{name}), onLeave(pid), onMsg(pid,msg) })  // h.code（4 碼英數，去掉易混淆字）
h.send(pid,msg); h.broadcast(msg); h.close()
const c = await joinRoom(code,{ name, token, onMsg(msg), onState('open'|'retry'|'lost') })  // c.send(msg); c.close()
```
token 存 sessionStorage，重連後拿回同一個 pid。訊息都是 JSON 物件。網址參數 `?peer=host:port` 用自訂 PeerServer（測試用）。

### audio API
```js
import { createVoice } from './audio/voice.js'
const v = await createVoice({ onBark({loud,pitch,dur}), onLevel(0..1) })   // 失敗丟 {code:'denied'|'none'|'unsupported'}
v.stop(); v.setMuted(bool)
import { sound } from './audio/sound.js'
sound.unlock(); sound.play(name,opts); sound.bark(dogId,{loud,pitch,dur,pan}); sound.music(name|null); sound.setVolume({sfx,music})
```
聲音永遠不離開裝置，只送 loud/pitch/dur。

### art API（全部畫在傳入的 CanvasRenderingContext2D，t 為秒，用來做動畫）
```js
import { drawRoom, drawObject, drawDog, drawDogFace, drawCat, drawIcon } from './art/index.js'
drawRoom(ctx, roomIndex, w, h, {t, dim})                    // 背景房間，地板占下方約 45%
floorPos(roomIndex, x, y, w, h) -> {px, py, scale}          // 遊戲座標 → 像素；y 越大越靠前越大
drawObject(ctx, objId, level 0..3, px, py, scale, {t, shake})
drawDog(ctx, dogId, px, py, scale, {t, act:'idle|walk|bite|sit|sleep', dir, crumbs, cone, bark:0..1})       // 側面全身
drawDogFace(ctx, dogId, cx, cy, size, {t, mood:'innocent|sad|angry|away|bark|shock|smug|sleep', bark:0..1, crumbs, cone, tail:-1..1, tailAmp, pointDir, look:{x,y}})  // 審問用正面半身，尾巴從背後露出
drawCat(ctx, px, py, scale, {t, act, dir}); drawCatFace(ctx, cx, cy, size, {t})
drawIcon(ctx, name, x, y, size, color) ； iconSVG(name,color) -> svg 字串
```
