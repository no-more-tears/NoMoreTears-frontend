<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { dispatch } from '../services/dispatch.js'
import { requests } from '../services/requests.js'
import { categories, masters } from '../services/masters.js'
import { translateEnum } from '../utils/translations.js'

const feed = ref({ status: null, items: [], refreshAfterSeconds: 30 })
const jobs = ref([])
const catalog = ref([])
const selected = ref(null)
const history = ref([])
const mediaUrls = ref([])
const loading = ref(true)
const error = ref('')
const busy = ref(false)
const tab = ref('available')
const jobsPage = ref(1)
const jobsNext = ref(false)
const profile = ref(null)
let timer

const categoryName = id => catalog.value.find(item => item.id === id)?.name || 'Послуга'
const canAccept = computed(() => feed.value.status?.isReceivingRequests && feed.value.status?.canTakeOn)
const date = value => value ? new Date(value).toLocaleString('uk-UA') : '—'
const percent = value => `${Math.round((value || 0) * 100)}%`

async function loadFeed() {
  const result = await dispatch.feed()
  feed.value = result
  clearTimeout(timer)
  timer = setTimeout(() => loadFeed().catch(showError), Math.max(5, result.refreshAfterSeconds || 30) * 1000)
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [jobPage, , list, me] = await Promise.all([requests.jobs(jobsPage.value), loadFeed(), categories.list(false), dispatch.me().catch(() => null)])
    jobs.value = jobPage.items || []
    jobsNext.value = !!jobPage.hasNextPage
    catalog.value = list
    profile.value = me
  } catch (err) { showError(err) } finally { loading.value = false }
}

async function loadJobs(next) {
  try {
    const jobPage = await requests.jobs(next)
    jobs.value = jobPage.items || []
    jobsNext.value = !!jobPage.hasNextPage
    jobsPage.value = next
  } catch (err) { showError(err) }
}const blockReason = computed(() => {
  const status = feed.value.status
  if (!status) return ''
  if (!status.isReceivingRequests) {    const me = profile.value
    if (!me) return 'профіль ще не синхронізовано з розподілом заявок, оновіть сторінку за хвилину'
    if (!me.isAvailable) return 'доступність вимкнена — увімкніть її кнопкою нижче'
    if (!me.categoryIds?.length) return 'немає підтверджених категорій із доступом до стрічки'
    if (me.suspendedUntil && Date.parse(me.suspendedUntil) > Date.now()) return `доступ призупинено до ${date(me.suspendedUntil)}`
    return 'зараз неробочий час за вашим графіком'
  }
  if (status.cooldownUntil) return `пауза після відмови до ${date(status.cooldownUntil)}`
  if (status.nextAcceptanceAllowedAt) return `обмеження частоти прийняття до ${date(status.nextAcceptanceAllowedAt)}`
  if (status.isStepUpRequired) return 'потрібна додаткова перевірка службою підтримки'
  if (status.isRestricted) return 'діють обмеження'
  if (status.activeRequests >= status.activeRequestsLimit) return 'до звільнення ліміту активних заявок'
  return 'тимчасове обмеження'
})async function enableAvailability() {
  if (busy.value) return
  busy.value = true
  try {
    await masters.availability(true)
    await new Promise(resolve => setTimeout(resolve, 2000))
    await load()
  } catch (err) { showError(err) } finally { busy.value = false }
}

function onNotifications(e) {
  if ((e.detail || []).some(item => ['dispatch.', 'requests.'].some(prefix => String(item.type).startsWith(prefix)))) load()
}

function showError(err) { error.value = err?.message || 'Не вдалося виконати запит.' }

async function open(requestId) {
  loading.value = true
  error.value = ''
  try {
    const job = await requests.job(requestId)
    selected.value = job
    history.value = job.status === 'Published' ? [] : await requests.jobHistory(requestId)
    mediaUrls.value.forEach(file => URL.revokeObjectURL(file.url))
    mediaUrls.value = await Promise.all((selected.value.mediaFiles || []).map(async file => ({
      id: file.id,
      name: `Фото ${selected.value.mediaFiles.indexOf(file) + 1}`,
      url: URL.createObjectURL(await requests.jobMedia(requestId, file.id))
    })))
  } catch (err) { showError(err) } finally { loading.value = false }
}

async function accept(id, hours) {
  if (busy.value) return
  busy.value = true
  try { await requests.accept(id, hours); await load(); await open(id) } catch (err) { showError(err) } finally { busy.value = false }
}

async function action(name) {
  if (!selected.value || busy.value) return
  const reason = name === 'refuse' ? window.prompt('Вкажіть причину відмови')?.trim() : null
  if (name === 'refuse' && !reason) return
  busy.value = true
  try {
    if (name === 'done') await requests.markDone(selected.value.id)
    else await requests.refuse(selected.value.id, reason)
    await load()
    await open(selected.value.id)
  } catch (err) { showError(err) } finally { busy.value = false }
}

onMounted(() => {
  window.addEventListener('nmt:notifications', onNotifications)
  load()
})
onUnmounted(() => {
  window.removeEventListener('nmt:notifications', onNotifications)
  clearTimeout(timer)
})
</script>

