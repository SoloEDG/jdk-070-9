import type {Facing, Lane, Pose} from '../../../shared/document'
import {depot} from '../../band/model/map'
import {feel, markerOn, markers, mirror, type Pattern} from '../model/layout'

export interface AmbiguityGroup {
  signature: string
  occurrences: {
    markerId: string
    column: number
    lane: Lane
    facing: Facing
    felt: Pattern
    laid: Pattern
    mirrored: boolean
    roles: string[]
  }[]
}

/**
 * 回看标记首次出现的歧义：按“身体手感”分组，找出同一局部纹路指向不同物理格的情形。
 * 同一物理纹路在不同朝向下的镜像也会被识别出来（跨缝后左右颠倒）。
 */
export function ambiguityGroups(): AmbiguityGroup[] {
  const groups = new Map<string, AmbiguityGroup['occurrences']>()
  for (const marker of markers) {
    for (const facing of [1, -1] as Facing[]) {
      const reading = feel(marker.column, marker.lane, facing)
      const signature = reading.felt.join('')
      const list = groups.get(signature) ?? []
      list.push({
        markerId: marker.id,
        column: marker.column,
        lane: marker.lane,
        facing,
        felt: reading.felt,
        laid: marker.dots,
        mirrored: reading.mirrored,
        roles: marker.roles,
      })
      groups.set(signature, list)
    }
  }
  return [...groups.entries()]
    .map(([signature, occurrences]) => ({signature, occurrences}))
    .filter(group => {
      const physical = new Set(group.occurrences.map(o => `${o.column}:${o.lane}`))
      return physical.size > 1
    })
    .sort((a, b) => a.signature.localeCompare(b.signature))
}

/** 首次出现歧义的格（按环带行进顺序 col11 → 跨缝 → col0 …）。 */
export function firstAmbiguity(): AmbiguityGroup | null {
  const groups = ambiguityGroups()
  if (!groups.length) return null
  const order = (column: number) => (column >= depot.column ? column - depot.column : column + 12 - depot.column)
  return groups
    .map(group => ({group, first: Math.min(...group.occurrences.map(o => order(o.column)))}))
    .sort((a, b) => a.first - b.first)[0].group
}

/** 双点歧义：接缝格与换道格同纹（含跨缝镜像）。 */
export function seamTurnAmbiguity() {
  return ambiguityGroups().find(g => g.signature === 'LR' || g.signature === 'RL') ?? null
}

/** 验证镜像关系：同一物理纹路翻面后手感左右互换。 */
export function mirrorPairs() {
  return markers.map(marker => {
    const front = feel(marker.column, marker.lane, 1)
    const back = feel(marker.column, marker.lane, -1)
    return {
      marker,
      front: front.felt,
      back: back.felt,
      consistent: mirror(front.felt).join('') === back.felt.join(''),
    }
  })
}

export function describeCell(column: number, lane: Lane) {
  const marker = markerOn(column, lane)
  if (!marker) return '光面格'
  return marker.notes.join('；')
}
