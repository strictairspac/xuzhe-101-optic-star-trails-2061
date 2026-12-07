export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string; evidence?: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone; color?: string; filled?: boolean }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'

/** 演算当时引用的机位值，签发时随凭证一起冻结。 */
export type RecordSnapshot = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string; evidence?: string }

export type Snapshot = {
  id: string
  at: string
  scenario: string
  parameters: Parameters
  /** 保留展示文本，旧记录也有这个字段：名称 · id */
  inputs: string[]
  /** 本次演算实际读取的机位字段值。 */
  inputItems: RecordSnapshot[]
  result: Result
}

export type Handoff = {
  runId: string
  at: string
  note: string
  byRole?: Role
  /** 签发时冻结的整份演算（含机位值快照与结论）。 */
  run?: Snapshot
  inputItems?: RecordSnapshot[]
  result?: Result
}

export type FieldDelta = { key: string; from?: InputValue; to: InputValue }

/** 离线窗口里的一笔修订；带稳定 id，重复合并不会重复落库。 */
export type Change = {
  id: string
  windowId: string
  windowName?: string
  role: Role
  at: string
  kind: 'create' | 'update' | 'delete' | 'run'
  itemId: string
  itemName?: string
  /** create / update 的机位卡内容（merge 只应用 fields 中的值变化）。 */
  item?: Item
  fields?: FieldDelta[]
  /** 离线演算。 */
  run?: Snapshot
  evidence: string
}

export type AuditEntry = {
  id: string
  at: string
  windowId?: string
  windowName?: string
  role?: Role
  kind: 'create' | 'update' | 'delete' | 'run' | 'resolve'
  itemId?: string
  itemName?: string
  summary: string
  evidence?: string
}

export type ConflictCandidate = {
  changeId: string
  value: InputValue
  from?: InputValue
  evidence: string
  windowId: string
  windowName?: string
  role: Role
  at: string
}

export type Conflict = {
  id: string
  itemId: string
  itemName: string
  fieldKey: string
  candidates: ConflictCandidate[]
  resolvedAt?: string
  resolvedValue?: InputValue
  resolvedEvidence?: string
  resolvedRole?: Role
  resolvedBy?: 'reviewer-priority' | 'latest' | 'manual'
  /** 该字段所有窗口候选的修订 id（不含共享值），用于判断人工裁定是否仍适用。 */
  candidateIds?: string[]
  /** 人工裁定时的候选签名，用于重复合并不覆盖人工选择。 */
  manualSignature?: string
}

export type MergeSummary = {
  at: string
  applied: number
  created: number
  updated: number
  deleted: number
  runsAdded: number
  conflicts: number
  skipped: number
  message: string
  /** 合并时各窗口的最新修订，用来确认重复合并没有新增记录或演算。 */
  before: { items: number; runs: number; handoffs: number }
}

export type State = {
  items: Item[]
  runs: Snapshot[]
  handoffs: Handoff[]
  role: Role
  /** 被删除的机位 id；永久墓碑，任何后续修订都不能让它复活。 */
  tombstones: string[]
  audits: AuditEntry[]
  conflicts: Conflict[]
  /** 已落库的离线修订 id，用于合并幂等。 */
  appliedChanges: string[]
  /** 已落库的修订内容，用于后续合并时展示双方现场依据。 */
  revisions: Change[]
  lastMerge?: MergeSummary
}

/** 页面拿到的视图：共享状态 + 当前窗口的离线标记与待合并数量。 */
export type WorkspaceState = State & {
  offline: boolean
  pending: number
  /** 所有整理窗口的待合并数，含本窗口。 */
  pendingAll: number
  /** 每个整理窗口的待合并数，合并前可核对是否还有别的窗口没联网。 */
  pendingWindows: { windowId: string; windowName?: string; count: number }[]
  windowId: string
  windowName: string
  /** 当前窗口看到的机位卡（离线时叠加本窗口修订）。 */
  localItems: Item[]
  /** 当前窗口看到的演算（离线时叠加本窗口离线演算）。 */
  localRuns: Snapshot[]
  pendingChanges: Change[]
}