<template>
  <section class="workspace">
    <div class="workspace-heading"><div><p class="workspace-kicker">КАБІНЕТ МАЙСТРА</p><h1>Заявки та навантаження</h1></div><button class="feed-create" :disabled="loading" @click="load">Оновити</button></div>
    <p v-if="error" class="request-error" role="alert">{{ error }}</p>
    <p v-if="loading" role="status">Завантаження даних…</p>
    <div v-if="feed.status" class="status-grid">
      <div><small>Активні заявки</small><strong>{{ feed.status.activeRequests }} / {{ feed.status.activeRequestsLimit }}</strong></div>
      <div><small>Приймання</small><strong>{{ feed.status.isReceivingRequests ? 'увімкнено' : 'призупинено' }}</strong></div>
      <div><small>Доступність</small><strong>{{ feed.status.canTakeOn ? 'можна приймати' : 'є обмеження' }}</strong></div>
    </div>
    <p v-if="feed.status && !canAccept" class="workspace-notice">Нові заявки тимчасово недоступні: {{ blockReason }}.</p>
    <div v-if="profile && !profile.isAvailable" class="request-actions"><button class="feed-create" :disabled="busy" @click="enableAvailability">Увімкнути доступність</button></div>
    <div v-if="profile?.performance" class="status-grid">
      <div><small>Репутація</small><strong>{{ percent(profile.performance.reputation) }}</strong></div>
      <div><small>Виконано заявок</small><strong>{{ profile.performance.completedRequests }}</strong></div>
      <div><small>Неявки</small><strong>{{ percent(profile.performance.noShowRate) }}</strong></div>
    </div>
    <p v-if="profile?.suspendedUntil" class="workspace-notice">Доступ призупинено до {{ date(profile.suspendedUntil) }}.</p>
    <p v-for="measure in (profile?.measures || []).filter(item => item.isActive)" :key="measure.id" class="workspace-notice">Діє захід: {{ translateEnum(measure.kind) }}<span v-if="measure.endsAt"> до {{ date(measure.endsAt) }}</span>.</p>
    <div class="request-actions"><button class="feed-create" :aria-pressed="tab === 'available'" @click="tab = 'available'">Доступні</button><button class="feed-create" :aria-pressed="tab === 'jobs'" @click="tab = 'jobs'">Мої заявки</button></div>
    <div v-if="tab === 'available'" class="feed-cards"><article v-for="item in feed.items" :key="item.requestId" class="feed-request"><div class="feed-request-top"><span class="feed-category">{{ categoryName(item.categoryId) }}</span><span>Хвиля {{ item.wave }}</span></div><h2>Заявка №{{ item.requestId.slice(0, 8) }}</h2><p>Адреса буде доступна після прийняття заявки.</p><details><summary>Мій бал: {{ percent(item.score?.total) }}</summary><ul><li v-for="factor in item.score?.factors" :key="factor.name">{{ translateEnum(factor.name) }}: {{ percent(factor.value) }} × {{ percent(factor.weight) }}</li></ul></details><div class="request-actions"><button class="feed-create" :disabled="busy || !canAccept" @click="open(item.requestId)">Переглянути й прийняти</button></div></article><p v-if="!loading && !feed.items.length" class="feed-empty">Наразі немає доступних заявок.</p></div>
    <div v-else class="feed-cards"><article v-for="job in jobs" :key="job.id" class="feed-request"><div class="feed-request-top"><span class="feed-category">{{ categoryName(job.categoryId) }}</span><span>{{ translateEnum(job.status) }}</span></div><h2>Заявка №{{ job.id.slice(0, 8) }}</h2><p v-if="job.expectedArrivalAt">Прибуття до: {{ date(job.expectedArrivalAt) }}</p><p v-else>Створено: {{ date(job.createdAt) }}</p><button class="feed-create" @click="open(job.id)">Деталі</button></article><p v-if="!loading && !jobs.length" class="feed-empty">У вас ще немає прийнятих заявок.</p></div>
    <div v-if="tab === 'jobs'" class="request-actions"><button class="feed-create" :disabled="jobsPage === 1 || loading" @click="loadJobs(jobsPage - 1)">Назад</button><span>Сторінка {{ jobsPage }}</span><button class="feed-create" :disabled="!jobsNext || loading" @click="loadJobs(jobsPage + 1)">Далі</button></div>
    <section v-if="selected" class="detail-panel"><button class="workspace-close" @click="selected = null">×</button><h2>Заявка №{{ selected.id?.slice(0, 8) }}</h2><p>{{ selected.description }}</p><p v-if="selected.address"><strong>Адреса:</strong> {{ selected.address.value }}</p><p v-else class="workspace-notice">Точна адреса відкриється лише після прийняття заявки.</p><div v-if="mediaUrls.length" class="media-grid"><a v-for="file in mediaUrls" :key="file.id" :href="file.url" target="_blank" rel="noopener"><img :src="file.url" :alt="file.name" /><span>{{ file.name }}</span></a></div><div v-if="selected.status === 'Published'" class="request-actions"><button v-for="hours in [2, 6, 24]" :key="hours" class="feed-create" :disabled="busy" @click="accept(selected.id, hours)">Прибути за {{ hours }} год.</button></div><div v-if="selected.status === 'InProgress'" class="request-actions"><button class="feed-create" :disabled="busy" @click="action('done')">Позначити виконаною</button><button class="feed-create" :disabled="busy" @click="action('refuse')">Відмовитися</button></div><template v-if="selected.status !== 'Published'"><h3>Історія</h3><ol class="history-list"><li v-for="row in history" :key="row.id">{{ translateEnum(row.transition) }} · {{ date(row.occurredAt) }}<small v-if="row.reason">{{ row.reason }}</small></li></ol></template></section>
  </section>
</template>
