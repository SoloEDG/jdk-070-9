import type {Facing, Lane} from '../../../shared/document'
import {boxes, columns, gates} from '../../band/model/map'

/** 凸点槽位：每格最多两个可压凸点，以世界左右编号；邮差身体读取时再做翻转。 */
export type DotSlot = 'L' | 'R'
export type Pattern = readonly DotSlot[]
export type MarkerRole = 'seam' | 'gate' | 'turn' | 'box'

/** 单颗凸点的铺设记录。同一格可由不同用途各铺一颗，合并后仍不超过两颗。 */
export interface StudPlacement {
  id: string
  column: number
  lane: Lane
  slot: DotSlot
  role: MarkerRole
  note: string
}

/** 物理标记：铺在环带有限的 12 区 × 3 车道边界格上，每格至多两个凸点。 */
export interface Marker {
  id: string
  column: number
  lane: Lane
  dots: Pattern
  roles: MarkerRole[]
  notes: string[]
}

export interface Felt {
  markerId: string | null
  /** 邮差身体坐标下实际压到的槽位（翻面前后可能与物理槽位左右颠倒）。 */
  felt: Pattern
  /** 该格铺设的物理槽位。 */
  laid: Pattern
  mirrored: boolean
}

export const PATTERN_NAME: Record<string, string> = {
  L: '身体左点 · L',
  R: '身体右点 · R',
  LR: '双点 · LR',
}

export function patternName(dots: Pattern): string {
  const key = [...dots].sort().join('')
  return key ? PATTERN_NAME[key] ?? key : '光面 · 无点'
}

/**
 * 凸点铺设记录。语义全部定义在“邮差身体坐标”上，再按该格被读取时的朝向反推物理槽位：
 * 主路线跨缝后全程 facing=-1，此时物理 R 点被身体读成左点、物理 L 点被读成右点。
 *
 * 身体手感约定（每步至多两颗）：
 * - 光面：直行
 * - 身体左点 L：邮筒投信
 * - 身体右点 R：单向风闸预警
 * - 双点 LR：接缝预警/回响，或左转换道（同纹，靠行程记忆消歧）
 *
 * 关键点位跨相邻格冗余：接缝前后各一份双点；两道风闸各有两颗单点互为孪生。
 */
export const placements: StudPlacement[] = [
  // 接缝预警：跨缝前 col12（facing=1 读）与跨缝后 col01（facing=-1 读），双点镜像后仍是双点。
  {id:'S1L', column:11, lane:1, slot:'L', role:'seam', note:'接缝预警 · 跨缝前最后一格'},
  {id:'S1R', column:11, lane:1, slot:'R', role:'seam', note:'接缝预警 · 跨缝前最后一格'},
  {id:'S2L', column:0, lane:-1, slot:'L', role:'seam', note:'接缝回响 · 跨缝后第一格'},
  {id:'S2R', column:0, lane:-1, slot:'R', role:'seam', note:'接缝回响 · 跨缝后第一格'},
  // 风闸 G1 孪生预警：col02 与 col04 外侧各一颗；facing=-1 下要读成身体右点，铺物理 L。
  {id:'G1a', column:1, lane:-1, slot:'L', role:'gate', note:'风闸 G1 预警 · 两格外'},
  {id:'G1b', column:3, lane:-1, slot:'L', role:'gate', note:'风闸 G1 预警 · 贴闸格'},
  // A 筒投信点：facing=-1 下要读成身体左点，铺物理 R。
  {id:'MA', column:2, lane:-1, slot:'R', role:'box', note:'A 风屋投信点'},
  // 第一次左转换道：双点冗余，缺一点仍可识别。
  {id:'T1L', column:5, lane:-1, slot:'L', role:'turn', note:'左转换道提示（外侧→中央）'},
  {id:'T1R', column:5, lane:-1, slot:'R', role:'turn', note:'左转换道提示（外侧→中央）'},
  // B 筒投信点（中央）：物理 R → 身体左点。
  {id:'MB', column:5, lane:0, slot:'R', role:'box', note:'B 灯塔投信点'},
  // 风闸 G2 孪生预警：col07 中央 与 col08 内侧；facing=-1 下铺物理 L 读成身体右点。
  {id:'G2a', column:6, lane:0, slot:'L', role:'gate', note:'风闸 G2 预警 · 两格外'},
  {id:'G2b', column:7, lane:1, slot:'L', role:'gate', note:'风闸 G2 预警 · 贴闸格'},
  // 第二次左转换道：双点冗余。
  {id:'T2L', column:7, lane:0, slot:'L', role:'turn', note:'左转换道提示（中央→内侧）'},
  {id:'T2R', column:7, lane:0, slot:'R', role:'turn', note:'左转换道提示（中央→内侧）'},
  // C 筒投信点（内侧）：物理 R → 身体左点。
  {id:'MC', column:9, lane:1, slot:'R', role:'box', note:'C 礁站投信点'},
]

function buildMarkers(): Marker[] {
  const merged = new Map<string, Marker>()
  for (const p of placements) {
    const key = `${p.column}:${p.lane}`
    const existing = merged.get(key)
    if (existing) {
      if (existing.dots.includes(p.slot)) throw new Error(`格 ${key} 槽位 ${p.slot} 重复铺设`)
      if (existing.dots.length >= 2) throw new Error(`格 ${key} 超过两个凸点`)
      existing.dots = [...existing.dots, p.slot].sort() as Pattern
      if (!existing.roles.includes(p.role)) existing.roles.push(p.role)
      if (!existing.notes.includes(p.note)) existing.notes.push(p.note)
    } else {
      merged.set(key, {
        id: key,
        column: p.column,
        lane: p.lane,
        dots: [p.slot],
        roles: [p.role],
        notes: [p.note],
      })
    }
  }
  return [...merged.values()].sort((a, b) => a.column - b.column || a.lane - b.lane)
}

export const markers: Marker[] = buildMarkers()
export const studCount = placements.length
export const markerCount = markers.length

const markerAt = new Map<string, Marker>(markers.map(m => [`${m.column}:${m.lane}`, m]))

export function markerOn(column: number, lane: Lane): Marker | undefined {
  return markerAt.get(`${column}:${lane}`)
}

/**
 * 身体坐标读取：凸点物理槽位固定在格上，但邮差翻面（facing=-1）后左右触感颠倒。
 * facing=1 时身体左=世界左；facing=-1 时身体左=世界右。
 */
export function feel(column: number, lane: Lane, facing: Facing): Felt {
  const marker = markerOn(column, lane)
  if (!marker) return {markerId: null, felt: [], laid: [], mirrored: false}
  const mirrored = facing === -1
  const felt = mirrored
    ? marker.dots.map(slot => (slot === 'L' ? 'R' : 'L') as DotSlot)
    : [...marker.dots]
  return {markerId: marker.id, felt, laid: marker.dots, mirrored}
}

/** 同一物理纹路在两种朝向下的手感。 */
export function mirror(dots: Pattern): Pattern {
  return dots.map(slot => (slot === 'L' ? 'R' : 'L') as DotSlot)
}

export {columns, boxes, gates}
