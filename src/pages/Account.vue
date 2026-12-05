<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import GoogleButton from '../components/GoogleButton.vue'
import TelegramButton from '../components/TelegramButton.vue'
import UserAvatar from '../components/UserAvatar.vue'
import { useAuth } from '../composables/useAuth.js'

const router = useRouter()
const { user, unlinkGoogle, unlinkTelegram, signOut } = useAuth()

const errorMessage = ref('')
const busy = ref(false)

const handleError = (err) => {
  errorMessage.value = err?.message || 'Something went wrong.'
}

const handleLinked = () => {
  errorMessage.value = ''
}

const runAction = async (action, onDone) => {
  if (busy.value) return
  busy.value = true
  errorMessage.value = ''
  try {
    await action()
    if (onDone) await onDone()
  } catch (err) {
    handleError(err)
  } finally {
    busy.value = false
  }
}

const handleUnlinkGoogle = () => runAction(unlinkGoogle)
const handleUnlinkTelegram = () => runAction(unlinkTelegram)
const handleSignOut = () => runAction(signOut, () => router.push('/'))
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

      <!-- Google Connection -->
      <div class="flex items-center justify-between gap-4 border-b border-line py-5">
        <div class="min-w-0">
          <p class="text-sm font-medium text-hover">Google</p>
          <p v-if="user.googleLinked" class="truncate text-xs text-primary mt-0.5">
            {{ user.email || 'Connected' }}
          </p>
          <p v-else class="text-xs text-primary mt-0.5">
            Connect Google to add an email and backup sign-in.
          </p>
        </div>

        <button
          v-if="user.googleLinked && user.telegramLinked"
          type="button"
          @click="handleUnlinkGoogle"
          :disabled="busy"
          class="shrink-0 rounded-md border border-line px-3 py-1.5 text-xs font-medium text-primary hover:border-hover hover:text-hover cursor-pointer transition-colors disabled:opacity-50"
        >
          Disconnect
        </button>
        <span
          v-else-if="user.googleLinked"
          class="shrink-0 text-xs text-neutral-400"
        >
          Primary
        </span>
        <GoogleButton
          v-else
          mode="link"
          @linked="handleLinked"
          @error="handleError"
        />
      </div>

      <!-- Telegram Connection -->
      <div class="flex items-center justify-between gap-4 border-b border-line py-5">
        <div class="min-w-0">
          <p class="text-sm font-medium text-hover">Telegram</p>
          <p v-if="user.telegramLinked" class="text-xs text-primary mt-0.5">
            {{ user.telegramUsername ? `Connected as @${user.telegramUsername}` : 'Connected' }}
          </p>
          <p v-else class="text-xs text-primary mt-0.5">
            Connect Telegram to sign in with it later.
          </p>
        </div>

        <button
          v-if="user.telegramLinked && user.googleLinked"
          type="button"
          @click="handleUnlinkTelegram"
          :disabled="busy"
          class="shrink-0 rounded-md border border-line px-3 py-1.5 text-xs font-medium text-primary hover:border-hover hover:text-hover cursor-pointer transition-colors disabled:opacity-50"
        >
          Disconnect
        </button>
        <span
          v-else-if="user.telegramLinked"
          class="shrink-0 text-xs text-neutral-400"
        >
          Primary
        </span>
        <TelegramButton
          v-else
          mode="link"
          @linked="handleLinked"
          @error="handleError"
        />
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
