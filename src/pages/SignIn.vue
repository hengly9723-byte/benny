<script setup>
import { ref } from 'vue'
import AuthLayout from '../components/AuthLayout.vue'

const errorMessage = ref('')
const errorCode = ref('')

const handleError = (err) => {
  errorMessage.value = err?.message || 'Sign in failed.'
  errorCode.value = err?.code || ''
}
</script>

<template>
  <AuthLayout
    title="Welcome back!"
    subtitle="Sign in to enjoy a seamless shopping experience."
    show-telegram
    @error="handleError"
  >
    <div
      v-if="errorMessage"
      role="alert"
      class="mt-5 rounded-md border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700"
    >
      <p>{{ errorMessage }}</p>
      <RouterLink
        v-if="errorCode === 'telegram_not_linked'"
        to="/signup"
        class="mt-1.5 inline-block font-medium underline hover:opacity-80"
      >
        Sign up with Google
      </RouterLink>
    </div>

    <template #footer>
      <p class="text-xs text-neutral-500 text-center mt-6">
        Don't have an account?
        <RouterLink to="/signup" class="text-rose-700 hover:underline font-medium">
          Sign Up
        </RouterLink>
      </p>
    </template>
  </AuthLayout>
</template>

<style scoped>
</style>
