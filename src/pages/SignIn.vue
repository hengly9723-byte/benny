<script setup>
import { ref, reactive } from 'vue'
import AuthLayout from '../components/AuthLayout.vue'
import PhoneField from '../components/PhoneField.vue'
import PasswordField from '../components/PasswordField.vue'

const activeTab = ref('phone')

const form = reactive({
  countryCode: '+855',
  phone: '',
  email: '',
  password: '',
})

const handleSubmit = () => {
  // UI/UX placeholder for future login integration
}
</script>

<template>
  <AuthLayout v-model:tab="activeTab" title="Welcome back!" subtitle="Sign in to enjoy a seamless shopping experience." tab-layout-id="signin-tab-underline" show-facebook
  >
    <form @submit.prevent="handleSubmit" class="space-y-3.5">
      <!-- Mobile phone / Email -->
      <PhoneField
        v-if="activeTab === 'phone'"
        v-model="form.phone"
        v-model:country-code="form.countryCode"
        label="Mobile phone"
      />
      <div v-else>
        <label for="signin-email" class="block text-xs text-neutral-500 mb-1">Email</label>
        <input
          id="signin-email"
          v-model="form.email"
          type="email"
          placeholder="Enter email"
          class="w-full border border-line rounded-md px-3 py-2 text-xs text-primary placeholder:text-neutral-400 bg-transparent focus:outline-none focus:border-hover transition-colors"
        />
      </div>

      <!-- Password -->
      <PasswordField v-model="form.password" />

      <!-- Forgot Password -->
      <div class="flex justify-end">
        <a href="#" @click.prevent class="text-xs text-rose-700 hover:underline">
          Forgot password?
        </a>
      </div>

      <!-- Submit Button -->
      <button
        type="submit"
        class="w-full bg-neutral-900 hover:bg-black text-white text-xs font-semibold py-2.5 rounded-md cursor-pointer transition-colors"
      >
        Login
      </button>
    </form>

    <template #footer>
      <p class="text-xs text-neutral-500 text-center mt-4">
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
