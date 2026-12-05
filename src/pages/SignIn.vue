<script setup>
import { ref } from 'vue'
import AuthLayout from '../components/AuthLayout.vue'

const errorMessage = ref('')

const handleError = (err) => {
  errorMessage.value = err?.message || 'Sign in failed.'
}
</script>

<template>
  <AuthLayout
    title="Welcome back!"
    subtitle="Sign in to enjoy a seamless shopping experience."
    @error="handleError"
  >
    <div
      v-if="errorMessage"
      role="alert"
      class="mt-5 rounded-md border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700"
    >
      <p>{{ errorMessage }}</p>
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
