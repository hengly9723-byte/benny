<script setup>
import { ref } from 'vue'
import AuthLayout from '../components/AuthLayout.vue'

const errorMessage = ref('')

const handleError = (err) => {
  errorMessage.value = err?.message || 'Sign up failed.'
}
</script>

<template>
  <AuthLayout
    title="Create an account"
    subtitle="Get 10% off your first Benny. purchase."
    @error="handleError"
  >
    <div
      v-if="errorMessage"
      role="alert"
      class="mt-5 rounded-md border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700"
    >
      <p>{{ errorMessage }}</p>
    </div>

    <p class="mt-4 text-center text-xs text-neutral-500">
      By continuing you agree to the
      <a href="#" @click.prevent class="underline hover:text-primary">Terms and Conditions</a>
    </p>

    <template #footer>
      <p class="text-xs text-neutral-500 text-center mt-6">
        Already have an account?
        <RouterLink to="/signin" class="text-rose-700 hover:underline font-medium">
          Sign In
        </RouterLink>
      </p>
    </template>
  </AuthLayout>
</template>

<style scoped>
</style>
