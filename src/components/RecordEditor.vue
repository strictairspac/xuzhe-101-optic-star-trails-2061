<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { fields } from '../domain/records'
import type { Item } from '../core/types'
import FieldInput from './FieldInput.vue'

const props = defineProps<{
  source: Item
  onSave: (item: Item, evidence: string) => string
  onRemove: (id: string, evidence: string) => string
}>()
const emit = defineEmits<{ close: [] }>()
const item = ref({ ...props.source, values: { ...props.source.values } })
const evidence = ref('')
const confirm = ref(false)
const error = ref('')
const dialog = ref<HTMLElement>()
let previous: HTMLElement | null
onMounted(() => {
  previous = document.activeElement as HTMLElement | null
  dialog.value?.querySelector('input')?.focus()
})
onBeforeUnmount(() => { previous?.focus() })
function finish(message: string) {
  if (message) error.value = message
  else emit('close')
}
function save() {
  finish(props.onSave(item.value, evidence.value))
}
function remove() {
  if (!confirm.value) { confirm.value = true; return }
  finish(props.onRemove(item.value.id, evidence.value))
}
</script>

<template>
  <div class="edit-layer" @keydown.esc="$emit('close')">
    <section ref="dialog" class="edit-sheet" role="dialog" aria-modal="true" aria-labelledby="editor-heading">
      <div class="editor-title"><h2 id="editor-heading">{{ source.id ? '编辑记录' : '新增记录' }}</h2><AppButton @click="$emit('close')">关闭</AppButton></div>
      <form class="form-grid" novalidate @submit.prevent="save">
        <label class="field"><span>记录名称</span><input v-model="item.name" /></label>
        <label class="field"><span>记录分组</span><input v-model="item.group" /></label>
        <div class="form-grid compact"><FieldInput v-for="field in fields" :key="field.key" :field="field"
          :value="item.values[field.key] ?? ''" @change="item.values[field.key] = $event" /></div>
        <label class="field"><span>备注</span><textarea v-model="item.note" rows="2" /></label>
        <label class="field"><span>现场依据<small>罗盘读数、星图截图或测距记录</small></span>
          <textarea v-model="evidence" rows="2" placeholder="例如：罗盘读数 32°，桥头实测" /></label>
        <p v-if="error" class="feedback" role="alert">{{ error }}</p>
        <div class="actions action-row"><AppButton primary type="submit">保存记录</AppButton>
          <AppButton v-if="source.id" @click="remove">{{ confirm ? '确认删除' : '删除记录' }}</AppButton>
        </div>
      </form>
    </section>
  </div>
</template>
