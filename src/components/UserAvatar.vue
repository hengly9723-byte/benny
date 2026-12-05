<script setup>
import { computed, ref, watch } from 'vue'

const props = defineProps({
  user: { type: Object, required: true },
  sizeClass: { type: String, default: 'w-8 h-8 text-xs' },
})

const imageFailed = ref(false)

watch(
  () => props.user?.avatar,
  () => {
    imageFailed.value = false
  }
)

const initial = computed(() => {
  const source = props.user?.name?.trim() || props.user?.email?.trim() || '?'
  return source.charAt(0).toUpperCase()
})
</script>

<template>
  <img
    v-if="user?.avatar && !imageFailed"
    :src="user.avatar"
    :alt="user.name || 'Account avatar'"
    referrerpolicy="no-referrer"
    @error="imageFailed = true"
    :class="sizeClass"
    class="rounded-full object-cover border border-line shrink-0"
  />
  <span
    v-else
    :class="sizeClass"
    class="rounded-full bg-primary text-background font-semibold inline-flex items-center justify-center shrink-0 select-none"
    aria-hidden="true"
  >
    {{ initial }}
  </span>
</template>
