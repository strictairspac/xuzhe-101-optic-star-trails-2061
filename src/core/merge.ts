import type { Change, Conflict, ConflictCandidate, InputValue, Item, MergeSummary, Snapshot, State } from './types'
import { fields as recordFields } from '../domain/records'
import { readField } from './records'

const metaLabels: Record<string, string> = {
  name: '记录名称',
  group: '记录分组',
  note: '备注',
  evidence: '现场依据',
}

export function fieldLabel(key: string) {
  return metaLabels[key] ?? recordFields.find(field => field.key === key)?.label ?? key
}

function sameValue(left: InputValue | undefined, right: InputValue | undefined) {
  if (typeof left === 'number' || typeof right === 'number') return Number(left) === Number(right)
  return String(left ?? '') === String(right ?? '')
}

export function applyField(item: Item, key: string, value: InputValue) {
  if (key === 'name' || key === 'group' || key === 'note' || key === 'evidence') item[key] = String(value)
  else item.values = { ...item.values, [key]: value }
}

export function deltaText(key: string, from: InputValue | undefined, to: InputValue) {
  const field = recordFields.find(row => row.key === key)
  const unit = field?.unit ? ' ' + field.unit : ''
  return `${fieldLabel(key)} ${from === undefined ? '未记录' : from + unit} → ${to}${unit}`
}

/** 合并和预览使用同一稳定顺序：先按修订时间，再按变更 id。 */
export function sortedChanges(changes: Change[]) {
  return [...changes].sort((left, right) => {
    const byTime = left.at.localeCompare(right.at)
    return byTime !== 0 ? byTime : left.id.localeCompare(right.id)
  })
}

export function dedupeChanges(changes: Change[]) {
  const seen = new Map<string, Change>()
  for (const change of changes) if (!seen.has(change.id)) seen.set(change.id, change)
  return sortedChanges([...seen.values()])
}

function pendingChanges(base: State, changes: Change[]) {
  const seen = new Set(base.appliedChanges)
  return dedupeChanges(changes.filter(change => !seen.has(change.id)))
}

/** 本窗口离线期间的预览：直接应用修订，不处理跨窗口冲突；重复修订只算一次。 */
export function previewItems(base: State, changes: Change[]): Item[] {
  const items = structuredClone(base.items)
  const ordered = pendingChanges(base, changes)
  const deleted = new Set([...base.tombstones, ...ordered.filter(change => change.kind === 'delete').map(change => change.itemId)])
  const created = new Set<string>()
  for (const change of ordered) {
    if (change.kind === 'delete' || deleted.has(change.itemId)) continue
    const index = items.findIndex(item => item.id === change.itemId)
    if (change.kind === 'create') {
      if (index >= 0 || created.has(change.itemId)) continue
      if (change.item) { items.push(structuredClone(change.item)); created.add(change.itemId) }
      continue
    }
    if (change.kind !== 'update' || index < 0) continue
    for (const delta of change.fields ?? []) applyField(items[index], delta.key, delta.to)
  }
  return items.filter(item => !deleted.has(item.id))
}

export function previewRuns(base: State, changes: Change[]): Snapshot[] {
  const extra = pendingChanges(base, changes)
    .filter(change => change.kind === 'run' && change.run && !base.runs.some(run => run.id === change.run!.id))
    .map(change => change.run!)
  return [...extra, ...base.runs].sort((left, right) => right.at.localeCompare(left.at))
}

type CandidateMap = Map<string, ConflictCandidate>

/**
 * 每个整理窗口同一字段只取最后一次修订。若待合并修订是从已被改写的旧基点出发，
 * 还把当前共享值作为一方列出来，避免静默覆盖或丢依据。
 */
