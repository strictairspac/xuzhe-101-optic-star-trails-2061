<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { handoffRun, runStatus } from '../core/runs'
import { fieldLabel } from '../core/merge'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'
import StatusPill from '../components/StatusPill.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const live = computed(() => app.state.localRuns.find(row => row.id === selected.value) ?? app.state.localRuns[0])
const handoff = computed(() => app.state.handoffs.find(item => item.runId === live.value?.id))
const run = computed(() => handoffRun(handoff.value, live.value))
const status = computed(() => live.value ? runStatus({ ...app.state, items: app.state.localItems }, live.value) : undefined)
const inputs = computed(() => handoff.value?.inputItems ?? run.value?.inputItems ?? [])
const canSign = computed(() => !app.state.offline && !app.state.pendingAll && app.state.role === 'reviewer' && !handoff.value && !status.value?.stale)
function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}
function sign() {
  if (!run.value) return
  error.value = workspace.sign(run.value.id, note.value)
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证。" />
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史</h2><div class="run-list">
          <button v-for="row in app.state.localRuns" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}</strong><small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入</small>
            <small v-if="app.state.handoffs.some(handoff => handoff.runId === row.id)">已签发</small>
            <small v-else-if="runStatus({ ...app.state, items: app.state.localItems }, row).stale">机位值已变，待重算</small>
          </button>
        </div></section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2>
            <StatusPill :tone="handoff ? 'good' : status?.stale ? 'warn' : 'neutral'">{{ handoff ? '已签发' : status?.stale ? '演算失效' : '待签发' }}</StatusPill>
          </div>
          <p v-if="app.state.offline || app.state.pendingAll" class="feedback">
            还有 {{ app.state.pendingAll }} 条离线修订没有合并，请先在「{{ meta.modules[1] }}」合并再签发。
          </p>
          <p v-if="status?.stale && !handoff" class="feedback" role="alert">{{ status.reason }}</p>
          <p v-if="handoff" class="signed-note">{{ handoff.note }}<br /><small>{{ rowTime(handoff.at) }} · 冻结于这次签发</small></p>
          <label v-else class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer' || app.state.offline" /></label>
          <div class="actions action-row">
            <AppButton v-if="!handoff" primary :disabled="!canSign" @click="sign">{{ meta.handoff }}</AppButton>
            <AppButton :disabled="!handoff || app.state.role === 'reader'" @click="exportHandoff(run, handoff)">导出凭证</AppButton>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="!handoff && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
        </section>
        <section class="panel" data-testid="signed-inputs">
          <div class="actions"><h2>签发所用的机位值</h2><StatusPill :tone="handoff ? 'good' : 'neutral'">{{ handoff ? '签发时冻结' : '演算快照' }}</StatusPill></div>
          <small>{{ handoff ? '已签发凭证固定使用这组值，后续机位修订不会改写它。' : '签发时会把这组值和结论冻结进凭证。' }}</small>
          <table>
            <thead><tr><th scope="col">机位</th><th scope="col">焦距 mm</th><th scope="col">像元 μm</th><th scope="col">赤纬 °</th></tr></thead>
            <tbody><tr v-for="input in inputs" :key="input.id"><th scope="row">{{ input.name }}</th>
              <td>{{ input.values.focal }}</td><td>{{ input.values.pitch }}</td><td>{{ input.values.dec }}</td></tr></tbody>
          </table>
          <ul v-if="status?.drift.length && !handoff" class="drift-list">
            <li v-for="row in status.drift" :key="row.itemId">{{ row.itemName }}：<span v-for="field in row.fields" :key="field.key">{{ field.from }} → {{ field.to }}<small>（{{ fieldLabel(field.key) }}）</small> </span></li>
          </ul>
        </section>
      </div>
      <ResultPanel :result="run.result" />
    </div>
    <section v-else class="empty">暂无结果。<RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>
  </main>
</template>
