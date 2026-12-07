import { meta } from './workspace'
import type { Change, Item, State } from './types'

const sharedKey = meta.slug + ':workspace:v1'
const offlineKey = meta.slug + ':offline:v1'
const roleKey = meta.slug + ':role:v1'
const windowKey = meta.slug + ':window:v1'
const outboxPrefix = meta.slug + ':window:'

function parse<T>(raw: string | null): T | undefined {
  try {
    return JSON.parse(raw ?? 'null') ?? undefined
  } catch {
    return undefined
  }
}

/**
 * 每个整理窗口有独立标识。window.name 在刷新后保留，也能区分同源的不同标签页；
 * sessionStorage 作为回退，避免 window.name 被外部页面覆盖。
 */
function initialWindow() {
  let id = ''
  try {
    const data = JSON.parse(sessionStorage.getItem(windowKey) ?? 'null')
    if (data && typeof data.id === 'string') id = data.id
  } catch {
    /* fall through */
  }
  if (!id) {
    // 关闭后重开的标签页还能从 window.name 找回同一个整理窗口。
    const fromName = /^star-window:(.+)$/.exec(window.name)
    id = fromName?.[1] ?? 'W' + crypto.randomUUID().slice(0, 6).toUpperCase()
  }
  try {
    window.name = 'star-window:' + id
    sessionStorage.setItem(windowKey, JSON.stringify({ id, name: nameOf(id) }))
  } catch {
    /* ignore */
  }
  return { id, name: nameOf(id) }
}

function nameOf(id: string) {
  return '整理窗口 ' + id
}

export const windowInfo = initialWindow()

export function readState(): State | undefined {
  const data = parse<Partial<State>>(localStorage.getItem(sharedKey))
  if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
  if (!['operator', 'reviewer', 'reader'].includes(data.role as string)) return
  return {
    items: data.items,
    runs: data.runs,
    handoffs: data.handoffs,
    role: data.role as State['role'],
    tombstones: Array.isArray(data.tombstones) ? data.tombstones : [],
    audits: Array.isArray(data.audits) ? data.audits : [],
    conflicts: Array.isArray(data.conflicts) ? data.conflicts : [],
    appliedChanges: Array.isArray(data.appliedChanges) ? data.appliedChanges : [],
    revisions: Array.isArray(data.revisions) ? data.revisions : [],
    lastMerge: data.lastMerge,
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(sharedKey, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}

export type Outbox = { windowId: string; name: string; changes: Change[] }

function outboxKey(windowId: string) {
  return outboxPrefix + windowId + ':outbox'
}

export function readOutbox(windowId: string): Outbox | undefined {
  const data = parse<Outbox>(localStorage.getItem(outboxKey(windowId)))
  if (!data || !Array.isArray(data.changes)) return
  return { windowId, name: data.name ?? windowId, changes: data.changes }
}

export function writeOutbox(outbox: Outbox) {
  try {
    localStorage.setItem(outboxKey(outbox.windowId), JSON.stringify(outbox))
    return ''
  } catch {
    return '浏览器无法保存本窗口的离线修订，请先导出机位卡。'
  }
}

/** 读取同站点所有整理窗口的离线修订，用于合并。 */
export function readAllOutboxes(): Outbox[] {
  const boxes: Outbox[] = []
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index)
      if (!key || !key.startsWith(outboxPrefix) || !key.endsWith(':outbox')) continue
      const windowId = key.slice(outboxPrefix.length, -':outbox'.length)
      const box = readOutbox(windowId)
      if (box) boxes.push(box)
    }
  } catch {
    /* ignore */
  }
  return boxes
}

export function ownOutbox(): Outbox {
  return readOutbox(windowInfo.id) ?? { windowId: windowInfo.id, name: windowInfo.name, changes: [] }
}

export function readOffline() {
  try { return sessionStorage.getItem(offlineKey) === '1' } catch { return false }
}

export function readWindowRole(): State['role'] | undefined {
  try {
    const value = sessionStorage.getItem(roleKey)
    if (value === 'operator' || value === 'reviewer' || value === 'reader') return value
  } catch { /* ignore */ }
  return undefined
}

export function writeWindowRole(role: State['role']) {
  try { sessionStorage.setItem(roleKey, role) } catch { /* ignore */ }
}

export function writeOffline(offline: boolean) {
  try { sessionStorage.setItem(offlineKey, offline ? '1' : '0') } catch { /* ignore */ }
}

/** 共享状态或其他窗口离线修订发生变化时，通知本窗口刷新。 */
export function watchSharedChanges(refresh: () => void) {
  const handler = (event: StorageEvent) => {
    if (event.key === null || event.key === sharedKey || event.key.startsWith(outboxPrefix)) refresh()
  }
  window.addEventListener('storage', handler)
  return () => window.removeEventListener('storage', handler)
}
