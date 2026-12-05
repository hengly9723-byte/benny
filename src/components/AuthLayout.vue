<script setup>
import { useRouter } from 'vue-router'
import { motion } from 'motion-v'
import { ArrowLeft } from 'lucide-vue-next'
import GoogleButton from './GoogleButton.vue'
import TelegramButton from './TelegramButton.vue'

defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, required: true },
  showTelegram: { type: Boolean, default: false },
})

const emit = defineEmits(['error'])

const router = useRouter()

const goBack = () => {
  if (window.history.length > 1) {
    router.back()
  } else {
    router.push('/')
  }
}
</script>

<template>
  <div class="flex h-screen w-full font-primary">
    <div class="relative h-full w-full bg-background overflow-y-auto px-6 py-12 flex flex-col">
      <button
        type="button"
        @click="goBack"
        aria-label="Go back"
        class="absolute top-6 left-6 text-primary hover:text-hover cursor-pointer transition-colors"
      >
        <ArrowLeft :size="20" />
      </button>

      <motion.div
        :initial="{ opacity: 0, y: 10 }"
        :animate="{ opacity: 1, y: 0 }"
        :transition="{ duration: 0.25 }"
        class="w-full max-w-[390px] m-auto pt-4"
      >
        <h2 class="text-[26px] font-bold tracking-tight text-hover leading-tight">
          {{ title }}
        </h2>
        <p class="text-xs text-neutral-500 mt-1">
          {{ subtitle }}
        </p>

        <!-- Social Auth Buttons -->
        <div class="mt-8 flex justify-center gap-3">
          <GoogleButton @error="emit('error', $event)" />
          <TelegramButton v-if="showTelegram" mode="signin" @error="emit('error', $event)" />
        </div>

        <slot />
        <slot name="footer" />
      </motion.div>
    </div>

    <div class="h-full w-[60vw] bg-gray-100 hidden md:flex justify-center items-center">
      <h1 class="text-5xl font-logo font-bold text-center text-primary">Benny.</h1>
    </div>
  </div>
</template>
