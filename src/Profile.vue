
<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { trust } from './services/trust.js'
import { requests } from './services/requests.js'
import { masters } from './services/masters.js'
import { primaryRole } from './utils/roles.js'
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  Hammer,
  HeartHandshake,
  ShieldCheck,
  Star,
  ClipboardCheck,
  ImageOff
} from 'lucide-vue-next'

const props = defineProps({
  user: Object,
  login: String
})

const emit = defineEmits(['navigate'])

const own = computed(() =>
  !!props.user?.username &&
  props.user.username.toLowerCase() === props.login.toLowerCase()
)const role = computed(() => primaryRole(props.user))

const roleName = computed(() => ({
  admin: 'Адміністратор',
  support: 'Оператор підтримки',
  master: 'Майстер',
  client: 'Користувач'
})[role.value])

const roleIcon = computed(() => ({
  admin: ShieldCheck,
  support: HeartHandshake,
  master: Hammer,
  client: null
})[role.value])const stats = ref(null)
const completed = ref([])
const avatarUrl = ref('')
let disposed = false
onMounted(async () => {
  if (!own.value) return
  try {
    const blob = await masters.photo(props.user.id)
    if (!disposed && blob.size) avatarUrl.value = URL.createObjectURL(blob)
  } catch {}
  if (role.value !== 'master') return
  try { stats.value = await trust.masterProfile(props.user.id) } catch {  }
  try { completed.value = (await requests.jobs(1, 'Completed', 6)).items || [] } catch {  }
})
onUnmounted(() => {
  disposed = true
  if (avatarUrl.value) URL.revokeObjectURL(avatarUrl.value)
})

const date = (value) =>
  value
    ? new Intl.DateTimeFormat('uk-UA', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }).format(new Date(value))
    : 'Немає даних'
</script>

<template>
  <div class="profile-shell">
    <header class="profile-header wrap">
      <a
        href="/feed"
        class="auth-brand"
        @click.prevent="emit('navigate','/feed')"
      >
        <img src="/logo.png" alt="" />
        NoMoreTears<span>.</span>
      </a>

      <a
        href="/feed"
        class="profile-back"
        @click.prevent="emit('navigate','/feed')"
      >
        <ArrowLeft :size="17" />
        До стрічки
      </a>
    </header>

    <main class="profile-main wrap">
      <template v-if="own">
        <div class="profile-hero">
          <div class="profile-avatar">
            <img
              v-if="avatarUrl"
              :src="avatarUrl"
              @error="avatarUrl = ''"
              alt="Аватар користувача"
            />

            <span v-else>
              {{ user.username?.charAt(0).toUpperCase() }}
            </span>
          </div>

          <div class="profile-heading">
            <p class="profile-eyebrow">
              ПРОФІЛЬ КОРИСТУВАЧА
            </p>

            <h1>
              {{user.username}}

              <component
                v-if="roleIcon"
                :is="roleIcon"
                :size="24"
                class="profile-role-icon"
              />
            </h1>

            <span
              class="profile-role-banner"
              :class="`role-${role}`"
            >
              <component
                v-if="roleIcon"
                :is="roleIcon"
                :size="16"
              />

              {{roleName}}
            </span>
          </div>
        </div>

        <section class="profile-section">
          <h2>Інформація</h2>

          <div class="profile-facts">
            <div class="profile-fact">
              <CalendarDays :size="20" />

              <div>
                <span>Дата реєстрації</span>
                <strong>{{date(user.createdAt)}}</strong>
              </div>
            </div>

            <div class="profile-fact">
              <Clock3 :size="20" />

              <div>
                <span>Остання активність</span>
                <strong>{{date(user.lastLoginAt)}}</strong>
                <small>За даними останнього входу</small>
              </div>
            </div>
          </div>
        </section>

        <template v-if="role==='master'">
          <section class="profile-section">
            <h2>Статистика майстра</h2>

            <div class="profile-stats">
              <div class="profile-stat">
                <Star :size="22" />
                <span>Рейтинг</span>
                <strong>{{ stats?.averageRating != null ? `${stats.averageRating.toFixed(1)} / 5 (${stats.verifiedReviews})` : 'Немає даних' }}</strong>
              </div>

              <div class="profile-stat">
                <ClipboardCheck :size="22" />
                <span>Виконано замовлень</span>
                <strong>{{ stats ? stats.completedRequests : 'Немає даних' }}</strong>
              </div>
            </div>
          </section>

          <section class="profile-section">
            <h2>Останні 6 виконаних замовлень</h2>

            <div v-if="completed.length" class="profile-facts">
              <div v-for="job in completed" :key="job.id" class="profile-fact">
                <ClipboardCheck :size="20" />
                <div>
                  <span>Заявка №{{ job.id.slice(0, 8) }}</span>
                  <strong>{{ date(job.lastUpdatedAt || job.createdAt) }}</strong>
                </div>
              </div>
            </div>

            <div v-else class="profile-empty">
              <ClipboardCheck :size="26" />

              <p>
                Виконаних замовлень ще немає.
              </p>
            </div>
          </section>
        </template>

        <div v-if="user.id" class="profile-uid">
          <span>UID користувача</span>
          <code>{{ user.id }}</code>
        </div>
      </template>

      <section
        v-else
        class="profile-unavailable"
      >
        <ImageOff :size="30" />

        <h1>Профіль недоступний</h1>

        <p>
          Публічний перегляд чужого профілю, на жаль, недоступний для звичайного користувача.
        </p>

        <a
          href="/feed"
          class="profile-back"
          @click.prevent="emit('navigate','/feed')"
        >
          Повернутися до стрічки
        </a>
      </section>
    </main>
  </div>
</template>
