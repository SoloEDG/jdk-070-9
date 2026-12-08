export {
  markers, placements, markerOn, feel, mirror, patternName,
  markerCount, studCount,
  type DotSlot, type Pattern, type Marker, type Felt, type MarkerRole,
} from './model/layout'
export {decode, type Guide, type GuideKind} from './lib/rulebook'
export {blindWalk, feelWithMud, mudKey, type BlindResult, type BlindFrame, type Mud} from './lib/blindWalk'
export {runMudTrials, mudTrials, type MudTrial} from './lib/mudTrials'
export {ambiguityGroups, firstAmbiguity, seamTurnAmbiguity, mirrorPairs, describeCell} from './lib/ambiguity'
export {crossCheck, feltStream, routeOne, routeTwo, type FeltStep, type CrossCheck} from './lib/crosscheck'
export {TactilePanel} from './ui/TactilePanel'
