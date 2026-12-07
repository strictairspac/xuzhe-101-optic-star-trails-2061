import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readAllOutboxes, readOffline, readOutbox, readState, readWindowRole, windowInfo, writeOffline, writeOutbox, writeState, writeWindowRole } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import { changedFields, changeId } from './changes'
import { mergeWorkspace, previewItems, previewRuns, resolveConflict } from './merge'
import { runStatus, snapshotInputs } from './runs'
import { sameSourceValue } from './records'
import type { Change, Handoff, InputValue, Item, Parameters, Role, Snapshot, State, WorkspaceState } from './types'

function blankState(): State {
  return {
    items: structuredClone(seedRecords),
    runs: [],
    handoffs: [],
    role: 'operator',
    tombstones: [],
    audits: [],
    conflicts: [],
    appliedChanges: [],
    revisions: [],
  }
}

function normalize(state: State): State {
  return {
    ...state,
    runs: state.runs.map(run => ({ ...run, inputItems: run.inputItems ?? [], inputs: run.inputs ?? [] })),
    handoffs: state.handoffs.map(handoff => ({ ...handoff, inputItems: handoff.inputItems ?? [] })),
  }
}

export function createWorkspace() {
  let shared: State = normalize(readState() ?? blankState())
  let offline = readOffline()
  // 每个整理窗口有自己的演示身份，两个窗口才能分别以带队和复核员整理。
  let role: Role = readWindowRole() ?? shared.role
  const observers = new Set<() => void>()

  const notify = () => { for (const refresh of observers) refresh() }

  function ownChanges() {
    return readOutbox(windowInfo.id)?.changes ?? []
  }

  function pendingOf(changes: Change[], base = shared) {
    return changes.filter(change => !base.appliedChanges.includes(change.id)).length
  }

  function view(): WorkspaceState {
    const boxes = readAllOutboxes()
    const pendingAll = boxes.reduce((total, box) => total + pendingOf(box.changes), 0)
    const changes = ownChanges()
    // 未合并的本窗口修订始终叠加显示，避免离线切回在线时修订从页面上消失。
    const localItems = previewItems(shared, changes)
    const localRuns = previewRuns(shared, changes)
    return {
      ...shared,
      role,
      offline,
      localItems,
      localRuns,
      pendingChanges: changes.filter(change => !shared.appliedChanges.includes(change.id)),
      pending: pendingOf(changes),
      pendingAll,
      pendingWindows: boxes
        .map(box => ({ windowId: box.windowId, windowName: box.windowId === windowInfo.id ? windowInfo.name : box.name, count: pendingOf(box.changes) }))
        .filter(box => box.count > 0),
      windowId: windowInfo.id,
      windowName: windowInfo.name,
    }
  }

  function commitShared(next: State) {
    const error = writeState(next)
    if (!error) {
      shared = next
      notify()
    }
    return error
  }

  function push(change: Change) {
    const changes = [...ownChanges().filter(row => row.id !== change.id), change]
    const error = writeOutbox({ windowId: windowInfo.id, name: windowInfo.name, changes })
    if (!error) notify()
    return error
  }

  /** 在线修订立即合入共享记录；离线修订只进本窗口外发箱。 */
  function dispatch(change: Change) {
    if (offline) return push(change)
    // 在线提交时把各窗口尚未合并的修订一起落库，避免本窗口的离线修订被漏掉。
    const boxes = readAllOutboxes()
    const result = mergeWorkspace(shared, [...boxes, { windowId: windowInfo.id, changes: [change] }])
    const error = commitShared(result.state)
    if (!error) {
      for (const box of boxes) {
        const kept = box.changes.filter(row => !result.appliedIds.includes(row.id))
        if (kept.length !== box.changes.length) writeOutbox({ windowId: box.windowId, name: box.name, changes: kept })
      }
    }
    return error
  }

  function prepareRun(parameters: Parameters, scenario: string, selected: string[], evidence: string) {
    const items = previewItems(shared, ownChanges()).filter(item => selected.includes(item.id))
    if (items.length) {
      const run: Snapshot = {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        scenario,
        parameters: { ...parameters },
        inputs: items.map(item => item.name + ' · ' + item.id),
        inputItems: snapshotInputs(items),
        result: evaluate(items, parameters),
      }
      const change: Change = {
        id: changeId(windowInfo.id, 'run', run.id, run.at), windowId: windowInfo.id, windowName: windowInfo.name,
        role, at: run.at, kind: 'run', itemId: run.id, run, evidence: evidence.trim(),
      }
      return { run, change }
    }
    return {}
  }

  return {
    state: view,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    refresh() { notify() },
    setOffline(value: boolean) {
      offline = value
      writeOffline(value)
      notify()
      return ''
    },
    role(next: Role) {
      role = next
      writeWindowRole(next)
      notify()
      return ''
    },
    mergeOffline() {
      const boxes = readAllOutboxes()
      const result = mergeWorkspace(shared, boxes)
      const error = commitShared(result.state)
      if (error) return error
      for (const box of boxes) {
        const kept = box.changes.filter(change => !result.appliedIds.includes(change.id))
        writeOutbox({ windowId: box.windowId, name: box.name, changes: kept })
      }
      if (offline) { offline = false; writeOffline(false) }
      // 合并后重新读取共享记录，避免把本窗口的旧内存状态带回页面。
      shared = normalize(readState() ?? shared)
      notify()
      return result.summary.message
    },
    save(source: Item, evidence = '') {
      if (role !== 'operator') return '当前身份仅可查看原始记录。'
      const local = previewItems(shared, ownChanges())
      const existing = local.find(item => item.id === source.id)
      const item = {
        ...source,
        name: source.name.trim(),
        group: source.group.trim(),
        note: source.note ?? '',
        evidence: (source.evidence ?? '').trim(),
        values: { ...source.values },
      }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!existing) {
        if (!item.id) item.id = crypto.randomUUID()
        if (shared.tombstones.includes(item.id)) return '该机位已被移除，不能重新创建。'
        if (local.some(row => row.name.trim() === item.name && row.group.trim() === item.group.trim())) return '已有同名同组机位，请换个名称。'
        const at = new Date().toISOString()
        return dispatch({
          id: changeId(windowInfo.id, 'create', item.id, at), windowId: windowInfo.id, windowName: windowInfo.name,
          role, at, kind: 'create', itemId: item.id, itemName: item.name, item: structuredClone(item),
          evidence: evidence.trim() || item.evidence,
        })
      }
      if (shared.tombstones.includes(item.id)) return '该机位已被移除，不能修改。'
      if (!changedFields(existing, item).length && !evidence.trim()) return '没有需要保存的变化。'
      const at = new Date().toISOString()
      const fieldsDelta = changedFields(existing, item).filter(delta => !sameSourceValue(delta.from, delta.to))
      return dispatch({
        id: changeId(windowInfo.id, 'update', item.id, at), windowId: windowInfo.id, windowName: windowInfo.name,
        role, at, kind: 'update', itemId: item.id, itemName: item.name,
        item: structuredClone(item), fields: fieldsDelta, evidence: evidence.trim() || item.evidence,
      })
    },
    remove(id: string, evidence = '') {
      if (role !== 'operator') return '当前身份仅可查看原始记录。'
      const current = previewItems(shared, ownChanges()).find(item => item.id === id)
      if (!current) return '这条记录已经不存在。'
      const at = new Date().toISOString()
      const change: Change = {
        id: changeId(windowInfo.id, 'delete', id, at), windowId: windowInfo.id, windowName: windowInfo.name,
        role, at, kind: 'delete', itemId: id, itemName: current.name, evidence: evidence.trim(),
      }
      return dispatch(change)
    },
    run(parameters: Parameters, scenario: string, selected: string[], evidence = '') {
      if (role === 'reader') return '访客仅可查看已有结论。'
      if (!selected.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const prepared = prepareRun(parameters, scenario, selected, evidence)
        if (!prepared.change) return '请至少选择一条记录。'
        return dispatch(prepared.change)
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      const pending = view().pendingAll
      if (offline || pending) return `还有 ${pending} 条离线修订没有合并，请先合并再签发。`
      const run = shared.runs.find(row => row.id === runId)
      if (!run) return '这份演算记录已经不存在。'
      if (shared.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const status = runStatus(shared, run)
      if (status.stale) return status.reason
      // 签发时把演算、当时的机位值和结论整份冻结，后续修订不得改写。
      const frozen: Snapshot = structuredClone(run)
      const handoffs: Handoff[] = [{
        runId,
        at: new Date().toISOString(),
        note: note.trim(),
        byRole: 'reviewer',
        run: frozen,
        inputItems: structuredClone(frozen.inputItems),
        result: structuredClone(run.result),
      }, ...shared.handoffs]
      return commitShared({ ...shared, handoffs })
    },
    /** 手工裁定合并冲突的采用值。 */
    resolveConflict(conflictId: string, value: InputValue, evidence: string) {
      if (role === 'reader') return '访客仅可查看已有结论。'
      if (!evidence.trim()) return '请填写采纳该现场值的依据。'
      const next = resolveConflict(shared, conflictId, value, evidence)
      return commitShared(next)
    },
    /** 当前演算相对机位值的状态，供工作台与签发页标记失效。 */
    status(runId: string) {
      const run = previewRuns(shared, ownChanges()).find(row => row.id === runId)
      return run ? runStatus(shared, run) : undefined
    },
  }
}

export const workspace = createWorkspace()
