import { vReveal } from '~/directives/reveal'
import { vFlip } from '~/directives/flip'

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.directive('reveal', vReveal)
  nuxtApp.vueApp.directive('flip', vFlip)
})
