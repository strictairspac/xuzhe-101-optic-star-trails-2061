import type { Handoff, RecordSnapshot, Snapshot, State } from './types'
import { fieldLabel } from './merge'

export type ValueDrift = { itemId: string; itemName: string; fields: { key: string; from: string | number; to: string | number }[] }

export type RunStatus = {
  stale: boolean
  drift: ValueDrift[]
  missing: string[]
  reason: string
}

function display(value: unknown) {
  return typeof value === 'number' ? Number(value) : String(value ?? '')
}

/** 演算记录里的机位值快照与当前机位值逐字段比对。 */
export function runStatus(state: State, run: Snapshot): RunStatus {
  const drift: ValueDrift[] = []
  const missing: string[] = []
  for (const input of run.inputItems ?? []) {
    const current = state.items.find(item => item.id === input.id)
    if (!current) {
      missing.push(input.name)
      continue
    }
    const keys = new Set([...Object.keys(input.values), ...Object.keys(current.values)])
    const fields = [...keys]
      .filter(key => display(input.values[key]) !== display(current.values[key]))
      .map(key => ({ key, from: input.values[key], to: current.values[key] }))
    if (fields.length) drift.push({ itemId: input.id, itemName: current.name, fields })
  }
  const stale = drift.length > 0 || missing.length > 0
  const parts: string[] = []
  for (const row of drift) parts.push(`${row.itemName}（${row.fields.map(field => `${fieldLabel(field.key)} ${field.from} → ${field.to}`).join('、')}）`)
  for (const name of missing) parts.push(`${name}（已移除）`)
  return {
    stale,
    drift,
    missing,
    reason: stale ? '演算引用的机位值已经变化：' + parts.join('；') + '。请重新演算后再签发。' : '',
  }
}

export function snapshotInputs(items: State['items']): RecordSnapshot[] {
  return items.map(item => ({ id: item.id, name: item.name, group: item.group, values: { ...item.values }, note: item.note, evidence: item.evidence }))
}

/** 已签发凭证优先展示签发时冻结的演算与机位值。 */
export function handoffRun(handoff: Handoff | undefined, live: Snapshot | undefined): Snapshot | undefined {
  return handoff?.run ?? live
}

export function handoffInputs(handoff: Handoff | undefined, run: Snapshot | undefined): RecordSnapshot[] {
  return handoff?.inputItems ?? run?.inputItems ?? []
}
