<script setup>
import { ref, computed, useId, onMounted, onUnmounted } from 'vue'
import { ChevronDown } from 'lucide-vue-next'
import cambodiaFlag from '../assets/flag-for-cambodia.svg'
import thailandFlag from '../assets/flag-for-thailand.svg'
import vietnamFlag from '../assets/flag-for-vietnam.svg'
import singaporeFlag from '../assets/flag-for-singapore.svg'
import malaysiaFlag from '../assets/flag-for-malaysia.svg'
import unitedStatesFlag from '../assets/flag-for-united-states.svg'

defineProps({
  label: { type: String, default: 'Telephone' },
  placeholder: { type: String, default: 'Enter mobile phone' },
})

const phone = defineModel({ default: '' })
const countryCode = defineModel('countryCode', { default: '+855' })

const inputId = useId()
const showCountryMenu = ref(false)
const dropdownRef = ref(null)

const countries = [
  { code: '+855', name: 'Cambodia', flag: cambodiaFlag },
  { code: '+66', name: 'Thailand', flag: thailandFlag },
  { code: '+84', name: 'Vietnam', flag: vietnamFlag },
  { code: '+65', name: 'Singapore', flag: singaporeFlag },
  { code: '+60', name: 'Malaysia', flag: malaysiaFlag },
  { code: '+1', name: 'United States', flag: unitedStatesFlag },
]

const selectedCountry = computed(
  () => countries.find((c) => c.code === countryCode.value) || countries[0]
)

const selectCountry = (country) => {
  countryCode.value = country.code
  showCountryMenu.value = false
}

const handleClickOutside = (event) => {
  if (dropdownRef.value && !dropdownRef.value.contains(event.target)) {
    showCountryMenu.value = false
  }
}

onMounted(() => document.addEventListener('click', handleClickOutside))
onUnmounted(() => document.removeEventListener('click', handleClickOutside))
</script>

<template>
  <div>
    <label :for="inputId" class="block text-xs text-neutral-500 mb-1">{{ label }}</label>
    <div class="flex gap-2.5">
      <div ref="dropdownRef" class="relative shrink-0">
        <button type="button" @click="showCountryMenu = !showCountryMenu" class="h-full flex items-center gap-1.5 border border-line rounded-md px-2.5 py-1 text-xs text-primary bg-transparent hover:border-neutral-400 cursor-pointer transition-colors">
          <img :src="selectedCountry.flag" :alt="selectedCountry.name" class="w-[18px] h-[18px] shrink-0 object-contain"/>
          <span>{{ selectedCountry.code }}</span>
          <ChevronDown :size="13" class="text-neutral-400 ml-0.5" />
        </button>

        <ul v-if="showCountryMenu" class="absolute left-0 top-full mt-1 w-44 bg-background border border-line rounded-md shadow-md py-1 z-20">
          <li v-for="country in countries" :key="country.code">
            <button type="button" @click="selectCountry(country)" class="w-full px-3 py-1.5 text-left text-xs text-primary hover:bg-neutral-100 flex items-center justify-between gap-2 cursor-pointer">
              <span class="flex items-center gap-2">
                <img :src="country.flag" :alt="country.name" class="w-4 h-4 shrink-0 object-contain" />
                <span>{{ country.name }}</span>
              </span>
              <span class="text-neutral-400">{{ country.code }}</span>
            </button>
          </li>
        </ul>
      </div>

      <input :id="inputId" v-model="phone" type="tel" :placeholder="placeholder" class="w-full min-w-0 border border-line rounded-md px-3 py-2 text-xs text-primary placeholder:text-neutral-400 bg-transparent focus:outline-none focus:border-hover transition-colors"
      />
    </div>
  </div>
</template>
