<script setup lang="ts">
import { computed } from 'vue'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import SectionHead from '../components/SectionHead.vue'
import StatusPill from '../components/StatusPill.vue'

const app = useWorkspace()
const summary = computed(() => app.state.lastMerge)
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[0]" hint="核对本批机位卡的修订、合并结果和签发凭证。" />
    <div class="overview-grid">
      <section class="panel" data-testid="merge-status">
        <h2>离线整理与合并</h2>
        <div class="offline-state">
          <StatusPill :tone="app.state.offline ? 'warn' : 'good'">{{ app.state.offline ? '离线整理' : '在线' }}</StatusPill>
          <span>{{ app.state.windowName }} · {{ app.state.pending }} 条待合并</span>
        </div>
        <p v-if="summary">{{ summary.message }}<br /><small>{{ rowTime(summary.at) }} · 合并前 {{ summary.before.items }} 条机位 / {{ summary.before.runs }} 份演算</small></p>
        <p v-else>还没有合并记录。带队与复核员各自离线整理后，到「{{ meta.modules[1] }}」合并。</p>
        <RouterLink class="app-link" to="/records">前往{{ meta.modules[1] }}</RouterLink>
      </section>
      <section class="panel">
        <h2>冲突待核对</h2>
        <p v-if="!app.state.conflicts.length">当前没有跨窗口冲突。</p>
        <ul v-else class="audit-list">
          <li v-for="conflict in app.state.conflicts" :key="conflict.id">
            <strong>{{ conflict.itemName }}</strong>
            <small>{{ conflict.fieldKey }} · 采用 {{ conflict.resolvedValue }} · {{ conflict.resolvedEvidence || '未留依据' }}</small>
          </li>
        </ul>
      </section>
    </div>
    <div class="overview-grid">
      <section class="panel"><h2>工作区进度</h2><p>{{ app.state.localItems.length }} 条{{ meta.unit }} · {{ app.state.localRuns.length }} 份演算 · {{ app.state.handoffs.length }} 份已签发交接凭证</p>
        <RouterLink class="app-link" to="/handoff">查看{{ meta.modules[3] }}</RouterLink>
      </section>
      <section class="panel"><h2>今日工作</h2><p>{{ meta.scenario }}</p><ol class="inline-list"><li v-for="step in meta.playbook.slice(0, 3)" :key="step">{{ step }}</li></ol></section>
    </div>
    <section class="panel">
      <div class="actions"><h2>最近更新</h2><AppButton @click="workspace.refresh()">刷新</AppButton></div>
      <ul class="audit-list">
        <li v-for="entry in app.state.audits.slice(0, 8)" :key="entry.id">
          <strong>{{ entry.summary }}</strong>
          <small>{{ rowTime(entry.at) }}<span v-if="entry.windowName"> · {{ entry.windowName }}</span></small>
        </li>
        <li v-if="!app.state.audits.length"><small>暂无修订记录。</small></li>
      </ul>
    </section>
  </main>
</template>
