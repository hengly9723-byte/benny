<script setup>
import { ref, reactive } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import AuthLayout from '../components/AuthLayout.vue'
import PhoneField from '../components/PhoneField.vue'
import PasswordField from '../components/PasswordField.vue'

const activeTab = ref('phone')

const provinces = [
  'Phnom Penh',
  'Siem Reap',
  'Preah Sihanouk',
  'Battambang',
  'Kandal',
  'Kampong Cham',
  'Kampong Speu',
  'Kampong Thom',
  'Kampong Chhnang',
  'Kampot',
  'Kep',
  'Takeo',
  'Prey Veng',
  'Svay Rieng',
  'Banteay Meanchey',
  'Pursat',
  'Kratie',
  'Koh Kong',
  'Mondulkiri',
  'Ratanakiri',
  'Stung Treng',
  'Oddar Meanchey',
  'Pailin',
  'Tbong Khmum',
  'Preah Vihear',
]

const form = reactive({
  gender: '',
  firstName: '',
  lastName: '',
  countryCode: '+855',
  phone: '',
  email: '',
  password: '',
  province: '',
  agreed: false,
})

const handleSubmit = () => {
  // UI/UX placeholder for future registration integration
}
</script>

<template>
  <AuthLayout v-model:tab="activeTab" title="Create an account" subtitle="Get 10% off your first Benny. purchase." tab-layout-id="signup-tab-underline">
    <form @submit.prevent="handleSubmit" class="space-y-3.5">
      <!-- Gender -->
      <div>
        <span class="block text-xs text-neutral-500 mb-1.5">Gender</span>
        <div class="flex items-center gap-6">
          <label class="flex items-center gap-2 text-xs text-primary cursor-pointer select-none">
            <input
              v-model="form.gender"
              type="radio"
              name="gender"
              value="male"
              class="w-3.5 h-3.5 accent-neutral-900 cursor-pointer"
            />
            <span>Male</span>
          </label>

          <label class="flex items-center gap-2 text-xs text-primary cursor-pointer select-none">
            <input
              v-model="form.gender"
              type="radio"
              name="gender"
              value="female"
              class="w-3.5 h-3.5 accent-neutral-900 cursor-pointer"
            />
            <span>Female</span>
          </label>
        </div>
      </div>

      <!-- First Name / Last Name -->
      <div class="grid grid-cols-2 gap-3">
        <div>
          <label for="first-name" class="block text-xs text-neutral-500 mb-1">First Name</label>
          <input
            id="first-name"
            v-model="form.firstName"
            type="text"
            placeholder="Enter first name"
            class="w-full border border-line rounded-md px-3 py-2 text-xs text-primary placeholder:text-neutral-400 bg-transparent focus:outline-none focus:border-hover transition-colors"
          />
        </div>

        <div>
          <label for="last-name" class="block text-xs text-neutral-500 mb-1">Last Name</label>
          <input
            id="last-name"
            v-model="form.lastName"
            type="text"
            placeholder="Enter last name"
            class="w-full border border-line rounded-md px-3 py-2 text-xs text-primary placeholder:text-neutral-400 bg-transparent focus:outline-none focus:border-hover transition-colors"
          />
        </div>
      </div>

      <!-- Telephone / Email -->
      <PhoneField
        v-if="activeTab === 'phone'"
        v-model="form.phone"
        v-model:country-code="form.countryCode"
        label="Telephone"
      />
      <div v-else>
        <label for="signup-email" class="block text-xs text-neutral-500 mb-1">Email</label>
        <input
          id="signup-email"
          v-model="form.email"
          type="email"
          placeholder="Enter email"
          class="w-full border border-line rounded-md px-3 py-2 text-xs text-primary placeholder:text-neutral-400 bg-transparent focus:outline-none focus:border-hover transition-colors"
        />
      </div>

      <!-- Password -->
      <PasswordField v-model="form.password" />

      <!-- City/Province -->
      <div>
        <label for="province" class="block text-xs text-neutral-500 mb-1">City/Province (Cambodia)</label>
        <div class="relative">
          <select
            id="province"
            v-model="form.province"
            class="w-full appearance-none border border-line rounded-md px-3 py-2 pr-9 text-xs bg-background focus:outline-none focus:border-hover cursor-pointer transition-colors"
            :class="form.province ? 'text-primary' : 'text-neutral-400'"
          >
            <option value="" disabled></option>
            <option v-for="province in provinces" :key="province" :value="province" class="text-primary">
              {{ province }}
            </option>
          </select>
          <ChevronDown
            :size="14"
            class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400"
          />
        </div>
      </div>

      <!-- Terms & Conditions -->
      <label class="flex items-center gap-2 pt-0.5 text-xs text-neutral-600 cursor-pointer select-none">
        <input
          v-model="form.agreed"
          type="checkbox"
          class="w-3.5 h-3.5 rounded border-line accent-neutral-900 cursor-pointer"
        />
        <span>
          I have read and agree to the
          <a href="#" @click.prevent class="text-blue-600 underline hover:text-blue-700">
            Terms and Conditions
          </a>
        </span>
      </label>

      <!-- Submit Button -->
      <button
        type="submit"
        class="w-full bg-neutral-900 hover:bg-black text-white text-xs font-semibold tracking-wider uppercase py-2.5 rounded-md cursor-pointer transition-colors mt-1"
      >
        REGISTER
      </button>
    </form>

    <template #footer>
      <p class="text-xs text-neutral-500 text-center mt-4">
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
