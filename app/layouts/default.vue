<script setup lang="ts">
// No `definePageMeta` here: it is a page-only compiler macro. Called from a
// layout it is never transformed, so it runs at runtime and raises NUXT_E1007
// in dev (plus a `nostics` HMR warning per SSR render). Each page declares its
// own middleware via its own `definePageMeta`.

const { user, clear } = useUserSession()
const route = useRoute()
const { t, locale, locales, setLocale } = useI18n()
const { modalVisible: downloadBlockedVisible } = useDownloadGuard()
const {
  public: { appVersion }
} = useRuntimeConfig()

const { connect, disconnect, checkPermission, permissionGranted, subscribeToPush } = useNotifications()

const { data: me } = useFetch('/api/user/me')
const avatarVersion = useState('avatarVersion', () => 0)

const sidebarAvatarSrc = computed(() => {
  const url = me.value?.avatarUrl
  if (url === null || url === undefined || url === '') return undefined
  return `${url}?v=${avatarVersion.value}`
})

const mobileOpen = ref(false)
const mobileSidebarRef = ref<HTMLElement | null>(null)
let previouslyFocused: HTMLElement | null = null

// Page must not scroll behind the mobile drawer (or the blocking dialogs).
useScrollLock(() => mobileOpen.value)
useScrollLock(() => me.value?.mustChangePassword === true || downloadBlockedVisible.value)

// Keep focus inside the open drawer and hand it back to the menu button on close.
watch(mobileOpen, async (open) => {
  if (open) {
    previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    await nextTick()
    mobileSidebarRef.value
      ?.querySelector<HTMLElement>('[data-sidebar-close]')
      ?.focus({ preventScroll: true })
  } else {
    previouslyFocused?.focus({ preventScroll: true })
    previouslyFocused = null
  }
})

function handleSidebarKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    mobileOpen.value = false
    return
  }
  if (e.key !== 'Tab' || mobileSidebarRef.value === null) return
  const focusables = Array.from(
    mobileSidebarRef.value.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => el.offsetParent !== null || el === document.activeElement)
  if (focusables.length === 0) return
  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault()
    last?.focus({ preventScroll: true })
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault()
    first?.focus({ preventScroll: true })
  }
}

const isAdmin = computed(() => user.value?.role === 'admin')
const canSubmit = computed(() => me.value?.canSubmit === true || isAdmin.value)

const localeOptions = computed(() =>
  (locales.value as Array<{ code: string; name: string }>).map((l) => ({
    label: l.name,
    value: l.code
  }))
)

interface NavItem {
  label: string
  icon: string
  to: string
}

const navGroups = computed<Array<{ label: string; items: NavItem[] }>>(() => {
  const main: NavItem[] = [
    { label: t('nav.dashboard'), icon: 'i-lucide-house', to: '/home' },
    { label: t('nav.browse'), icon: 'i-lucide-film', to: '/browse' },
    { label: t('nav.library'), icon: 'i-lucide-library', to: '/library' }
  ]
  if (canSubmit.value) {
    main.push({ label: t('nav.submit'), icon: 'i-lucide-plus-circle', to: '/dashboard/submit' })
  }
  main.push(
    { label: t('nav.downloads'), icon: 'i-lucide-download', to: '/dashboard/downloads' },
    { label: t('nav.wishlist'), icon: 'i-lucide-heart', to: '/dashboard/wishlist' }
  )

  const groups: Array<{ label: string; items: NavItem[] }> = [{ label: t('nav.sectionMain'), items: main }]
  if (isAdmin.value) {
    groups.push({
      label: t('nav.sectionAdmin'),
      items: [
        { label: t('nav.requests'), icon: 'i-lucide-message-square', to: '/admin/requests' },
        { label: t('nav.users'), icon: 'i-lucide-users', to: '/admin/users' },
        { label: t('nav.trackers'), icon: 'i-lucide-satellite-dish', to: '/admin/trackers' },
        { label: t('nav.indexers'), icon: 'i-lucide-server', to: '/admin/indexers' },
        { label: t('nav.ranking'), icon: 'i-lucide-sliders-horizontal', to: '/admin/ranking' },
        { label: t('nav.bruteForce'), icon: 'i-lucide-shield', to: '/admin/brute-force' },
        { label: t('nav.sessions'), icon: 'i-lucide-monitor', to: '/admin/sessions' },
        { label: t('nav.logs'), icon: 'i-lucide-activity', to: '/admin/logs' },
        { label: t('nav.settings'), icon: 'i-lucide-settings', to: '/admin/settings' }
      ]
    })
  }
  return groups
})

function isActiveLink(to: string): boolean {
  return route.path === to || (to !== '/home' && route.path.startsWith(to))
}

const { isDark, toggleTheme } = useThemeToggle()

onMounted(() => {
  connect()
  checkPermission()
  if (permissionGranted.value) {
    void subscribeToPush()
  }

  const redirect = route.query.redirect
  if (typeof redirect === 'string' && redirect.length > 0 && redirect.startsWith('/') && !redirect.startsWith('//')) {
    void navigateTo(redirect, { replace: true })
  }
})

