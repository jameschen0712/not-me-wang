// 驗證 QR：印出矩陣給 test/ui_qr.py 解碼
import { qr } from '../src/ui/qr.js'
console.log(JSON.stringify(process.argv.slice(2).map(s => qr(s).map(r => r.map(d => d ? 1 : 0).join('')))))
