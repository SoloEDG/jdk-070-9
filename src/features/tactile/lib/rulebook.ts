import type {Move, Pose} from '../../../shared/document'
import type {Felt} from '../model/layout'
import {patternName} from '../model/layout'

export type GuideKind = 'go' | 'mail' | 'turn' | 'hazard' | 'seam' | 'seamEcho'
export interface Guide {
  kind: GuideKind
  move: Move | null
  label: string
  detail: string
  /** 该指令是否仅由局部纹路确定；false 表示需要行程上下文消歧。 */
  ambiguous: boolean
}

export interface TripMemory {
  /** 已穿过扭转接缝的次数（本邮路为 0 或 1）。 */
  seamCount: number
  /** 已完成的左转换道次数（本邮路共 2 次）。 */
  turnCount: number
  /** 上一拍是否刚投信：用于在投信点同格复踩时恢复直行，而不是把邮筒纹再当指令。 */
  justMailed: boolean
  /** 当前格是否为跨缝后第一格（接缝回响）。 */
  seamEcho: boolean
}

/**
 * 盲读手册：输入只有身体坐标下的凸点手感与行程记忆，不读地图、不看坐标。
 *
 * 纹路约定（每步至多两颗，全部以身体左右命名，翻面颠倒由铺设层吸收）：
 * - 光面（无点）：直行一步。
 * - 身体左点 L：脚边即邮筒，投信。
 * - 身体右点 R：前方单向风闸预警，确认钥匙信已投后直行穿过。
 * - 双点 LR：接缝预警/回响，或左转换道提示——同一条局部纹路，必须用行程记忆消歧。
 *
 * 消歧纪律：双点先问“是否正要跨缝/刚跨缝”，再问“换道额度是否用完”；
 * 同一局部纹路在不同物理车道重复出现时，邮差绝不把纹路本身当作坐标。
 */
export function decode(felt: Felt, _pose: Pose, delivered: string[], memory: TripMemory): Guide {
  const key = felt.felt.join('')
  const {seamCount, turnCount, justMailed, seamEcho} = memory

  if (key === '') {
    return {kind:'go', move:'forward', label:'直行', detail:'光面格，向前一步', ambiguous:false}
  }
  if (key === 'L') {
    if (justMailed) {
      return {kind:'go', move:'forward', label:'投信点复踩 · 直行', detail:'身体左点为邮筒纹，上一拍已投信，按行程记忆恢复直行', ambiguous:true}
    }
    return {
      kind:'mail', move:'mail',
      label:`投信 · 第 ${delivered.length + 1} 站`,
      detail:`身体左点（${patternName(felt.felt)}）：脚边即邮筒，停一步投信，投信后靠记忆恢复直行`,
      ambiguous:false,
    }
  }
  if (key === 'R') {
    return {
      kind:'hazard', move:'forward', label:'风闸预警 · 直行',
      detail:`身体右点（${patternName(felt.felt)}）：前方为单向风闸，仅顺标定方向、持已投信件可穿过；预警在相邻两格各铺一颗，一颗被泥盖仍有孪生纹`,
      ambiguous:false,
    }
  }
  // 双点：接缝（预警/回响） 与 换道 同纹，全部靠行程记忆区分。
  if (seamCount === 0) {
    return {
      kind:'seam', move:'forward', label:'接缝预警 · 跨步翻面',
      detail:'双点与换道纹同形；行程记忆显示尚未跨缝，判定为扭转接缝：跨过后面向与车道左右颠倒，下一格同纹是接缝回响而非新指令',
      ambiguous:true,
    }
  }
  if (seamEcho) {
    return {
      kind:'seamEcho', move:'forward', label:'接缝回响 · 直行',
      detail:'双点与换道纹同形；行程记忆显示这是跨缝后第一格回响，确认翻面完成，继续直行',
      ambiguous:true,
    }
  }
  if (turnCount < 2) {
    return {
      kind:'turn', move:'left', label:'向左换道',
      detail:`双点（${patternName(felt.felt)}）与接缝纹同形；行程记忆显示已跨缝、回响已过、已换道 ${turnCount} 次，判定为第 ${turnCount + 1} 次身体左侧换道`,
      ambiguous:true,
    }
  }
  return {kind:'go', move:'forward', label:'直行', detail:'双点但换道额度已用完，按直行处理', ambiguous:true}
}
