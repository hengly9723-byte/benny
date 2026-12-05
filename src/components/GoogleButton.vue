<script setup>
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { safeRedirectPath, useAuth } from '../composables/useAuth.js'
import { loadExternalScript } from '../utils/loadScript.js'

const props = defineProps({
  mode: {
    type: String,
    default: 'signin',
    validator: (value) => ['signin', 'link'].includes(value),
  },
})

const emit = defineEmits(['error', 'linked'])

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
const buttonRef = ref(null)
const router = useRouter()
const route = useRoute()
const { signInWithGoogle, linkGoogle } = useAuth()

const handleCredentialResponse = async (response) => {
  if (!response?.credential) return
  try {
    if (props.mode === 'link') {
      const updatedUser = await linkGoogle(response.credential)
      emit('linked', updatedUser)
    } else {
      await signInWithGoogle(response.credential)
      await router.push(safeRedirectPath(route.query.redirect))
    }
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
    googleAccounts.renderButton(buttonRef.value, {
      type: 'icon',
      shape: 'square',
      size: 'large',
      theme: 'outline',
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
    class="w-10 h-10 flex items-center justify-center"
    :aria-label="mode === 'link' ? 'Connect Google' : 'Continue with Google'"
  ></div>
</template>
