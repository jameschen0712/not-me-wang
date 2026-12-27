# 不是我汪

狗狗咬壞家裡，主人回來抓兇手，狗只會汪汪叫。3～6 人，每人一支手機，打開網頁就能玩。

玩：https://jameschen0712.github.io/not-me-wang/

## 怎麼玩
1. 主人出門，狗咬東西。咬得越爛，點心越多。
2. 主人回來問「這是誰咬的？」。狗要壓住尾巴、大聲叫、指別人。
3. 主人把每樣東西判給一隻狗或貓。說中的點心歸主人；主人信了你指的 +1，被你騙到 +2。
4. 看真相影片。每個人輪流當一次主人。

## 開發
```
npm install
npm test          # 規則、連線、聲音測試
npm run build     # src/ 打包成 app.js，並更新 index.html 的版本號
npm run dev       # 本機網頁加連線伺服器
node tools/sim.mjs 250 both   # 用電腦玩家模擬平衡
```
- 規則：`docs/SPEC2.md`（較新）、`docs/SPEC.md`
- 數值：`src/data.js`；規則引擎：`src/engine/`；連線：`src/net/`；聲音：`src/audio/`；畫圖：`src/art/`；畫面：`src/ui/`
- 沒有後端。房主的瀏覽器跑規則，用 PeerJS 公用伺服器配對後直接連線。
- 訊息格式改到新舊不相容時，把 `src/net/protocol.js` 的 `PROTO` 加 1。
