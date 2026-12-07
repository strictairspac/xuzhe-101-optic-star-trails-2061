import type { Change, FieldDelta, Item } from './types'
import { fieldLabel } from './merge'

/** 每条修订都带稳定 id：相同修订重复合并只会命中一次。 */
export function changeId(windowId: string, kind: Change['kind'], itemId: string, at: string) {
  // 同一窗口内的快速连续保存也要有稳定且唯一的 id，重复合并才只算一次。
  const random = crypto.randomUUID().slice(0, 6)
  return `${windowId}:${kind}:${itemId}:${at}:${random}`
}

export function changedFields(before: Item, after: Item): FieldDelta[] {
  const keys = ['name', 'group', 'note', 'evidence'] as const
  const fields: FieldDelta[] = []
  for (const key of keys) {
    const from = before[key]
    const to = after[key]
    if (from !== to && to !== undefined) fields.push({ key, from, to })
  }
  const values = new Set([...Object.keys(before.values), ...Object.keys(after.values)])
  for (const key of values) {
    if (before.values[key] !== after.values[key]) fields.push({ key, from: before.values[key], to: after.values[key] })
  }
  return fields
}

export function describeChange(change: Change) {
  if (change.kind === 'create') return `新增「${change.itemName}」`
  if (change.kind === 'delete') return `移除「${change.itemName}」`
  if (change.kind === 'run') return `离线演算「${change.run?.scenario ?? ''}」`
  return (change.fields ?? []).map(delta => `${fieldLabel(delta.key)} ${delta.from ?? '未记录'} → ${delta.to}`).join('；')
}

