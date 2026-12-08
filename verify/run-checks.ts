/**
 * 触觉导航带独立核对脚本（不依赖 React / Vite）：
 *   node --experimental-strip-types verify/run-checks.ts
 *
 * 核对项：
 * 1. 凸点铺设约束：有限 12×3 边界格、每格至多两颗、每步读取不超过两颗。
 * 2. 盲走基准：无泥时按手册完成三站，动作序列与 BFS 主路线一致且在预算内。
 * 3. 风闸单向性：缺钥匙 / 逆向 / 错车道均被阻挡（复用线上 blocked 规则）。
 * 4. 泥盖试验：单点孪生纹路兜底可完成；双点残缺必须停步。
 * 5. 歧义回看：同一手感指向不同物理格，且首次歧义可定位、可由上下文消解。
 * 6. 双路核对：两条路线前半程手感完全相同，接缝之后必须分开。
 */
import {boxes, budget, depot, gates} from '../src/features/band/model/map.ts'
import {blocked} from '../src/features/gates/lib/canCross.ts'
import {markers, placements, studCount} from '../src/features/tactile/model/layout.ts'
import {blindWalk, mudKey} from '../src/features/tactile/lib/blindWalk.ts'
import {runMudTrials} from '../src/features/tactile/lib/mudTrials.ts'
import {ambiguityGroups, firstAmbiguity, mirrorPairs} from '../src/features/tactile/lib/ambiguity.ts'
import {crossCheck, routeOne, routeTwo} from '../src/features/tactile/lib/crosscheck.ts'
import type {Pose} from '../src/shared/document.ts'

let failures = 0
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures += 1
}

// 1. 铺设约束
check('所有凸点落在 12 区 × 3 车道有限格内',
  placements.every(p => p.column >= 0 && p.column < 12 && Math.abs(p.lane) <= 1))
check('每格凸点不超过两颗',
  markers.every(m => m.dots.length <= 2),
  `${studCount} 颗凸点合并为 ${markers.length} 个标记格`)
check('每步可压凸点不超过两颗（铺设层面已保证）',
  markers.every(m => m.dots.length <= 2))
const laneCoverage = new Set(markers.map(m => `${m.column}:${m.lane}`))
check('接缝两侧（11/1 与 0/-1）均有预警',
  laneCoverage.has('11:1') && laneCoverage.has('0:-1'))

// 2. 盲走基准
const baseline = blindWalk()
check('无泥盲走完成三站', baseline.status === 'complete', baseline.reason)
check('盲走用步不超过预算 18', baseline.spent <= budget, `用步 ${baseline.spent}`)
const blindMoves = baseline.frames.map(f => f.move)
check('盲走动作序列与 BFS 主路线一致',
  JSON.stringify(blindMoves) === JSON.stringify(routeOne),
  `${blindMoves.length} 拍`)
check('三站投递顺序为 A → B → C',
  JSON.stringify(baseline.delivered) === JSON.stringify(['A', 'B', 'C']))
check('盲走期间恰好跨缝一次且发生翻面',
  baseline.frames.filter(f => f.step?.seam).length === 1)
const seamFrame = baseline.frames.find(f => f.step?.seam)
check('跨缝后车道与朝向同时颠倒',
  !!seamFrame && seamFrame.step!.from.lane === -seamFrame.step!.to.lane &&
  seamFrame.step!.from.facing === -seamFrame.step!.to.facing)

// 3. 风闸单向性（G1: 3→4 外侧 facing -1，钥匙 A；G2: 7→8 内侧 facing -1，钥匙 B）
const g1 = gates[0]
const pAt = (column: number, lane: -1 | 0 | 1, facing: 1 | -1): Pose => ({column, lane, facing})
check('缺钥匙 A 时 G1 被阻挡',
  blocked(gates, pAt(g1.from, g1.lane as -1, g1.facing), pAt(g1.to, g1.lane as -1, g1.facing), []) !== '')
check('持钥匙 A 后 G1 顺行放行',
  blocked(gates, pAt(g1.from, g1.lane as -1, g1.facing), pAt(g1.to, g1.lane as -1, g1.facing), ['A']) === '')
check('G1 逆向（4→3）被阻挡',
  blocked(gates, pAt(g1.to, g1.lane as -1, g1.facing), pAt(g1.from, g1.lane as -1, g1.facing), ['A']) !== '')
check('G1 错车道被阻挡',
  blocked(gates, pAt(g1.from, 0, g1.facing), pAt(g1.to, 0, g1.facing), ['A']) !== '')
