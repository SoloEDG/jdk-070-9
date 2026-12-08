import {blindWalk, mudKey, type BlindResult, type Mud} from './blindWalk'

export interface MudTrial {
  id: string
  title: string
  description: string
  mud: Mud
  expect: 'complete' | 'mud-halt'
}

/**
 * 泥盖试验矩阵：
 * - 风险预警（风闸）均为跨两格的孪生单点，盖住一颗仍有一颗完整可读，路线应继续完成。
 * - 双点格（接缝预警/换道提示）缺一点即不能完整读取，必须停步，禁止凭残纹猜方向。
 */
export const mudTrials: MudTrial[] = [
  {
    id:'clean', title:'无泥基准',
    description:'全部凸点完好，盲走应在预算内完成三站。',
    mud:{covered:new Set()}, expect:'complete',
  },
  {
    id:'g1-mud', title:'G1 贴闸预警被泥盖',
    description:'col04 外侧预警点失效，但 col02 外侧还有一颗孪生预警，纹路兜底。',
    mud:{covered:new Set([mudKey(3, -1, 'L')])}, expect:'complete',
  },
  {
    id:'g2-mud', title:'G2 远距预警被泥盖',
    description:'col07 中央预警点失效，col08 内侧贴闸格的孪生点仍完整。',
    mud:{covered:new Set([mudKey(6, 0, 'L')])}, expect:'complete',
  },
  {
    id:'turn1-mud', title:'第一次换道双点缺一',
    description:'col06 外侧换道双点被泥盖住一颗，纹路不能完整读取，邮差停步而非猜测换道。',
    mud:{covered:new Set([mudKey(5, -1, 'L')])}, expect:'mud-halt',
  },
  {
    id:'seam-mud', title:'接缝双点缺一',
    description:'跨缝前 col12 双点缺一，停步等待清泥，避免在翻面颠倒时误判左右。',
    mud:{covered:new Set([mudKey(11, 1, 'R')])}, expect:'mud-halt',
  },
]

export function runMudTrials() {
  return mudTrials.map(trial => {
    const result: BlindResult = blindWalk({covered:new Set(trial.mud.covered)})
    return {
      trial,
      result,
      pass: result.status === trial.expect,
    }
  })
}
