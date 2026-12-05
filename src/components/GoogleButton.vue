<script setup>
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { safeRedirectPath, useAuth } from '../composables/useAuth.js'
import { loadExternalScript } from '../utils/loadScript.js'

const emit = defineEmits(['error'])

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
const buttonRef = ref(null)
const router = useRouter()
const route = useRoute()
const { signInWithGoogle } = useAuth()

const handleCredentialResponse = async (response) => {
  if (!response?.credential) return
  try {
    await signInWithGoogle(response.credential)
    await router.push(safeRedirectPath(route.query.redirect))
  } catch (err) {
    emit('error', err)
  }
}

onMounted(async () => {
  if (!clientId) {
    if (import.meta.env.DEV) {
      console.info('[auth] GoogleButton hidden: VITE_GOOGLE_CLIENT_ID is not set in .env.local')
    }
    return
  }

  try {
    await loadExternalScript('https://accounts.google.com/gsi/client')
    const googleAccounts = window.google?.accounts?.id
    if (!googleAccounts || !buttonRef.value) return

    googleAccounts.initialize({
      client_id: clientId,
      callback: handleCredentialResponse,
    })

    buttonRef.value.innerHTML = ''
    const width = Math.floor(Math.min(buttonRef.value.clientWidth || 360, 400))
    googleAccounts.renderButton(buttonRef.value, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      text: 'continue_with',
      shape: 'rectangular',
      width,
    })
  } catch (err) {
    emit('error', err)
  }
})
</script>

<template>
  <div
    v-if="clientId"
    ref="buttonRef"
    class="w-full flex justify-center min-h-10"
    aria-label="Continue with Google"
  ></div>
</template>