function fieldCandidates(itemChanges: Change[], currentItem: Item | undefined, history: Change[]) {
  const byField = new Map<string, CandidateMap>()
  for (const change of itemChanges) {
    if (change.kind !== 'update') continue
    for (const delta of change.fields ?? []) {
      const candidates = byField.get(delta.key) ?? new Map<string, ConflictCandidate>()
      const candidate: ConflictCandidate = {
        changeId: change.id,
        value: delta.to,
        from: delta.from,
        evidence: change.evidence,
        windowId: change.windowId,
        windowName: change.windowName,
        role: change.role,
        at: change.at,
      }
      const previous = candidates.get(change.windowId)
      if (!previous || candidate.at >= previous.at) candidates.set(change.windowId, candidate)
      byField.set(delta.key, candidates)
    }
  }
  for (const [key, candidates] of byField) {
    if (!currentItem) continue
    const value = readField(currentItem, key)
    if (value === undefined) continue
    const pending = [...candidates.values()]
    const stale = pending.some(candidate => !sameValue(candidate.from, value))
    const overwrites = pending.every(candidate => !sameValue(candidate.value, value))
    // 只有未合并修订会触发分歧；重复合并不应再次制造冲突。
    if (!stale || !overwrites) continue
    const origin = [...history]
      .filter(change => change.kind === 'update' && (change.fields ?? []).some(delta => delta.key === key && sameValue(delta.to, value)))
      .sort((left, right) => left.at.localeCompare(right.at))
      .at(-1)
    candidates.set('shared', {
      changeId: origin?.id ?? 'shared:' + key,
      value,
      evidence: origin?.evidence || '合并前的共享记录值',
      windowId: origin?.windowId ?? 'shared',
      windowName: origin?.windowName ?? '共享记录',
      role: origin?.role ?? 'operator',
      at: origin?.at ?? new Date().toISOString(),
    })
  }
  return byField
}

function winningCandidate(candidates: ConflictCandidate[]) {
  // 复核员留下的现场值优先；否则取时间最新的一份。基于旧基点的共享值
  // 也作为一方参与，因此先合并的窗口不会静默盖掉后合并的复核记录。
  const reviewers = candidates.filter(candidate => candidate.role === 'reviewer')
  const pool = reviewers.length ? reviewers : candidates
  return [...pool].sort((left, right) => left.at.localeCompare(right.at) || left.changeId.localeCompare(right.changeId)).at(-1)!
}

function distinctCandidates(candidates: CandidateMap) {
  const list: ConflictCandidate[] = []
  for (const candidate of candidates.values()) {
    if (!list.some(row => sameValue(row.value, candidate.value))) list.push(candidate)
  }
  return list
}

function signatureIds(candidates: CandidateMap) {
  return [...candidates.values()].map(candidate => candidate.changeId).filter(id => !id.startsWith('shared:'))
}

function conflictSignature(candidates: CandidateMap) {
  return signatureIds(candidates).sort().join('|')
}

export type MergeResult = { state: State; summary: MergeSummary; appliedIds: string[] }

