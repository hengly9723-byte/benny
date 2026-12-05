<script setup>
import { useRoute } from 'vue-router'
import Header from './components/Header.vue'
import Footer from './components/Footer.vue'

const route = useRoute()
</script>

<template>
  <RouterView v-if="route.meta.guest" />
  <template v-else-if="route.matched.length">
    <Header />
    <main>
      <RouterView />
    </main>
    <Footer />
  </template>
</template>