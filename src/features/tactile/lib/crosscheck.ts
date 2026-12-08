import type {Move, Pose} from '../../../shared/document'
import {depot} from '../../band/model/map'
import {propose} from '../../walk/lib/step'
import {feel, type Felt} from '../model/layout'

/** BFS 验证过的两条完整三站路线：16 步主路线与 18 步稳妥绕行。 */
export const routeOne: Move[] = [
  'forward','forward','forward','forward','mail',
  'forward','forward','forward','left','mail',
  'forward','forward','left','forward','forward','mail',
]

export const routeTwo: Move[] = [
  'forward','forward','forward','forward','forward','back','mail',
  'forward','forward','forward','left','mail',
  'forward','forward','left','forward','forward','mail',
]

export interface FeltStep {
  index: number
  move: Move
  from: Pose
  to: Pose
  seam: boolean
  felt: Felt
}

/** 沿给定动作序列重放，记录每一步落脚（from）时邮差身体读到的手感。 */
export function feltStream(moves: Move[]): FeltStep[] {
  let pose: Pose = {...depot}
  return moves.map((move, i) => {
    const reading = feel(pose.column, pose.lane, pose.facing)
    const proposal = propose(pose, move, 12)
    const step: FeltStep = {
      index: i + 1, move,
      from: {...pose}, to: proposal.to, seam: proposal.seam, felt: reading,
    }
    pose = proposal.to
    return step
  })
}

export interface CrossCheck {
  one: FeltStep[]
  two: FeltStep[]
  sharedPrefix: number
  seamIndex: number
  split: {
    index: number
    one: FeltStep
    two: FeltStep
    reason: string
  }
}

/**
 * 双路线核对：两条路线前半程手感完全相同，接缝之后必须分开。
 * 共享段以“身体手感 + 动作”逐拍比较；分歧点给出物理车道与手册上下文差异。
 */
export function crossCheck(): CrossCheck {
  const one = feltStream(routeOne)
  const two = feltStream(routeTwo)
  let sharedPrefix = 0
  const limit = Math.min(one.length, two.length)
  while (
    sharedPrefix < limit &&
    one[sharedPrefix].felt.felt.join('') === two[sharedPrefix].felt.felt.join('') &&
    one[sharedPrefix].move === two[sharedPrefix].move
  ) {
    sharedPrefix += 1
  }
  const seamIndex = one.findIndex(s => s.seam) + 1
  const at = sharedPrefix
  const reason =
    `主路线在第 ${at + 1} 步于 ${String(one[at].from.column + 1).padStart(2,'0')} 区直行投 A；` +
    `绕行多走一格再后退返回同一邮筒。两条路此前 ${at} 拍凸点手感逐拍相同，` +
    `接缝（第 ${seamIndex} 步）之后邮差依据行程记忆选择不同拍序，物理车道序列自此分开。`
  return {
    one, two, sharedPrefix, seamIndex,
    split: {index: at + 1, one: one[at], two: two[at], reason},
  }
}