export function mergeWorkspace(base: State, incoming: { windowId: string; changes: Change[] }[]): MergeResult {
  const now = new Date().toISOString()
  const fresh = pendingChanges(base, incoming.flatMap(entry => entry.changes))
  const next = structuredClone(base)
  next.conflicts = structuredClone(base.conflicts)
  next.tombstones = [...base.tombstones]
  next.appliedChanges = [...base.appliedChanges]
  next.revisions = [...(base.revisions ?? [])]

  const audits = [...next.audits]
  const deletedIds = new Set(fresh.filter(change => change.kind === 'delete').map(change => change.itemId))
  for (const id of deletedIds) if (!next.tombstones.includes(id)) next.tombstones.push(id)

  let created = 0
  let updated = 0
  let runsAdded = 0
  let skipped = 0
  let conflicts = 0
  const appliedIds = fresh.map(change => change.id)

  const groups = new Map<string, Change[]>()
  for (const change of fresh) {
    if (change.kind === 'run') continue
    groups.set(change.itemId, [...(groups.get(change.itemId) ?? []), change])
  }

  for (const [itemId, itemChanges] of groups) {
    const name = [...itemChanges].reverse().find(change => change.itemName)?.itemName ?? itemId
    if (next.tombstones.includes(itemId)) {
      next.items = next.items.filter(item => item.id !== itemId)
      const ignored = itemChanges.filter(change => change.kind !== 'delete')
      skipped += ignored.length
      if (ignored.length) {
        audits.push({
          id: 'merge-ignored-' + itemId + '-' + now, at: now, kind: 'resolve', itemId, itemName: name,
          summary: `「${name}」已被移除，忽略其他窗口的后续修订，机位不会复活。`, evidence: '永久移除标记',
        })
      }
      continue
    }

    const index = next.items.findIndex(item => item.id === itemId)
    const creates = itemChanges.filter(change => change.kind === 'create')
    let item = index >= 0 ? structuredClone(next.items[index]) : undefined
    let isNew = false

    if (!item) {
      const create = creates.at(-1)
      if (!create?.item) {
        skipped += itemChanges.length
        audits.push({ id: 'merge-unknown-' + itemId + '-' + now, at: now, kind: 'resolve', itemId, itemName: name, summary: `找不到机位「${name}」的原始记录，相关修订未落地。`, evidence: '记录缺失' })
        continue
      }
      item = structuredClone(create.item)
      isNew = true
    } else if (creates.length) {
      skipped += creates.length
      audits.push({ id: 'merge-existing-' + itemId + '-' + now, at: now, kind: 'resolve', itemId, itemName: name, summary: `机位「${name}」已存在，忽略重复新增。`, evidence: creates.at(-1)?.evidence })
    }

    let touched = isNew
    const currentItem = index >= 0 ? next.items[index] : (isNew ? undefined : item)
    const candidateFields = fieldCandidates(itemChanges, currentItem, next.revisions)
    // 已有人工裁定的字段，重复合并时必须沿用人工选择，不能被历史修订重新盖掉。
    for (const [fieldKey, candidates] of candidateFields) {
      const existing = next.conflicts.find(conflict => conflict.itemId === itemId && conflict.fieldKey === fieldKey)
      if (existing?.resolvedBy === 'manual' && existing.manualSignature === conflictSignature(candidates)) {
        applyField(item, fieldKey, existing.resolvedValue!)
      }
    }
    for (const [fieldKey, candidates] of candidateFields) {
      const distinct = distinctCandidates(candidates)
      const existing = next.conflicts.find(conflict => conflict.itemId === itemId && conflict.fieldKey === fieldKey)
      if (existing?.resolvedBy === 'manual' && existing.manualSignature === conflictSignature(candidates)) continue
      if (distinct.length <= 1) {
        if (distinct.length) applyField(item, fieldKey, distinct[0].value)
        else applyField(item, fieldKey, [...candidates.values()][0].value)
        if (existing) next.conflicts = next.conflicts.filter(conflict => conflict !== existing)
        touched = true
        continue
      }

      const winner = winningCandidate(distinct)
      const record: Conflict = {
        id: itemId + ':' + fieldKey,
        itemId,
        itemName: item.name,
        fieldKey,
        candidates: distinct,
        resolvedAt: now,
        resolvedValue: winner.value,
        resolvedEvidence: winner.evidence,
        resolvedRole: winner.role,
        resolvedBy: winner.role === 'reviewer' && distinct.some(row => row.role !== 'reviewer') ? 'reviewer-priority' : 'latest',
        candidateIds: signatureIds(candidates),
      }
      applyField(item, fieldKey, winner.value)
      if (existing) Object.assign(existing, record)
      else next.conflicts.push(record)
      conflicts += 1
      touched = true
      audits.push({
        id: 'merge-resolve-' + itemId + '-' + fieldKey + '-' + now, at: now, kind: 'resolve', itemId, itemName: item.name,
        summary: `合并「${item.name}」${fieldLabel(fieldKey)}：采用 ${winner.value}${record.resolvedBy === 'reviewer-priority' ? '（复核员优先）' : '（最新修订）'}`,
        evidence: winner.evidence,
      })
    }
    if (isNew) {
      next.items.push(item)
      created += 1
    } else if (index >= 0) {
      next.items[index] = item
    } else {
      const createdIndex = next.items.findIndex(row => row.id === itemId)
      if (createdIndex >= 0) next.items[createdIndex] = item
    }
    if (touched) updated += 1

    for (const change of itemChanges) {
      if (change.kind === 'create' || change.kind === 'delete') continue
      const summary = (change.fields ?? []).map(delta => deltaText(delta.key, delta.from, delta.to)).join('；') || '现场依据更新'
      audits.push({
        id: 'audit-' + change.id, at: change.at, windowId: change.windowId, windowName: change.windowName, role: change.role,
        kind: 'update', itemId, itemName: name, summary: `更新「${name}」：${summary}`, evidence: change.evidence,
      })
    }
  }

  for (const change of fresh) {
    if (change.kind === 'delete') {
      next.items = next.items.filter(item => item.id !== change.itemId)
      audits.push({ id: 'audit-' + change.id, at: change.at, windowId: change.windowId, windowName: change.windowName, role: change.role, kind: 'delete', itemId: change.itemId, itemName: change.itemName, summary: `移除机位「${change.itemName ?? change.itemId}」`, evidence: change.evidence })
    } else if (change.kind === 'create') {
      // 已落库为同名机位的新增只记一次，不让重复卡片出现。
      if (next.items.some(item => item.id === change.itemId)) {
        audits.push({ id: 'audit-' + change.id, at: change.at, windowId: change.windowId, windowName: change.windowName, role: change.role, kind: 'create', itemId: change.itemId, itemName: change.itemName, summary: `新增机位「${change.itemName ?? change.itemId}」`, evidence: change.evidence })
      }
    } else if (change.kind === 'run' && change.run) {
      if (!next.runs.some(run => run.id === change.run!.id)) {
        next.runs = [change.run, ...next.runs]
        runsAdded += 1
        audits.push({ id: 'audit-' + change.id, at: change.at, windowId: change.windowId, windowName: change.windowName, role: change.role, kind: 'run', summary: `离线演算「${change.run.scenario}」`, evidence: change.evidence })
      } else {
        skipped += 1
      }
    }
  }

  next.runs = [...next.runs].sort((left, right) => right.at.localeCompare(left.at))
  next.audits = audits.sort((left, right) => right.at.localeCompare(left.at))
  next.appliedChanges = [...base.appliedChanges, ...appliedIds]

  next.revisions = [...next.revisions, ...fresh].slice(-500)

  const summary: MergeSummary = {
    at: now,
    applied: appliedIds.length,
    created,
    updated,
    deleted: deletedIds.size,
    runsAdded,
    conflicts,
    skipped,
    before: { items: base.items.length, runs: base.runs.length, handoffs: base.handoffs.length },
    message: appliedIds.length
      ? `合并完成：应用 ${appliedIds.length} 条离线修订，新增 ${created} 个机位，更新 ${updated} 个机位，移除 ${deletedIds.size} 个机位，新增 ${runsAdded} 份演算${conflicts ? `，${conflicts} 处冲突已裁定` : ''}${skipped ? `，忽略 ${skipped} 条失效修订` : ''}。`
      : '没有待合并的离线修订。',
  }
  next.lastMerge = summary
  return { state: next, summary, appliedIds }
}

