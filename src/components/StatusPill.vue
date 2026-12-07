<script setup lang="ts">
import type { Tone } from '../core/types'
defineProps<{ tone?: Tone }>()
</script>

<template>
  <span class="pill" :class="tone ?? 'neutral'"><slot /></span>
</template>
