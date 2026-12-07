import { defineStore } from 'pinia'
import { shallowRef, onScopeDispose } from 'vue'
import { workspace } from './core/state'
import { watchSharedChanges } from './core/storage'

export const useWorkspace = defineStore('workspace', () => {
  const state = shallowRef(workspace.state())
  const unsubscribe = workspace.subscribe(() => { state.value = workspace.state() })
  // 其他窗口合并或改动共享记录后，本窗口的页面跟着刷新。
  const stopWatching = watchSharedChanges(() => {
    workspace.refresh()
    state.value = workspace.state()
  })
  onScopeDispose(() => { unsubscribe(); stopWatching() })
  function refresh() { state.value = workspace.state() }
  return { state, refresh }
})

export { workspace }
