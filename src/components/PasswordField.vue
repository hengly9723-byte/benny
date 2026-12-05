<script setup>
import { ref, useId } from 'vue'
import { Eye, EyeOff } from 'lucide-vue-next'

defineProps({
  label: { type: String, default: 'Password' },
  placeholder: { type: String, default: 'Enter password' },
})

const password = defineModel({ default: '' })

const inputId = useId()
const showPassword = ref(false)
</script>

<template>
  <div>
    <label :for="inputId" class="block text-xs text-neutral-500 mb-1">{{ label }}</label>
    <div class="relative">
      <input
        :id="inputId"
        v-model="password"
        :type="showPassword ? 'text' : 'password'"
        :placeholder="placeholder"
        class="w-full border border-line rounded-md px-3 py-2 pr-9 text-xs text-primary placeholder:text-neutral-400 bg-transparent focus:outline-none focus:border-hover transition-colors"
      />
      <button
        type="button"
        @click="showPassword = !showPassword"
        :aria-label="showPassword ? 'Hide password' : 'Show password'"
        class="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-primary cursor-pointer transition-colors"
      >
        <EyeOff v-if="showPassword" :size="15" />
        <Eye v-else :size="15" />
      </button>
    </div>
  </div>
</template>
