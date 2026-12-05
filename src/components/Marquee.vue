<script setup>
const messages = [
  'Free delivery for orders over $40',
  'Same-day delivery in Phnom Penh: order by 11AM',
  'Spend minimum $50 per bill for Membership',
]

const trackItems = Array.from({ length: 3 }, () => messages).flat()
</script>

<template>
  <div class="w-full h-8 bg-black text-white overflow-hidden flex items-center font-primary text-xs">
    <div class="marquee-track flex w-max items-center cursor-default select-none hover:[animation-play-state:paused]">
      <div
        v-for="copy in 2"
        :key="copy"
        class="flex shrink-0 items-center gap-40 pr-12"
        :aria-hidden="copy === 2 || undefined"
      >
        <span v-for="(item, index) in trackItems" :key="`${copy}-${index}`" class="whitespace-nowrap">
          {{ item }}
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.marquee-track {
  animation: marquee 35s linear infinite;
}

@keyframes marquee {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-50%);
  }
}

@media (prefers-reduced-motion: reduce) {
  .marquee-track {
    animation: none;
  }
}
</style>