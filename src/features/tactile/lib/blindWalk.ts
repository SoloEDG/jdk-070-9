import type {Move, Pose, RouteStep} from '../../../shared/document'
import {boxes, budget, columns, depot, gates} from '../../band/model/map'
import {blocked} from '../../gates/lib/canCross'
import {deliver} from '../../mail/lib/deliver'
import {propose} from '../../walk/lib/step'
import {feel, markerOn, type DotSlot, type Felt} from '../model/layout'
import {decode, type Guide, type TripMemory} from './rulebook'

export interface Mud {
  /** 被泥盖住的凸点：column:lane:slot。盖住处不能完整读取。 */
  covered: Set<string>
}

export const mudKey = (column: number, lane: number, slot: DotSlot) => `${column}:${lane}:${slot}`

export function feelWithMud(pose: Pose, mud: Mud): Felt {
  const raw = feel(pose.column, pose.lane, pose.facing)
  if (!raw.markerId) return raw
  const marker = markerOn(pose.column, pose.lane)!
  const remainingPhysical = marker.dots.filter(slot => !mud.covered.has(mudKey(pose.column, pose.lane, slot)))
  const partial = remainingPhysical.length < marker.dots.length
  const mirrored = pose.facing === -1
  const felt = (partial ? remainingPhysical : marker.dots).map(slot =>
    mirrored ? ((slot === 'L' ? 'R' : 'L') as DotSlot) : slot,
  )
  return {markerId: raw.markerId, felt, laid: raw.laid, mirrored}
}

export interface BlindFrame {
  index: number
  pose: Pose
  felt: Felt
  partial: boolean
  guide: Guide | null
  move: Move | null
  step: RouteStep | null
  memory: TripMemory
  delivered: string[]
}

export interface BlindResult {
  frames: BlindFrame[]
  status: 'complete' | 'mud-halt' | 'blocked' | 'exhausted' | 'lost'
  reason: string
  delivered: string[]
  spent: number
}

/**
 * 盲走：邮差只依据脚下凸点（每步至多两颗）与行程记忆行动，不读地图。
 * 泥盖纪律：双点格缺一点即视为“不能完整读取”，停下等待清泥，绝不靠猜换道或猜接缝。
 * 单点格（邮筒/风闸）失去凸点时按光面直行；风闸另有相邻孪生预警兜底。
 */
export function blindWalk(mud: Mud = {covered: new Set()}, maxSteps = budget): BlindResult {
  let pose: Pose = {...depot}
  let delivered: string[] = []
  const memory: TripMemory = {seamCount: 0, turnCount: 0, justMailed: false, seamEcho: false}
  const frames: BlindFrame[] = []
  let echoPending = false

  for (let index = 0; index < maxSteps; index++) {
    memory.seamEcho = echoPending
    echoPending = false
    const feltNow = feelWithMud(pose, mud)
    const marker = markerOn(pose.column, pose.lane)
    const partial = !!marker && feltNow.felt.length < marker.dots.length
    const guide = decode(feltNow, pose, delivered, memory)

    if (partial && marker.dots.length === 2) {
      frames.push({index, pose, felt:feltNow, partial:true, guide:null, move:null, step:null, memory:{...memory}, delivered})
      return {
        frames, status:'mud-halt',
        reason:`${String(pose.column + 1).padStart(2,'0')} 区双点格被泥盖住一颗，纹路不能完整读取，按纪律停步等待清泥`,
        delivered, spent: index,
      }
    }

    const move = guide.move
    if (!move) {
      frames.push({index, pose, felt:feltNow, partial, guide, move:null, step:null, memory:{...memory}, delivered})
      return {frames, status:'lost', reason:'手册未给出可执行动作', delivered, spent:index}
    }

    const proposal = propose(pose, move, columns)
    const obstruction = proposal.message || blocked(gates, pose, proposal.to, delivered)
    const mailing = move === 'mail'
      ? deliver(boxes, pose, delivered)
      : {delivered, message:''}
    const to = obstruction ? pose : proposal.to
    const step: RouteStep = {
      from: pose, to, action: move,
      seam: proposal.seam && !obstruction,
      message: obstruction || mailing.message,
      delivered: mailing.delivered, spent: index + 1,
    }
    frames.push({index, pose, felt:feltNow, partial, guide, move, step, memory:{...memory}, delivered})

    if (obstruction) {
      return {frames, status:'blocked', reason:obstruction, delivered, spent:index + 1}
    }
    pose = to
    delivered = mailing.delivered
    memory.justMailed = move === 'mail'
    if (step.seam) {
      memory.seamCount += 1
      echoPending = true
    }
    if (move === 'left') memory.turnCount += 1
    if (delivered.length === boxes.length) {
      return {frames, status:'complete', reason:'三封信全部送达', delivered, spent:index + 1}
    }
  }
  return {frames, status:'exhausted', reason:`${maxSteps} 步内未完成三站`, delivered, spent:maxSteps}
}
