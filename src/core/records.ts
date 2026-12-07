import type { Item } from './types'

export function groupNames(items: Item[]): string[] {
  return [...new Set(items.map(item => item.group))].sort((a, b) => a.localeCompare(b, 'zh-CN'))
}

export function matchingRecords(items: Item[], query: string, group: string, tombstones: string[] = []) {
  const term = query.trim().toLocaleLowerCase()
  return items.filter(item => {
    if (tombstones.includes(item.id)) return false
    const content = [item.id, item.name, item.group, item.note, item.evidence ?? '', ...Object.values(item.values)]
    return (!group || item.group === group) && content.some(value => String(value).toLocaleLowerCase().includes(term))
  })
}

export function readField(item: Item, key: string) {
  if (key === 'name' || key === 'group' || key === 'note' || key === 'evidence') return item[key] as string
  return item.values[key]
}

export function sameSourceValue(left: unknown, right: unknown) {
  if (typeof left === 'number' || typeof right === 'number') return Number(left) === Number(right)
  return String(left ?? '') === String(right ?? '')
}
