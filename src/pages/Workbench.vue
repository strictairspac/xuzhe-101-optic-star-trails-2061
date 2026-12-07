<script setup lang="ts">
import { computed, ref } from 'vue'
import { meta, rowTime } from '../core/workspace'
import { controls, scenarios } from '../domain/controls'
import { handoffRun, runStatus } from '../core/runs'
import { useWorkspace, workspace } from '../store'
import FieldInput from '../components/FieldInput.vue'
import ResultPanel from '../components/ResultPanel.vue'
import ScenarioPicker from '../components/ScenarioPicker.vue'
import SectionHead from '../components/SectionHead.vue'
import StatusPill from '../components/StatusPill.vue'

const app = useWorkspace()
const scenarioIndex = ref(0)
const values = ref({ ...scenarios[0].values })
const excluded = ref<string[]>([])
const evidence = ref('')
const error = ref('')
const run = computed(() => app.state.localRuns[0])
const status = computed(() => run.value ? runStatus({ ...app.state, items: app.state.localItems }, run.value) : undefined)

const signed = computed(() => run.value ? app.state.handoffs.find(handoff => handoff.runId === run.value!.id) : undefined)
const shown = computed(() => handoffRun(signed.value, run.value))
const runInputs = computed(() => signed.value?.inputItems ?? shown.value?.inputItems ?? [])
function choose(index: number) {
  scenarioIndex.value = index
  values.value = { ...scenarios[index].values }
  error.value = ''
}
function toggle(id: string) {
  excluded.value = excluded.value.includes(id) ? excluded.value.filter(value => value !== id) : [...excluded.value, id]
}
function submit() {
  const selected = app.state.localItems.filter(item => !excluded.value.includes(item.id)).map(item => item.id)
  error.value = workspace.run(values.value, scenarios[scenarioIndex.value].name, selected, evidence.value)
  if (!error.value) { error.value = ''; evidence.value = '' }
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[2]" hint="选择方案与输入记录，生成可以复核的结果。" />
    <div v-if="app.state.offline" class="offline-banner" data-testid="offline-banner">
      离线整理中：本次演算只留在本窗口，合并前不能签发。{{ app.state.pending }} 条待合并修订。
    </div>
    <div class="work-grid">
      <form class="panel" novalidate @submit.prevent="submit">
        <h2>演算方案</h2><ScenarioPicker :active="scenarioIndex" @choose="choose" />
        <div class="form-grid compact">
          <FieldInput v-for="field in controls" :key="field.key" :field="field" :value="values[field.key] ?? ''"
            @change="values[field.key] = $event" />
        </div>
        <fieldset class="checklist"><legend>输入记录</legend>
          <label v-for="item in app.state.localItems" :key="item.id"><input type="checkbox" :checked="!excluded.includes(item.id)" @change="toggle(item.id)" />{{ item.name }}</label>
        </fieldset>
        <label class="field"><span>现场依据<small>选填，随演算记录保存</small></span>
          <input v-model="evidence" placeholder="例如：桥头北望按罗盘 32° 试拍" /></label>
        <div class="actions"><AppButton primary type="submit" :disabled="app.state.role === 'reader'">{{ meta.action }}</AppButton>
          <RouterLink v-if="app.state.localRuns.length >= 2" class="app-link" to="/compare">{{ meta.modules[4] }}</RouterLink>
          <RouterLink v-if="run" class="app-link" to="/handoff">转到{{ meta.modules[3] }}</RouterLink>
        </div>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
      </form>
      <div v-if="run" class="result-stack">
        <section v-if="status?.stale || signed" class="panel stale-panel" data-testid="run-status">
          <div class="actions">
            <StatusPill :tone="signed ? 'good' : 'warn'">{{ signed ? '已签发（结论已冻结）' : '引用了旧机位值，已失效' }}</StatusPill>
            <StatusPill v-if="signed" tone="neutral">签发于 {{ rowTime(signed.at) }}</StatusPill>
          </div>
          <p v-if="signed">这份演算已经签发。页面与导出文件都保留签发时的机位值和结论，之后的机位修订不会改写它。</p>
          <p v-else class="feedback">{{ status?.reason }}</p>
          <p v-if="status?.stale && !signed">需要重新演算，签发页才会放行。</p>
        </section>
        <section class="panel run-inputs" data-testid="run-inputs">
          <div class="actions"><h2>{{ signed ? '签发所用的机位值' : '本次演算引用的机位值' }}</h2>
            <StatusPill v-if="signed" tone="good">签发时冻结</StatusPill></div>
          <small v-if="signed">这份演算已签发，下面固定为签发时的机位值；后续机位修订不会改写它。</small>
          <small v-else>演算当时读取的值；机位卡后续改动不会影响这份记录，但会让它失效。</small>
          <table>
            <thead><tr><th scope="col">机位</th><th scope="col">焦距 mm</th><th scope="col">像元 μm</th><th scope="col">赤纬 °</th></tr></thead>
            <tbody><tr v-for="input in runInputs" :key="input.id"><th scope="row">{{ input.name }}</th>
              <td>{{ input.values.focal }}</td><td>{{ input.values.pitch }}</td><td>{{ input.values.dec }}</td></tr></tbody>
          </table>
        </section>
        <ResultPanel :result="shown!.result" />
      </div>
      <section v-else class="panel"><h2>等待演算</h2><p>{{ meta.method }}</p></section>
    </div>
  </main>
</template>