export function conflictTexts(conflict: Conflict) {
  return conflict.candidates.map(candidate =>
    `${fieldLabel(conflict.fieldKey)} ${candidate.value} · ${candidate.evidence || '未留依据'}（${candidate.role === 'reviewer' ? '复核员' : '录入员'} · ${candidate.windowName ?? candidate.windowId}）`,
  )
}

export function resolutionText(conflict: Conflict) {
  if (conflict.resolvedValue === undefined) return '未裁定'
  const by = conflict.resolvedBy === 'manual' ? '人工裁定' : conflict.resolvedBy === 'reviewer-priority' ? '复核员优先' : '最新修订'
  return `${by}采用 ${conflict.resolvedValue}${conflict.resolvedEvidence ? ' · ' + conflict.resolvedEvidence : ''}`
}

/** 复核员或录入员可手工指定采用哪份现场值；记录签名，重复合并不会覆盖人工选择。 */
export function resolveConflict(base: State, conflictId: string, value: InputValue, evidence: string): State {
  const next = structuredClone(base)
  const conflict = next.conflicts.find(row => row.id === conflictId)
  if (!conflict) return base
  const item = next.items.find(row => row.id === conflict.itemId)
  if (!item) return base
  const signature = (conflict.candidateIds ?? conflict.candidates.map(candidate => candidate.changeId))
    .filter(id => !id.startsWith('shared:'))
    .sort()
    .join('|')
  conflict.resolvedValue = value
  conflict.resolvedEvidence = evidence.trim()
  conflict.resolvedBy = 'manual'
  conflict.resolvedAt = new Date().toISOString()
  conflict.manualSignature = signature
  applyField(item, conflict.fieldKey, value)
  next.audits = [{
    id: 'manual-' + conflictId + '-' + conflict.resolvedAt,
    at: conflict.resolvedAt,
    kind: 'resolve',
    itemId: conflict.itemId,
    itemName: conflict.itemName,
    summary: `人工裁定「${conflict.itemName}」${fieldLabel(conflict.fieldKey)}：采用 ${value}`,
    evidence: evidence.trim(),
  }, ...next.audits]
  return next
}
