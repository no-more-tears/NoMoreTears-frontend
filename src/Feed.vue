<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import {
  ArrowUpRight,
  ChevronDown,
  LogOut,
  Settings,
  CircleHelp,
  UserRound,
  Hammer,
  HeartHandshake,
  ShieldCheck,
  Moon,
  Sun
} from 'lucide-vue-next'

import ClientRequests from './components/ClientRequests.vue'
import MasterWorkspace from './components/MasterWorkspace.vue'
import TrustPanel from './components/TrustPanel.vue'
import SupportWorkspace from './components/SupportWorkspace.vue'
import NotificationBell from './components/NotificationBell.vue'
import AdminPanel from './components/AdminPanel.vue'
import { masters } from './services/masters.js'
import { primaryRole } from './utils/roles.js'

const props = defineProps({
  theme: String,
  user: Object
})

const emit = defineEmits([
  'navigate',
  'logout',
  'toggle-theme'
])

const opened = ref(false)
const activeSection = ref('feed')
const menu = ref(null)const role = computed(() => primaryRole(props.user))

const RoleIcon = computed(() => ({
  master: Hammer,
  support: HeartHandshake,
  admin: ShieldCheck,
  client: null
})[role.value])

const initials = computed(() =>
  (props.user?.username || 'К')[0].toUpperCase()
)

const masterAction = computed(() => ({
  admin: 'Верифікація майстрів',
  support: 'Верифікація майстрів',
  master: 'Кабінет майстра',
  client: 'Стати майстром'
})[role.value])

const avatarUrl = ref('')

watch(() => props.user?.id, async (id, _, onCleanup) => {
  let cancelled = false
  let objectUrl = ''
  avatarUrl.value = ''

  onCleanup(() => {
    cancelled = true
    if (objectUrl) URL.revokeObjectURL(objectUrl)
  })

  if (!id) return

  try {
    const blob = await masters.photo(id)
    if (cancelled || !blob.size) return
    objectUrl = URL.createObjectURL(blob)
    avatarUrl.value = objectUrl
  } catch {  }
}, { immediate: true })

function outside(e) {
  if (menu.value && !menu.value.contains(e.target)) {
    opened.value = false
  }
}

function escape(e) {
  if (e.key === 'Escape') {
    opened.value = false
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', outside)
  document.addEventListener('keydown', escape)
})

onUnmounted(() => {
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('keydown', escape)
})
</script>

<template>
  <div class="feed-shell">
    <header class="feed-header">
      <div class="feed-header-inner wrap">
        <a
          href="/"
          class="auth-brand"
          @click.prevent="emit('navigate','/')"
        >
          <img src="/logo.png" alt="" />
          NoMoreTears<span>.</span>
        </a>

        <nav class="feed-nav">
          <a
            href="/feed"
            :class="{ active: activeSection === 'feed' }"
            @click.prevent="activeSection = 'feed'"
          >
            Стрічка
          </a>
          <a v-if="role === 'admin'" href="/feed" :class="{ active: activeSection === 'admin' }" @click.prevent="activeSection = 'admin'">Панель керування</a>
        </nav>

        <div class="feed-header-actions">
          <button
            class="feed-master"
            @click="emit('navigate', role === 'client' ? '/become-master' : '/masters')"
          >
            {{ masterAction }}
            <ArrowUpRight :size="16" />
          </button>

          <NotificationBell @navigate="emit('navigate', $event)" />

          <button
            class="feed-icon-button"
            :aria-label="theme==='dark'?'Світла тема':'Темна тема'"
            @click="emit('toggle-theme')"
          >
            <Sun v-if="theme==='dark'" :size="19" />
            <Moon v-else :size="19" />
          </button>

          <div class="account-anchor" ref="menu">
            <button
              class="account-trigger"
              :aria-expanded="opened"
              aria-label="Меню акаунту"
              @click="opened=!opened"
            >
              <img
                v-if="avatarUrl"
                :src="avatarUrl"
                @error="avatarUrl = ''"
                alt="Аватар"
              />

              <span v-else class="account-initial">
                {{initials}}
              </span>

              <ChevronDown
                :size="15"
                :class="{'chevron-open':opened}"
              />
            </button>

            <Transition name="account-pop">
              <div v-if="opened" class="account-popup">
                <div class="account-heading">
                  Акаунт
                </div>

                <div class="account-identity">
                  <div class="account-large-avatar">
                    <img
                      v-if="avatarUrl"
                      :src="avatarUrl"
                @error="avatarUrl = ''"
                      alt="Аватар"
                    />

                    <span v-else>
                      {{initials}}
                    </span>
                  </div>

                  <div class="account-details">
                    <div class="account-login">
                      {{user?.username || 'Користувач'}}

                      <component
                        v-if="RoleIcon"
                        :is="RoleIcon"
                        :size="17"
                        class="account-role"
                        :aria-label="role"
                      />
                    </div>

                    <div class="account-email">
                      {{user?.email || 'Пошту не вказано'}}
                    </div>
                  </div>
                </div>

                <div class="account-status">
                  Статус акаунту:
                  <strong>активовано</strong>
                </div>

                <div class="account-divider" />

                <button
                  class="account-option"
                  @click="opened=false;emit('navigate','/profile/' + encodeURIComponent(user?.username || ''))"
                >
                  <UserRound :size="18" />
                  Мій профіль
                </button>

                <button
                  class="account-option"
                  @click="opened=false;emit('navigate','/settings')"
                >
                  <Settings :size="18" />
                  Налаштування
                </button>

                <div class="account-divider" />

                <button
                  class="account-option"
                  @click="opened=false;emit('navigate','/help')"
                >
                  <CircleHelp :size="18" />
                  Допомога
                </button>

                <div class="account-divider" />

                <button
                  class="account-option account-logout"
                  @click="opened=false;emit('logout')"
                >
                  <LogOut :size="18" />
                  Вийти
                </button>
              </div>
            </Transition>
          </div>
        </div>
      </div>
    </header>

    <main class="feed-main wrap">
      <AdminPanel v-if="role === 'admin' && activeSection === 'admin'" :user="user" />
      <template v-else-if="role === 'client'">
        <ClientRequests @navigate="emit('navigate', $event)" />
        <TrustPanel role="client" />
      </template>
      <template v-else-if="role === 'master'">
        <MasterWorkspace />
        <TrustPanel role="master" />
      </template>
      <SupportWorkspace v-else-if="['support', 'admin'].includes(role)" :is-administrator="role === 'admin'" />
    </main>
  </div>
</template>
