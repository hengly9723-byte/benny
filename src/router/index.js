import { createRouter, createWebHistory } from 'vue-router'
import Home from '../pages/Home.vue'
import About from '../pages/About.vue'
import Support from '../pages/Support.vue'
import Orders from '../pages/Orders.vue'
import Account from '../pages/Account.vue'
import SignUp from '../pages/SignUp.vue'
import SignIn from '../pages/SignIn.vue'
import { loadUser, safeRedirectPath, user } from '../composables/useAuth.js'

const routes = [
  { path: '/', name: 'home', component: Home },
  { path: '/about', name: 'about', component: About },
  { path: '/support', name: 'support', component: Support },
  { path: '/orders', name: 'orders', component: Orders, meta: { requiresAuth: true } },
  { path: '/account', name: 'account', component: Account, meta: { requiresAuth: true } },
  { path: '/signup', name: 'signup', component: SignUp, meta: { guest: true } },
  { path: '/signin', name: 'signin', component: SignIn, meta: { guest: true } },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

router.beforeEach(async (to) => {
  await loadUser(Boolean(to.meta.requiresAuth))

  if (to.meta.requiresAuth && !user.value) {
    return {
      path: '/signin',
      query: { redirect: safeRedirectPath(to.fullPath) },
    }
  }

  if (to.meta.guest && user.value) {
    return '/'
  }
})

export default router
