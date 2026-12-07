<script setup lang="ts">
import { ref } from 'vue'
import type { Role } from './core/types'
import { meta, roles, routes } from './core/workspace'
import { useWorkspace, workspace } from './store'

const app = useWorkspace()
const error = ref('')
function updateRole(event: Event) {
  error.value = workspace.role((event.target as HTMLSelectElement).value as Role)
}
function merge() {
  error.value = workspace.mergeOffline()
}
</script>

<template>
  <div class="shell">
    <header class="masthead">
      <RouterLink class="brand" to="/"><span class="brand-mark" aria-hidden="true">{{ meta.brand.slice(0, 1) }}</span>{{ meta.brand }}</RouterLink>
      <nav aria-label="业务模块"><RouterLink v-for="(path, index) in routes" :key="path" :to="path">{{ meta.modules[index] }}</RouterLink></nav>
      <label class="switch-role">演示身份<select :value="app.state.role" @change="updateRole">
        <option v-for="item in roles" :key="item.value" :value="item.value">{{ item.label }}</option>
      </select></label>
    </header>
    <div class="workspace-strip">
      <span>{{ app.state.windowName }}</span>
      <span v-if="app.state.offline" class="strip-badge">离线整理</span>
      <span v-if="app.state.pending" class="strip-badge warn">本窗口 {{ app.state.pending }} 条待合并</span>
      <span v-if="app.state.pendingAll > app.state.pending" class="strip-badge">其他窗口 {{ app.state.pendingAll - app.state.pending }} 条待合并</span>
      <div class="actions">
        <button v-if="app.state.pendingAll" class="strip-action" @click="merge">合并离线修订</button>
        <RouterLink class="strip-link" to="/records">整理与合并</RouterLink>
      </div>
    </div>
    <p v-if="error" class="feedback" role="alert">{{ error }}</p>
    <RouterView />
  </div>
</template>
