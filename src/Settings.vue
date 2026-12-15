<script setup>
import { onMounted, ref } from 'vue'
import { ArrowLeft, Moon, Sun } from 'lucide-vue-next'
import { getTokens, identity, users } from './services/api.js'

const props = defineProps({ user: Object, theme: String })
const emit = defineEmits(['navigate', 'toggle-theme', 'signed-out'])

const sessions = ref([])
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const mfaEnabled = ref(!!props.user?.mfaEnabled)
const passwordForm = ref({ currentPassword: '', newPassword: '', confirm: '' })
const mfaPassword = ref('')

const date = value => value ? new Date(value).toLocaleString('uk-UA') : '—'
function device(session) {
  const agent = session.userAgent || ''
  const browser = /Edg\//.test(agent) ? 'Edge' : /OPR\//.test(agent) ? 'Opera' : /Firefox\//.test(agent) ? 'Firefox' : /Chrome\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : 'Невідомий браузер'
  const system = /Windows/.test(agent) ? 'Windows' : /Android/.test(agent) ? 'Android' : /iPhone|iPad/.test(agent) ? 'iOS' : /Mac OS/.test(agent) ? 'macOS' : /Linux/.test(agent) ? 'Linux' : ''
  return [browser, system, session.deviceId].filter(Boolean).join(' · ')
}

async function run(action, message = '') {
  if (busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    await action()
    if (message) notice.value = message
  } catch (err) {
    error.value = err.message
  } finally {
    busy.value = false
  }
}

async function loadSessions() {
  loading.value = true
  try {
    sessions.value = await users.sessions()
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

function revoke(session) {
  if (session.isCurrent && !window.confirm('Це поточна сесія. Завершити її та вийти?')) return

  return run(async () => {
    await users.revokeSession(session.sessionId)

    if (session.isCurrent) {
      emit('signed-out')
      return
    }

    await loadSessions()
  }, 'Сесію завершено.')
}

function logoutAll() {
  if (!window.confirm('Завершити всі сесії, включно з поточною?')) return

  return run(async () => {
    await identity.logoutAll()
    emit('signed-out')
  })
}

function changePassword() {
  const form = passwordForm.value
  return run(async () => {
    if (form.newPassword !== form.confirm) throw new Error('Паролі не збігаються.')
    if (form.newPassword.length < 8 || !(/[A-Z]/.test(form.newPassword) && /[a-z]/.test(form.newPassword) && /\d/.test(form.newPassword) && /[^A-Za-z0-9]/.test(form.newPassword))) {
      throw new Error('Пароль має містити щонайменше 8 символів, великі й малі літери, цифру та спеціальний символ.')
    }
    await users.changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword })
    passwordForm.value = { currentPassword: '', newPassword: '', confirm: '' }
    await loadSessions()
  }, 'Пароль змінено. Інші сесії завершено.')
}

function toggleMfa() {
  const enabled = !mfaEnabled.value
  return run(async () => {
    if (!mfaPassword.value) throw new Error('Введіть пароль.')
    await users.setMfa({ password: mfaPassword.value, enabled })
    mfaEnabled.value = enabled
    mfaPassword.value = ''
    window.dispatchEvent(new CustomEvent('nmt:reload-user'))
  }, enabled ? 'Двофакторну автентифікацію увімкнено.' : 'Двофакторну автентифікацію вимкнено.')
}

onMounted(() => {
  if (!getTokens()?.refreshToken) return
  loadSessions()
})
</script>

<template>
  <div class="profile-shell">
    <header class="profile-header wrap">
      <a href="/feed" class="auth-brand" @click.prevent="emit('navigate', '/feed')">
        <img src="/logo.png" alt="" />
        NoMoreTears<span>.</span>
      </a>

      <div class="masters-actions">
        <button
          type="button"
          class="feed-icon-button"
          :aria-label="theme === 'dark' ? 'Світла тема' : 'Темна тема'"
          @click="emit('toggle-theme')"
        >
          <Sun v-if="theme === 'dark'" :size="19" />
          <Moon v-else :size="19" />
        </button>

        <a href="/feed" class="profile-back" @click.prevent="emit('navigate', '/feed')">
          <ArrowLeft :size="17" />
          До стрічки
        </a>
      </div>
    </header>

    <main class="profile-main wrap workspace">
      <div class="workspace-heading">
        <div>
          <p class="workspace-kicker">НАЛАШТУВАННЯ</p>
          <h1>Акаунт і безпека</h1>
        </div>
      </div>

      <p v-if="error" class="request-error" role="alert">{{ error }}</p>
      <p v-if="notice" class="workspace-notice" role="status">{{ notice }}</p>

      <section class="detail-panel">
        <h2>Акаунт</h2>
        <div class="status-grid">
          <div><small>Логін</small><strong>{{ user?.username }}</strong></div>
          <div><small>Електронна пошта</small><strong>{{ user?.email }}</strong></div>
          <div><small>Пошту підтверджено</small><strong>{{ user?.emailConfirmed ? 'так' : 'ні' }}</strong></div>
        </div>
      </section>

      <section class="detail-panel">
        <div class="workspace-heading">
          <h2>Активні сесії</h2>
          <button class="feed-create" :disabled="loading || busy" @click="loadSessions">Оновити</button>
        </div>
        <p v-if="loading" role="status">Завантаження…</p>
        <div v-for="session in sessions" :key="session.sessionId" class="candidate-row">
          <span>
            <strong>{{ device(session) }}</strong>
            <span v-if="session.isCurrent"> · поточна</span>
            <small class="history-list">
              IP: {{ session.ipAddress || '—' }} · вхід: {{ date(session.createdAt) }} · активність: {{ date(session.lastActivityAt) }} · діє до: {{ date(session.expiresAt) }}{{ session.mfaVerified ? ' · підтверджено кодом' : '' }}
            </small>
          </span>
          <span></span>
          <button class="feed-create" :disabled="busy" @click="revoke(session)">Завершити</button>
        </div>
        <p v-if="!loading && !sessions.length" class="feed-empty">Активних сесій немає.</p>
        <div class="request-actions">
          <button class="feed-create" :disabled="busy" @click="logoutAll">Вийти з усіх пристроїв</button>
        </div>
      </section>

      <section class="detail-panel">
        <form class="workspace-form" @submit.prevent="changePassword">
          <h3>Зміна пароля</h3>
          <label>Поточний пароль<input v-model="passwordForm.currentPassword" type="password" autocomplete="current-password" required /></label>
          <label>Новий пароль<input v-model="passwordForm.newPassword" type="password" autocomplete="new-password" minlength="8" maxlength="128" required /></label>
          <label>Повторіть новий пароль<input v-model="passwordForm.confirm" type="password" autocomplete="new-password" required /></label>
          <button class="feed-create" :disabled="busy">Змінити пароль</button>
        </form>

        <form class="workspace-form" @submit.prevent="toggleMfa">
          <h3>Двофакторна автентифікація</h3>
          <p class="workspace-notice">
            {{ mfaEnabled ? 'Увімкнено: під час входу ми надсилаємо код на пошту.' : 'Вимкнено. Для ввімкнення пошта має бути підтверджена.' }}
          </p>
          <label>Пароль для підтвердження<input v-model="mfaPassword" type="password" autocomplete="current-password" required /></label>
          <button class="feed-create" :disabled="busy">{{ mfaEnabled ? 'Вимкнути' : 'Увімкнути' }}</button>
        </form>
      </section>
    </main>
  </div>
</template>
