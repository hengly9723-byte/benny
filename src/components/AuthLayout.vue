<script setup>
import { useRouter } from 'vue-router'
import { motion } from 'motion-v'
import { ArrowLeft } from 'lucide-vue-next'
import google from '../assets/google.svg'
import facebook from '../assets/facebook.svg'

defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, required: true },
  tabLayoutId: { type: String, default: 'auth-tab-underline' },
  showFacebook: { type: Boolean, default: false },
})

const activeTab = defineModel('tab', { default: 'phone' })

const router = useRouter()

const tabs = [
  { id: 'phone', label: 'Phone' },
  { id: 'email', label: 'Email' },
]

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

      <div class="w-full max-w-[390px] m-auto pt-4">
        <h2 class="text-[26px] font-bold tracking-tight text-hover leading-tight">
          {{ title }}
        </h2>
        <p class="text-xs text-neutral-500 mt-1">
          {{ subtitle }}
        </p>

        <!-- Phone / Email Tabs -->
        <div class="flex justify-center gap-12 mt-6 mb-5">
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            @click="activeTab = tab.id"
            class="relative pb-2 text-xs font-medium cursor-pointer transition-colors"
            :class="activeTab === tab.id ? 'text-hover' : 'text-neutral-400 hover:text-primary'"
          >
            {{ tab.label }}
            <motion.div
              v-if="activeTab === tab.id"
              :layout-id="tabLayoutId"
              class="absolute left-0 right-0 bottom-0 h-[1.5px] bg-hover rounded-full"
              :transition="{ type: 'spring', stiffness: 500, damping: 35 }"
            />
          </button>
        </div>

        <slot />

        <!-- Divider -->
        <div class="relative flex items-center justify-center my-4">
          <div class="w-full border-t border-line"></div>
          <span class="absolute bg-background px-3 text-[11px] text-neutral-400">OR</span>
        </div>

        <!-- Social Auth Buttons -->
        <div class="flex justify-center gap-3">
          <button type="button" aria-label="Continue with Google" class="w-10 h-10 border border-line rounded-md flex items-center justify-center hover:bg-neutral-50 cursor-pointer transition-colors">
            <img :src="google" alt="google" viewBox="0 0 24 24" class="w-4 h-4" aria-hidden="true">
          </button>

          <button
            v-if="showFacebook"
            type="button"
            aria-label="Continue with Facebook"
            class="w-10 h-10 border border-line rounded-md flex items-center justify-center hover:bg-neutral-50 cursor-pointer transition-colors"
          >
            <img :src="facebook" alt="facebook" viewBox="0 0 24 24" class="w-4 h-4" aria-hidden="true">
          </button>
        </div>

        <slot name="footer" />
      </div>
    </div>

    <div class="h-full w-[60vw] bg-gray-100 hidden md:flex justify-center items-center">
      <h1 class="text-5xl font-logo font-bold text-center text-primary">Benny.</h1>
    </div>
  </div>
</template>
