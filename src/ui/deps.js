// 其他模組的唯一入口（引擎、連線、聲音、美術）
export { Game } from '../engine/engine.js'
export { hostRoom, joinRoom, lastRoom, normalizeCode } from '../net/net.js'
export { createVoice } from '../audio/voice.js'
export { sound } from '../audio/sound.js'
export { drawRoom, floorPos, drawObject, drawDog, drawDogFace, drawCat, drawCatFace, drawIcon, iconSVG, drawDogArm, drawOwnerHand, drawOwnerFeet, drawDoor, drawDoorScene, drawBehindDoor, drawCatMess, drawWindow, drawCeremony, drawLogo, drawDogRear, dogRearTail } from '../art/index.js'
export * as ART from '../art/index.js'   // 還在加的新圖：用 ART['名字'] 先判斷有沒有
