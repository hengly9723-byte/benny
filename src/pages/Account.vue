<script setup>
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import UserAvatar from '../components/UserAvatar.vue'
import { useAuth } from '../composables/useAuth.js'

const router = useRouter()
const { user, signOut } = useAuth()

const errorMessage = ref('')
const busy = ref(false)

watch(user, (currentUser) => {
  if (!currentUser) {
    router.replace('/signin')
  }
})

const handleSignOut = async () => {
  if (busy.value) return
  busy.value = true
  errorMessage.value = ''
  try {
    await signOut()
    await router.push('/signin')
  } catch (err) {
    errorMessage.value = err?.message || 'Something went wrong.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="min-h-[calc(100vh-4rem)] w-full bg-background px-6 py-12 font-primary">
    <div v-if="user" class="mx-auto w-full max-w-md rounded-xl border border-line bg-background p-6">
      <!-- Profile -->
      <div class="flex items-center gap-4 border-b border-line pb-5">
        <UserAvatar :user="user" size-class="w-14 h-14 text-lg" />
        <div class="min-w-0">
          <h1 class="truncate text-base font-bold text-hover">{{ user.name }}</h1>
          <p class="truncate text-xs text-primary">
            {{ user.email || (user.telegramUsername ? `@${user.telegramUsername}` : 'Telegram account') }}
          </p>
        </div>
      </div>

      <!-- Sign-in Method -->
      <div class="flex items-center justify-between gap-4 border-b border-line py-5">
        <span class="text-sm font-medium text-hover">Signed in with</span>
        <span class="inline-flex items-center gap-2 text-xs font-medium text-primary">
          <i
            v-if="user.provider === 'telegram'"
            class="bi bi-telegram text-[15px] text-[#229ED9]"
            aria-hidden="true"
          ></i>
          <i
            v-else
            class="bi bi-google text-[14px]"
            aria-hidden="true"
          ></i>
          {{ user.provider === 'google' ? 'Google' : 'Telegram' }}
        </span>
      </div>

      <!-- Error Alert -->
      <div
        v-if="errorMessage"
        role="alert"
        class="mt-4 rounded-md border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700"
      >
        {{ errorMessage }}
      </div>

      <!-- Sign Out -->
      <div class="pt-5">
        <button
          type="button"
          @click="handleSignOut"
          :disabled="busy"
          class="w-full rounded-md border border-line py-2.5 text-xs font-semibold text-primary hover:border-hover hover:text-hover cursor-pointer transition-colors disabled:opacity-50"
        >
          Sign out
        </button>
      </div>
    </div>
  </div>
</template>
