import { createRouter, createWebHistory } from 'vue-router'
import Home from '../pages/Home.vue'
import About from '../pages/About.vue'
import Support from '../pages/Support.vue'
import Orders from '../pages/Orders.vue'
import SignUp from '../pages/SignUp.vue'
import SignIn from '../pages/SignIn.vue'

const routes = [
  { path: '/', name: 'home', component: Home },
  { path: '/about', name: 'about', component: About },
  { path: '/support', name: 'support', component: Support },
  { path: '/orders', name: 'orders', component: Orders },
  { path: '/signup', name: 'signup', component: SignUp, meta: { guest: true } },
  { path: '/signin', name: 'signin', component: SignIn, meta: { guest: true } },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
})

export default router