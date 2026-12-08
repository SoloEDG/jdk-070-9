import {useMemo, useState} from 'react'
import {
  ambiguityGroups, blindWalk, crossCheck, firstAmbiguity, markerCount, markers,
  mudTrials, runMudTrials, studCount, type FeltStep,
} from '../index'

const laneName = (lane: number) => ['外侧', '中央', '内侧'][lane + 1]
const cell = (column: number, lane: number) => `${String(column + 1).padStart(2, '0')}区·${laneName(lane)}`
const dot = (slot: string) => slot === 'L' ? '●' : '○'
const slotName = (slot: string) => slot === 'L' ? '左凸点' : '右凸点'

function LayoutTab() {
  return <div className="tabBody">
    <p className="lead">共铺设 {studCount} 颗可压凸点，合并为 {markerCount} 个标记格，每格不超过两颗；关键点位（接缝、两道风闸、两次换道）均跨相邻格冗余。</p>
    <table className="tactileTable">
      <thead><tr><th>格位</th><th>物理凸点</th><th>用途</th></tr></thead>
      <tbody>{markers.map(m => <tr key={m.id}>
        <td>{cell(m.column, m.lane)}</td>
        <td className="dots">{m.dots.map(dot).join(' ')}</td>
        <td>{m.notes.join('；')}</td>
      </tr>)}</tbody>
    </table>
  </div>
}