onUnmounted(() => {
  disconnect()
})

async function handleLogout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await clear()
  await navigateTo('/login')
}

watch(
  () => route.path,
  () => {
    mobileOpen.value = false
  }
)
</script>

<template>
  <div class="bg-main min-h-screen flex flex-col">
    <!-- Mobile header (data-mobile-header: measured by pages that pin sticky bars below it) -->
    <div
      data-mobile-header
      class="lg:hidden sticky top-0 z-30 flex h-14 items-center justify-between border-b border-zinc-200 bg-white/85 px-4 backdrop-blur-md dark:border-white/10 dark:bg-zinc-900/80"
    >
      <button
        type="button"
        aria-label="Menu"
        class="flex size-11 items-center justify-center rounded-xl hover:bg-zinc-100 text-zinc-600 dark:text-zinc-400 dark:hover:bg-white/5"
        @click="mobileOpen = true"
      >
        <UIcon name="i-lucide-menu" class="size-5" />
      </button>

      <NuxtLink to="/home" class="flex items-center gap-2 text-3xl font-black text-gradient">
        <img src="/logo.svg" alt="" class="size-9" />
        Lode
      </NuxtLink>

      <div class="flex items-center gap-1">
        <NotificationDropdown />
        <button
          type="button"
          :aria-label="isDark ? t('theme.light') : t('theme.dark')"
          class="flex size-11 items-center justify-center rounded-xl hover:bg-zinc-100 text-zinc-600 dark:text-zinc-400 dark:hover:bg-white/5"
          @click="toggleTheme"
        >
          <UIcon :name="isDark ? 'i-lucide-sun' : 'i-lucide-moon'" class="size-5" />
        </button>
      </div>
    </div>

    <!-- Mobile overlay -->
    <div v-if="mobileOpen" class="mobile-overlay lg:hidden" @click="mobileOpen = false" />

    <!-- Mobile sidebar: left-edge drawer, flush to the viewport edge -->
    <div
      ref="mobileSidebarRef"
      class="mobile-sidebar sidebar lg:hidden"
      :class="{ open: mobileOpen }"
      :inert="!mobileOpen"
      role="dialog"
      aria-modal="true"
      aria-label="Menu"
      @keydown="handleSidebarKeydown"
    >
      <div class="flex h-full flex-col">
        <div class="mb-4 flex items-center justify-between p-4">
          <NuxtLink to="/home" class="flex items-center gap-2.5 text-4xl font-black text-gradient">
            <img src="/logo.svg" alt="" class="size-10" />
            Lode
          </NuxtLink>
          <button
            type="button"
            data-sidebar-close
            aria-label="Close"
            class="flex size-11 items-center justify-center rounded-xl hover:bg-zinc-100 text-zinc-500 dark:hover:bg-white/5"
            @click="mobileOpen = false"
          >
            <UIcon name="i-lucide-x" class="size-5" />
          </button>
        </div>

        <nav class="sidebar-scroll min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain">
          <div v-for="group in navGroups" :key="group.label" class="px-4">
            <p class="mb-2 px-3 text-[11px] font-semibold tracking-widest text-zinc-400 uppercase">
              {{ group.label }}
            </p>
            <div class="space-y-1">
              <NuxtLink
                v-for="item in group.items"
                :key="item.to"
                :to="item.to"
                class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150"
                :class="
                  isActiveLink(item.to)
                    ? 'nav-link-active font-semibold'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white'
                "
              >
                <UIcon :name="item.icon" class="size-5 shrink-0" />
                {{ item.label }}
              </NuxtLink>
            </div>
          </div>
        </nav>

        <div
          class="mx-4 mb-4 mt-4 space-y-0.5 rounded-2xl border border-zinc-200 bg-zinc-50 p-2.5 dark:border-white/10 dark:bg-white/5"
        >
          <USelect
            :model-value="locale"
            :items="localeOptions"
            size="sm"
            variant="none"
            leading-icon="i-lucide-globe"
            class="w-full"
            :ui="{
              base: 'w-full rounded-xl px-0 py-2.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/5',
              leading: 'ps-2',
              leadingIcon: 'size-5 text-zinc-600 dark:text-zinc-400',
              value: 'ps-10 text-sm font-medium leading-5 text-zinc-600 dark:text-zinc-400',
              placeholder: 'ps-10 text-sm font-medium leading-5 text-zinc-600 dark:text-zinc-400',
              item: 'text-sm font-medium',
              trailing: 'pe-2',
              content: 'rounded-xl border border-zinc-200 bg-white shadow-lg dark:border-white/10 dark:bg-zinc-900'
            }"
            @update:model-value="setLocale($event as 'pl' | 'en' | 'de' | 'fr' | 'es' | 'pt-BR')"
          />
          <NuxtLink
            to="/user"
            class="flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-zinc-100 dark:hover:bg-white/5"
          >
            <UAvatar :src="sidebarAvatarSrc" :alt="user?.username" size="sm" />
            <div class="flex-1 min-w-0">
              <p class="truncate text-sm font-medium text-zinc-900 dark:text-white">
                {{ user?.username }}
              </p>
              <p class="text-xs capitalize text-zinc-500 dark:text-zinc-400">
                {{ user?.role }}
              </p>
            </div>
          </NuxtLink>
          <button
            type="button"
            class="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white"
            @click="handleLogout"
          >
            <UIcon name="i-lucide-log-out" class="size-5 shrink-0" />
            {{ t('auth.signOut') }}
          </button>
        </div>
      </div>
    </div>

    <!-- Desktop sidebar -->
    <aside class="sidebar fixed z-20 hidden h-full w-64 flex-col overflow-hidden lg:flex">
      <NuxtLink to="/home" class="mb-5 flex items-center gap-2.5 px-5 pt-5 text-4xl font-black text-gradient">
        <img src="/logo.svg" alt="" class="size-10" />
        Lode
      </NuxtLink>

      <nav class="sidebar-scroll min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain">
        <div v-for="group in navGroups" :key="group.label" class="px-5">
          <p class="mb-2 px-3 text-[11px] font-semibold tracking-widest text-zinc-400 uppercase">
            {{ group.label }}
          </p>
          <div class="space-y-1">
            <NuxtLink
              v-for="item in group.items"
              :key="item.to"
              :to="item.to"
              class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-150"
              :class="
                isActiveLink(item.to)
                  ? 'nav-link-active font-semibold'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white'
              "
            >
              <UIcon :name="item.icon" class="size-5 shrink-0" />
              {{ item.label }}
            </NuxtLink>
          </div>
        </div>
      </nav>

      <div
        class="mx-5 mb-5 mt-6 space-y-0.5 rounded-2xl border border-zinc-200 bg-zinc-50 p-2.5 dark:border-white/10 dark:bg-white/5"
      >
        <NotificationDropdown :sidebar="true" />

        <button
          type="button"
          class="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white"
          @click="toggleTheme"
        >
          <UIcon :name="isDark ? 'i-lucide-sun' : 'i-lucide-moon'" class="size-5 shrink-0" />
          {{ isDark ? t('theme.light') : t('theme.dark') }}
        </button>


        <USelect
          :model-value="locale"
          :items="localeOptions"
          size="sm"
          variant="none"
          leading-icon="i-lucide-globe"
          class="w-full"
          :ui="{
            base: 'w-full rounded-xl px-0 py-2.5 text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-white/5',
            leading: 'ps-2',
            leadingIcon: 'size-5 text-zinc-600 dark:text-zinc-400',
            value: 'ps-10 text-sm font-medium leading-5 text-zinc-600 dark:text-zinc-400',
            placeholder: 'ps-10 text-sm font-medium leading-5 text-zinc-600 dark:text-zinc-400',
            item: 'text-sm font-medium',
            trailing: 'pe-2',
            content: 'rounded-xl border border-zinc-200 bg-white shadow-lg dark:border-white/10 dark:bg-zinc-900'
          }"
          @update:model-value="setLocale($event as 'pl' | 'en' | 'de' | 'fr' | 'es' | 'pt-BR')"
        />
        <NuxtLink
          to="/user"
          class="flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-zinc-100 dark:hover:bg-white/5"
        >
          <UAvatar :src="sidebarAvatarSrc" :alt="user?.username" size="sm" />
          <div class="flex-1 min-w-0">
            <p class="truncate text-sm font-medium text-zinc-900 dark:text-white">
              {{ user?.username }}
            </p>
            <p class="text-xs capitalize text-zinc-500 dark:text-zinc-400">
              {{ user?.role }}
            </p>
          </div>
        </NuxtLink>
        <button
          type="button"
          class="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/5 dark:hover:text-white"
          @click="handleLogout"
        >
          <UIcon name="i-lucide-log-out" class="size-5 shrink-0" />
          {{ t('auth.signOut') }}
        </button>
      </div>
    </aside>

    <!-- Main content -->
    <main class="flex-1 lg:ml-64 p-4 lg:p-6">
      <slot />
      <PwaInstallPrompt />
      <PwaIOSInstallBanner />
    </main>

    <!-- Blocking dialog until the temporary password is changed -->
    <ForcePasswordModal v-if="me?.mustChangePassword" @changed="refreshNuxtData()" />

    <!-- Blocking dialog when a download is attempted but the download client is unavailable -->
    <ServiceHealthModal v-if="downloadBlockedVisible" service="qbittorrent" />

    <!-- Footer -->
    <footer class="footer py-4 text-center text-xs text-zinc-400 dark:text-zinc-600">
      Lode v{{ appVersion }} · &copy;
      <NuxtLink
        to="https://github.com/Nort1346/Lode"
        target="_blank"
        rel="noopener"
        class="hover:text-zinc-600 dark:hover:text-zinc-400 transition-colors"
        >Nort1346</NuxtLink
      >
    </footer>
  </div>
</template>
