<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta, rowTime } from '../core/workspace'
import { groupNames, matchingRecords } from '../core/records'
import { emptyRecord } from '../core/validation'
import { describeChange } from '../core/changes'
import type { Item } from '../core/types'
import { fields } from '../domain/records'
import { conflictTexts, fieldLabel, resolutionText } from '../core/merge'
import { useWorkspace, workspace } from '../store'
import SectionHead from '../components/SectionHead.vue'
import RecordTable from '../components/RecordTable.vue'
import RecordEditor from '../components/RecordEditor.vue'
import StatusPill from '../components/StatusPill.vue'

const app = useWorkspace()
const query = ref('')
const group = ref('')
const edited = ref<Item>()
const message = ref('')
const reasons = ref<Record<string, string>>({})
const editable = computed(() => app.state.role === 'operator')
const visible = computed(() => matchingRecords(app.state.localItems, query.value, group.value, app.state.tombstones))

function toggleOffline() {
  message.value = workspace.setOffline(!app.state.offline)
}
function merge() {
  message.value = workspace.mergeOffline()
}
function chooseValue(conflictId: string, value: string | number) {
  message.value = workspace.resolveConflict(conflictId, value, reasons.value[conflictId] ?? '')
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[1]" hint="筛选本批资料。演算可直接引用这里的记录。">
      <AppButton v-if="editable" primary @click="edited = emptyRecord(fields)">新增记录</AppButton>
    </SectionHead>

    <section class="panel offline-bar" data-testid="offline-bar">
      <div class="offline-state">
        <StatusPill :tone="app.state.offline ? 'warn' : 'good'">{{ app.state.offline ? '离线整理' : '在线' }}</StatusPill>
        <span>{{ app.state.windowName }}<small> · {{ app.state.windowId }}</small></span>
        <small>本窗口待合并 {{ app.state.pending }} 条 · 各窗口合计 {{ app.state.pendingAll }} 条</small>
      </div>
      <div v-if="app.state.pendingWindows.length" class="window-chips">
        <StatusPill v-for="box in app.state.pendingWindows" :key="box.windowId" :tone="box.windowId === app.state.windowId ? 'warn' : 'neutral'">
          {{ box.windowId === app.state.windowId ? app.state.windowName : '窗口 ' + box.windowId }} · {{ box.count }} 条
        </StatusPill>
      </div>
      <div class="actions">
        <AppButton @click="toggleOffline">{{ app.state.offline ? '回到在线' : '离线整理' }}</AppButton>
        <AppButton primary :disabled="!app.state.pendingAll" @click="merge">合并离线修订</AppButton>
      </div>
      <p v-if="app.state.offline" class="offline-hint">离线期间的修订只留在本窗口，不写入共享记录；重新联网后点击合并，其他窗口的修订会一起落库。</p>
    </section>

    <section v-if="app.state.pendingChanges.length" class="panel" data-testid="pending-changes">
      <h2>本窗口待合并修订</h2>
      <ul class="audit-list">
        <li v-for="change in app.state.pendingChanges" :key="change.id">
          <strong>{{ describeChange(change) }}</strong>
          <small>{{ rowTime(change.at) }}<span v-if="change.evidence"> · 依据：{{ change.evidence }}</span></small>
        </li>
      </ul>
    </section>

    <section v-if="app.state.lastMerge" class="panel merge-result" data-testid="merge-result">
      <h2>最近一次合并</h2>
      <p>{{ app.state.lastMerge.message }}</p>
      <small>{{ rowTime(app.state.lastMerge.at) }} · 合并前 {{ app.state.lastMerge.before.items }} 条机位 / {{ app.state.lastMerge.before.runs }} 份演算</small>
    </section>

    <section v-if="app.state.conflicts.length" class="panel conflicts" data-testid="conflicts">
      <h2>合并冲突与裁定</h2>
      <p>两个窗口改了同一字段。默认按复核员优先，其次取最新修订；也可以手工指定采用哪份现场值。</p>
      <article v-for="conflict in app.state.conflicts" :key="conflict.id" class="conflict-card">
        <div class="conflict-head">
          <h3>{{ conflict.itemName }} · {{ fieldLabel(conflict.fieldKey) }}</h3>
          <StatusPill tone="good">{{ resolutionText(conflict) }}</StatusPill>
        </div>
        <ul class="audit-list">
          <li v-for="text in conflictTexts(conflict)" :key="text">{{ text }}</li>
        </ul>
        <label class="field"><span>采纳依据</span>
          <input v-model="reasons[conflict.id]" placeholder="例如：现场复核确认 32°" /></label>
        <div class="actions">
          <AppButton v-for="candidate in conflict.candidates" :key="candidate.changeId" class="small-button"
            :disabled="app.state.role === 'reader' || String(candidate.value) === String(conflict.resolvedValue)"
            @click="chooseValue(conflict.id, candidate.value)">采用 {{ candidate.value }}</AppButton>
        </div>
      </article>
    </section>

    <section class="panel">
      <div class="filters">
        <label class="field"><span>搜索记录</span><input v-model="query" type="search" placeholder="名称、分组、备注或字段值" /></label>
        <label class="field"><span>分组</span><select v-model="group"><option value="">全部分组</option>
          <option v-for="name in groupNames(app.state.localItems)" :key="name">{{ name }}</option></select>
        </label>
        <small>{{ visible.length }} / {{ app.state.localItems.length }} 条</small>
      </div>
      <RecordTable :items="visible" :fields="fields" :editable="editable" @edit="edited = $event" />
    </section>

    <section v-if="app.state.audits.length" class="panel audit-panel">
      <h2>修订与合并记录</h2>
      <ul class="audit-list">
        <li v-for="entry in app.state.audits.slice(0, 20)" :key="entry.id">
          <strong>{{ entry.summary }}</strong>
          <small>{{ rowTime(entry.at) }}<span v-if="entry.windowName"> · {{ entry.windowName }}</span><span v-if="entry.evidence"> · 依据：{{ entry.evidence }}</span></small>
        </li>
      </ul>
    </section>

    <p v-if="message" class="feedback" :class="{ ok: !/失败|无法|请/.test(message) }" role="alert">{{ message }}</p>
    <RecordEditor v-if="edited && editable" :source="edited" :on-save="workspace.save" :on-remove="workspace.remove" @close="edited = undefined" />
  </main>
</template>