function GuideTab() {
  const [mudAt, setMudAt] = useState<string>('')
  const mud = useMemo(() => ({covered: new Set(mudAt ? [mudAt] : [])}), [mudAt])
  const result = useMemo(() => blindWalk(mud), [mud])
  const mudOptions = markers.flatMap(m => m.dots.map(s => ({
    key: `${m.column}:${m.lane}:${s}`,
    label: `${cell(m.column, m.lane)} · ${slotName(s)}`,
  })))
  return <div className="tabBody">
    <div className="toolbar">
      <label>模拟泥盖一颗凸点
        <select value={mudAt} onChange={e => setMudAt(e.target.value)}>
          <option value="">（无泥）</option>
          {mudOptions.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
      </label>
      <span className="muted legend">手感图例：● 身体左点 · ○ 身体右点 · ●○ 双点 · 光面=直行</span>
      <span className={`badge2 status-${result.status}`}>{
        {complete:'三站完成', 'mud-halt':'泥盖停步', blocked:'风闸阻挡', exhausted:'步数用尽', lost:'手册失配'}[result.status]
      }</span>
      <span className="muted">{result.reason} · 用步 {result.spent} · 已投 {result.delivered.join('') || '—'}</span>
    </div>
    <table className="tactileTable">
      <thead><tr><th>#</th><th>落脚格</th><th>身体手感</th><th>手册指令</th><th>动作</th><th>备注</th></tr></thead>
      <tbody>{result.frames.map(f => <tr key={f.index} data-halted={f.partial || undefined}>
        <td>{f.index + 1}</td>
        <td>{cell(f.pose.column, f.pose.lane)}<small>{f.pose.facing === 1 ? '出发朝向' : '翻面朝向'}{f.felt.mirrored ? ' · 左右颠倒' : ''}</small></td>
        <td className="dots">{f.felt.felt.length ? f.felt.felt.map(dot).join(' ') : '光面'}{f.partial && <b className="warn"> 残缺</b>}</td>
        <td>{f.guide?.label ?? '—'}{f.guide?.ambiguous && <small className="warn"> 靠上下文消歧</small>}</td>
        <td>{f.move ?? '停步'}</td>
        <td className="muted">{f.step?.message || f.guide?.detail || (f.guide === null ? result.reason : '')}</td>
      </tr>)}</tbody>
    </table>
  </div>
}

function MudTab() {
  const trials = useMemo(runMudTrials, [])
  return <div className="tabBody">
    <table className="tactileTable">
      <thead><tr><th>试验</th><th>泥盖情形</th><th>预期</th><th>实测</th><th>结果</th></tr></thead>
      <tbody>{trials.map(({trial, result, pass}) => <tr key={trial.id}>
        <td>{trial.title}</td>
        <td className="muted">{trial.description}</td>
        <td>{trial.expect === 'complete' ? '继续完成' : '停步清泥'}</td>
        <td className={`status-${result.status}`}>{result.status === 'complete' ? `完成（${result.spent} 步）` : `${result.status} · ${result.reason}`}</td>
        <td className={pass ? 'ok' : 'fail'}>{pass ? '通过' : '失败'}</td>
      </tr>)}</tbody>
    </table>
    <p className="lead">纪律：双点格缺一点即“不能完整读取”，必须停步；单点风险纹有孪生格兜底时，盖住一颗不影响完整读取另一格。</p>
  </div>
}

function AmbiguityTab() {
  const groups = useMemo(ambiguityGroups, [])
  const first = useMemo(firstAmbiguity, [])
  return <div className="tabBody">
    {first && <p className="lead">首次出现的歧义：手感「{first.signature.split('').map(dot).join(' ')}」出现在 {first.occurrences.length} 种格位/朝向组合上；邮差只靠“已跨缝次数、接缝回响、已换道次数、是否刚投信”的行程记忆消歧，绝不把同一条局部纹路当作物理坐标。</p>}
    {groups.map(g => <section key={g.signature} className="ambigGroup">
      <h3>手感 {g.signature.split('').map(dot).join(' ')}</h3>
      <table className="tactileTable">
        <thead><tr><th>物理格</th><th>铺设</th><th>朝向</th><th>身体读到</th><th>用途</th></tr></thead>
        <tbody>{g.occurrences.map((o, i) => <tr key={i}>
          <td>{cell(o.column, o.lane)}</td>
          <td className="dots">{o.laid.map(dot).join(' ')}</td>
          <td>{o.facing === 1 ? '出发朝向' : '翻面朝向'}</td>
          <td className="dots">{o.felt.map(dot).join(' ')}{o.mirrored ? '（镜像）' : ''}</td>
          <td className="muted">{o.roles.join(' / ')}</td>
        </tr>)}</tbody>
      </table>
    </section>)}
  </div>
}

function streamRow(s: FeltStep) {
  return <tr key={s.index} data-seam={s.seam || undefined}>
    <td>{s.index}</td>
    <td>{cell(s.from.column, s.from.lane)}</td>
    <td className="dots">{s.felt.felt.length ? s.felt.felt.map(dot).join(' ') : '光面'}</td>
    <td>{s.move}{s.seam && <small className="warn"> 接缝翻面</small>}</td>
  </tr>
}

function CrossTab() {
  const check = useMemo(crossCheck, [])
  const rows = Math.max(check.one.length, check.two.length)
  return <div className="tabBody">
    <p className="lead">两条路线前 {check.sharedPrefix} 拍的身体手感与动作完全相同；第 {check.split.index} 拍起分开（接缝在第 {check.seamIndex} 拍，已翻面）。{check.split.reason}</p>
    <div className="crossGrid">
      <table className="tactileTable"><thead><tr><th colSpan={4}>主路线 · 16 步</th></tr><tr><th>#</th><th>落脚格</th><th>手感</th><th>动作</th></tr></thead>
        <tbody>{check.one.map(streamRow)}</tbody></table>
      <table className="tactileTable"><thead><tr><th colSpan={4}>稳妥绕行 · 18 步</th></tr><tr><th>#</th><th>落脚格</th><th>手感</th><th>动作</th></tr></thead>
        <tbody>{check.two.map(streamRow)}</tbody></table>
    </div>
    <p className="muted">逐拍比对共 {rows} 行；共享段内任何一格的凸点被泥盖，对两条路线产生相同的可读性影响，因此核对结论不受单条路线偶然因素干扰。</p>
  </div>
}

const tabs = [
  ['layout', '凸点铺设'], ['guide', '盲走执行'], ['mud', '泥盖试验'],
  ['ambiguity', '歧义回看'], ['cross', '双路核对'],
] as const
type TabId = (typeof tabs)[number][0]

export function TactilePanel() {
  const [tab, setTab] = useState<TabId>('layout')
  return <section className="tactile">
    <div className="tactileHead"><h2>触觉导航带</h2>
      <div className="tabBar">{tabs.map(([id, label]) =>
        <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>)}
      </div>
    </div>
    {tab === 'layout' && <LayoutTab/>}
    {tab === 'guide' && <GuideTab/>}
    {tab === 'mud' && <MudTab/>}
    {tab === 'ambiguity' && <AmbiguityTab/>}
    {tab === 'cross' && <CrossTab/>}
  </section>
}