const g2 = gates[1]
check('缺钥匙 B 时 G2 被阻挡',
  blocked(gates, pAt(g2.from, g2.lane as 1, g2.facing), pAt(g2.to, g2.lane as 1, g2.facing), ['A']) !== '')
check('持 A、B 后 G2 顺行放行',
  blocked(gates, pAt(g2.from, g2.lane as 1, g2.facing), pAt(g2.to, g2.lane as 1, g2.facing), ['A', 'B']) === '')

// 4. 泥盖试验
const trials = runMudTrials()
for (const t of trials) {
  check(`泥盖试验「${t.trial.title}」`, t.pass,
    `${t.trial.expect === 'complete' ? '期望完成' : '期望停步'} / 实测 ${t.result.status}`)
}
const twinG1 = blindWalk({covered: new Set([mudKey(3, -1, 'L')])})
check('G1 单点孪生兜底：盖掉贴闸预警点仍完成', twinG1.status === 'complete', twinG1.reason)
const twinG2 = blindWalk({covered: new Set([mudKey(6, 0, 'L')])})
check('G2 单点孪生兜底：盖掉远距预警点仍完成', twinG2.status === 'complete', twinG2.reason)
const haltTurn = blindWalk({covered: new Set([mudKey(5, -1, 'L')])})
check('换道双点缺一即停步且不会走错车道',
  haltTurn.status === 'mud-halt' && haltTurn.frames.at(-1)!.move === null,
  haltTurn.reason)

// 5. 歧义回看
const groups = ambiguityGroups()
check('存在同一手感指向不同物理格的歧义组', groups.length >= 1,
  groups.map(g => g.signature).join(', '))
const first = firstAmbiguity()
check('首次歧义可定位', first !== null && first.occurrences.length >= 2)
check('双点歧义同时包含接缝格与换道格',
  (() => {
    const lr = groups.find(g => g.signature === 'LR' || g.signature === 'RL')
    if (!lr) return false
    const cells = new Set(lr.occurrences.map(o => `${o.column}:${o.lane}`))
    return cells.has('11:1') && cells.has('5:-1') && cells.has('7:0')
  })())
check('镜像规律：同一物理纹路翻面后手感左右互换',
  mirrorPairs().every(p => p.consistent))
const decodeCheck = (() => {
  // 跨缝前 col11 双点 → 接缝指令；跨缝后 col5 双点 → 换道指令（同纹不同义）
  const before = blindWalk()
  const seam = before.frames.find(f => f.pose.column === 11 && f.pose.lane === 1)
  const turn = before.frames.find(f => f.pose.column === 5 && f.pose.lane === -1)
  return !!seam && !!turn && seam.guide?.kind === 'seam' && turn.guide?.kind === 'turn'
})()
check('同一双点纹路在两处被手册解成不同指令（上下文消歧）', decodeCheck)

// 6. 双路核对
const x = crossCheck()
check('两条路线前半程手感完全相同',
  x.one.slice(0, x.sharedPrefix).every((s, i) =>
    s.felt.felt.join('') === x.two[i].felt.felt.join('') && s.move === x.two[i].move),
  `共享 ${x.sharedPrefix} 拍`)
check('共享段在接缝之后仍延续（先同手感，后分开）',
  x.sharedPrefix >= x.seamIndex, `接缝第 ${x.seamIndex} 拍，共享至第 ${x.sharedPrefix} 拍`)
check('接缝之后两条路线必须分开',
  x.one[x.sharedPrefix].move !== x.two[x.sharedPrefix].move ||
  x.one[x.sharedPrefix].to.column !== x.two[x.sharedPrefix].to.column ||
  x.one[x.sharedPrefix].to.lane !== x.two[x.sharedPrefix].to.lane,
  `第 ${x.split.index} 拍：${x.split.one.move} vs ${x.split.two.move}`)
const finishOne = x.one.at(-1)!
const finishTwo = x.two.at(-1)!
check('两条路线最终都停在 C 筒格（9 区内侧、翻面朝向）',
  finishOne.to.column === 9 && finishOne.to.lane === 1 && finishOne.to.facing === -1 &&
  finishTwo.to.column === 9 && finishTwo.to.lane === 1 && finishTwo.to.facing === -1)
check('两条路线均在预算内',
  routeOne.length <= budget && routeTwo.length <= budget,
  `${routeOne.length} 步 / ${routeTwo.length} 步`)
check('起点与邮筒配置未被触觉层改动',
  depot.column === 10 && boxes.length === 3 && gates.length === 2)

console.log(`\n${failures === 0 ? '全部核对通过' : `有 ${failures} 项失败`}`)
process.exit(failures === 0 ? 0 : 1)
