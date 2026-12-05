<script setup>
import { motion } from 'motion-v'
import {UserRound, ShoppingCart, Bell, Heart} from 'lucide-vue-next'
import UserAvatar from './UserAvatar.vue'
import { useAuth } from '../composables/useAuth.js'
import Marquee from './Marquee.vue'

const { user } = useAuth()

const links = [
  { to: '/', label: 'Home' },
  { to: '/orders', label: 'Orders'},
  { to: '/about', label: 'About' },
  { to: '/support', label: 'Support'},
]
</script>

<template>
  <div  class="sticky top-0 left-0 z-50 w-full">

    <Marquee/>
    <header class="flex justify-between items-center h-16 w-full px-8 border-b border-line bg-background">
      <nav class="flex gap-6 text-primary font-main">
        <RouterLink
          v-for="link in links"
          :key="link.to"
          :to="link.to"
          v-slot="{ isExactActive }"
          class="group relative pb-1 hover:text-hover">
          {{ link.label }}
  
          <motion.div
            v-if="isExactActive"
            layout-id="underline"
            class="absolute left-0 right-0 bottom-0 h-0.5 bg-primary rounded-full group-hover:bg-black"
            :transition="{ type: 'spring', stiffness: 500, damping: 35 }"
          />
        </RouterLink>
      </nav>
  
      <RouterLink class="fixed right-1/2" to="/">
          <h1 class="text-lg font-logo font-bold text-center text-primary">Benny.</h1>
      </RouterLink>
  
      <div class="flex justify-center items-center h-auto gap-6 w-auto ">
          <!-- <button class="text-md text-primary hover:text-hover font-secondary cursor-pointer">ខ្មែរ</button> -->
          <button>
              <Bell :size="20" class="text-primary hover:text-hover cursor-pointer"/>
          </button>
          <button>
              <Heart :size="20" class="text-primary hover:text-hover cursor-pointer"/>
          </button>
          <button>
              <ShoppingCart :size="20" class="text-primary hover:text-hover cursor-pointer"/>
          </button>
          <RouterLink v-if="user" to="/account" aria-label="Account" class="flex items-center">
              <UserAvatar :user="user" size-class="w-8 h-8 text-xs" />
          </RouterLink>
          <RouterLink v-else to="/signin" aria-label="Sign in" class="flex items-center">
              <UserRound :size="20" class="text-primary hover:text-hover cursor-pointer" />
          </RouterLink>
      </div>
    </header>
  </div>
</template>