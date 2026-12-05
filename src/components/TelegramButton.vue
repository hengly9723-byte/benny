<script setup>
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { safeRedirectPath, useAuth } from '../composables/useAuth.js'
import { loadExternalScript } from '../utils/loadScript.js'

const TELEGRAM_SCRIPT_SRC = 'https://oauth.telegram.org/js/telegram-login.js?6'

const props = defineProps({
  mode: {
    type: String,
    default: 'signin',
    validator: (value) => ['signin', 'link'].includes(value),
  },
})

const emit = defineEmits(['error', 'linked'])

const clientId = import.meta.env.VITE_TELEGRAM_CLIENT_ID
const nonce = ref('')
const busy = ref(false)
const ready = ref(false)

const router = useRouter()
const route = useRoute()
const { getTelegramNonce, signInWithTelegram, linkTelegram } = useAuth()

const refreshNonce = async () => {
  try {
    nonce.value = await getTelegramNonce()
  } catch {
    nonce.value = ''
  }
}

onMounted(async () => {
  if (!clientId) {
    if (import.meta.env.DEV) {
      console.info('[auth] TelegramButton hidden: VITE_TELEGRAM_CLIENT_ID is not set in .env.local')
    }
    return
  }

  await Promise.allSettled([
    loadExternalScript(TELEGRAM_SCRIPT_SRC).then(() => {
      ready.value = Boolean(window.Telegram?.Login?.auth)
    }),
    refreshNonce(),
  ])
})

const handleClick = () => {
  if (busy.value) return

  const loginApi = window.Telegram?.Login
  if (!loginApi?.auth) {
    emit('error', new Error('Telegram login is still loading. Please try again.'))
    return
  }

  if (!nonce.value) {
    refreshNonce()
    emit('error', new Error('Preparing Telegram login. Please try again in a moment.'))
    return
  }

  const currentNonce = nonce.value

  // Call Telegram.Login.auth synchronously inside click so popups are not blocked
  loginApi.auth(
    {
      client_id: Number(clientId),
      scope: ['profile'],
      nonce: currentNonce,
    },
    async (result) => {
      nonce.value = ''
      busy.value = true
      try {
        if (!result) return
        if (result.error) {
          emit('error', new Error(result.error))
          return
        }
        if (!result.id_token) {
          emit('error', new Error('Telegram did not return an ID token.'))
          return
        }

        if (props.mode === 'link') {
          const updatedUser = await linkTelegram(result.id_token)
          emit('linked', updatedUser)
        } else {
          await signInWithTelegram(result.id_token)
          await router.push(safeRedirectPath(route.query.redirect))
        }
      } catch (err) {
        emit('error', err)
      } finally {
        busy.value = false
        refreshNonce()
      }
    }
  )
}
</script>

<template>
  <button
    v-if="clientId"
    type="button"
    @click="handleClick"
    :disabled="busy"
    :aria-label="mode === 'link' ? 'Connect Telegram' : 'Continue with Telegram'"
    class="w-10 h-10 border border-line rounded-md flex items-center justify-center bg-background hover:border-hover cursor-pointer transition-colors disabled:opacity-50"
  >
    <i class="bi bi-telegram text-[18px] text-[#229ED9]" aria-hidden="true"></i>
  </button>
</template>
