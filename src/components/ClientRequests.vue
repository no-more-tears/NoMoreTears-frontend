<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { requests } from '../services/requests.js'
import { trust } from '../services/trust.js'
import { categories } from '../services/masters.js'

const emit = defineEmits(['navigate'])
const statuses = {
  Draft: 'Чернетка', Published: 'Очікує майстра', Expired: 'Термін очікування минув',
  InProgress: 'У роботі', AwaitingConfirmation: 'Очікує підтвердження клієнтом',
  Completed: 'Виконано', Failed: 'Зірвано', Cancelled: 'Скасовано', Disputed: 'Спірна заявка'
}
const items = ref([])
const catalog = ref([])
const status = ref('')
const category = ref('')
const page = ref(1)
const next = ref(false)
const loading = ref(false)
const error = ref('')
const busy = ref(false)
const selected = ref(null)
const history = ref([])
const editDescription = ref('')
const mediaUrls = ref([])
const rating = ref(5)
const reviewComment = ref('')
const complaintStatement = ref('')
const complaintFiles = ref([])
const notice = ref('')
const editCategory = ref('')
const reviewedRequests = ref(new Set())
const masterProfile = ref(null)
let generation = 0
const REVIEW_WINDOW_MS = 14 * 24 * 60 * 60 * 1000
const evidenceTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'application/pdf']
const canReportNoShow = item => item.status === 'InProgress' && item.assignment?.noShowReportableFrom && Date.parse(item.assignment.noShowReportableFrom) <= Date.now()
const canReview = item => item.status === 'Completed' && !reviewedRequests.value.has(item.id) && (!item.completedAt || Date.now() - Date.parse(item.completedAt) <= REVIEW_WINDOW_MS)
const filtered = computed(() => items.value.filter(item => !category.value || item.categoryId === category.value))
const categoryName = id => catalog.value.find(item => item.id === id)?.name || 'Послуга'

async function load() {
  const current = ++generation
  loading.value = true
  error.value = ''
  try {
    const result = await requests.list(page.value, status.value)
    if (current !== generation) return
    next.value = result.hasNextPage
    items.value = result.items
  } catch (err) {
    if (current === generation) error.value = err.message
  } finally {
    if (current === generation) loading.value = false
  }
}

async function act(item, action, reasonRequired = false) {
  if (busy.value) return
  let body
  if (reasonRequired) {
    const reason = window.prompt('Вкажіть причину')?.trim()
    if (!reason) return
    body = { reason }
  } else if (action === 'duplicate') {
    const description = window.prompt('Опис нової заявки (20–2000 символів)', item.description)?.trim()
    if (!description) return
    body = { description }
  } else if (!window.confirm('Підтвердити дію?')) return
  busy.value = true
  notice.value = ''
  try {
    if (action === 'delete') await requests.remove(item.id)
    else await requests.action(item.id, action, body)
    if (action === 'duplicate') notice.value = 'Створено нову чернетку. Опублікуйте її, коли будете готові.'
    if (selected.value?.id === item.id && action !== 'delete') await open(item)
    if (action === 'delete' && selected.value?.id === item.id) selected.value = null
    await load()
  } catch (err) {
    error.value = err.message
  } finally {
    busy.value = false
  }
}

async function open(item) {
  loading.value = true
  try {
    selected.value = await requests.detail(item.id)
    history.value = await requests.history(item.id)
    editDescription.value = selected.value.description || ''
    editCategory.value = selected.value.categoryId
    mediaUrls.value.forEach(file => URL.revokeObjectURL(file.url))
    mediaUrls.value = await Promise.all((selected.value.mediaFiles || []).map(async (file, index) => ({
      id: file.id,
      name: `Фото ${index + 1}`,
      url: URL.createObjectURL(await requests.media(selected.value.id, file.id))
    })))    masterProfile.value = null
    const masterId = selected.value.assignment?.masterId || selected.value.failure?.masterId
    if (masterId) {
      try { masterProfile.value = await trust.masterProfile(masterId) } catch {  }
    }
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

async function submitReview() {
  if (!selected.value || busy.value) return
  busy.value = true
  notice.value = ''
  try {    await trust.createReview({ requestId: selected.value.id, rating: Number(rating.value), comment: reviewComment.value.trim() || null })
    reviewComment.value = ''
    reviewedRequests.value = new Set([...reviewedRequests.value, selected.value.id])
    notice.value = 'Дякуємо! Відгук опубліковано.'
  } catch (err) {
    if (err.status === 409) reviewedRequests.value = new Set([...reviewedRequests.value, selected.value.id])    error.value = err.status === 404 ? 'Заявка ще обробляється. Спробуйте залишити відгук за хвилину.' : err.message
  } finally { busy.value = false }
}

async function submitComplaint() {
  if (!selected.value || busy.value || !complaintStatement.value.trim()) return
  const files = complaintFiles.value
  if (files.length > 10) { error.value = 'Можна додати не більше 10 файлів.'; return }
  if (files.some(file => !evidenceTypes.includes(file.type) || file.size > 25 * 1024 * 1024)) { error.value = 'Докази: jpeg, png, webp, heic, mp4 або pdf до 25 MiB.'; return }
  busy.value = true
  notice.value = ''
  try {
    const fileIds = []
    for (const file of files) fileIds.push((await trust.uploadEvidence(file)).id)
    await trust.createComplaint({ requestId: selected.value.id, statement: complaintStatement.value.trim(), fileIds })
    complaintStatement.value = ''
    complaintFiles.value = []
    notice.value = 'Скаргу подано. Стежте за нею в розділі «Довіра та звернення».'
  } catch (err) { error.value = err.message } finally { busy.value = false }
}

async function removeMedia(file) {
  if (!selected.value || busy.value || !window.confirm('Видалити фото?')) return
  busy.value = true
  try {
    await requests.removeMedia(selected.value.id, file.id)
    await open(selected.value)
  } catch (err) { error.value = err.message } finally { busy.value = false }
}

async function saveCategory() {
  if (!selected.value || busy.value || !editCategory.value || editCategory.value === selected.value.categoryId) return
  busy.value = true
  try {
    selected.value = await requests.update(selected.value.id, 'category', { categoryId: editCategory.value })
    await load()
  } catch (err) { error.value = err.message } finally { busy.value = false }
}

async function loadReviews() {
  try {
    const ids = new Set()
    let pageNumber = 1
    let data
    do {
      data = await trust.myReviews({ pageNumber, pageSize: 100 })
      for (const review of data.items || []) ids.add(review.requestId)
      pageNumber++
    } while (data.hasNextPage && pageNumber <= 10)
    reviewedRequests.value = ids
  } catch {  }
}

async function saveDraft() {
  if (!selected.value || busy.value || editDescription.value.trim().length < 20) return
  busy.value = true
  try {
    selected.value = await requests.update(selected.value.id, 'description', { description: editDescription.value.trim() })
    await load()
  } catch (err) {
    error.value = err.message
  } finally {
    busy.value = false
  }
}function onNotifications(e) {
  if ((e.detail || []).some(item => String(item.type).startsWith('requests.'))) {
    load()
    if (selected.value) open(selected.value)
  }
}

watch(status, () => { page.value = 1; load() })
onUnmounted(() => window.removeEventListener('nmt:notifications', onNotifications))
onMounted(async () => {
  window.addEventListener('nmt:notifications', onNotifications)
  load()
  loadReviews()
  try { catalog.value = await categories.list(false) } catch (err) { error.value = err.message }
})
</script>

<template>
  <div class="feed-intro">
    <div><h1>Мої заявки</h1><p>Усі ваші справи в одному місці.</p></div>
    <button class="feed-create" @click="emit('navigate', '/requests/create')">Створити заявку ↗</button>
  </div>
  <div class="request-actions">
    <select v-model="status" aria-label="Статус"><option value="">Усі статуси</option><option v-for="(label, key) in statuses" :key="key" :value="key">{{ label }}</option></select>
    <select v-model="category" aria-label="Категорія на поточній сторінці"><option value="">Усі послуги на сторінці</option><option v-for="item in catalog" :key="item.id" :value="item.id">{{ item.name }}</option></select>
  </div>
  <p v-if="error" role="alert" class="request-error">{{ error }}</p>
  <p v-if="notice" role="status" class="workspace-notice">{{ notice }}</p>
  <p v-if="loading" role="status">Завантаження заявок…</p>
  <div class="feed-cards">
    <article v-for="item in filtered" :key="item.id" class="feed-request">
      <div class="feed-request-top"><span class="feed-category">{{ categoryName(item.categoryId) }}</span><span>{{ statuses[item.status] || 'Невідомий статус' }}</span></div>
      <p>{{ new Date(item.createdAt).toLocaleString('uk-UA') }}</p>
      <div class="request-actions">
        <button class="feed-create" @click="open(item)">Деталі</button>
        <button v-if="item.status === 'Draft'" :disabled="busy" class="feed-create" @click="act(item, 'publish')">Опублікувати</button>
        <button v-if="item.status === 'Draft'" :disabled="busy" class="feed-create" @click="act(item, 'delete')">Видалити чернетку</button>
        <button v-if="item.status === 'Expired'" :disabled="busy" class="feed-create" @click="act(item, 'extend')">Продовжити</button>
        <button v-if="['Published', 'Expired', 'InProgress'].includes(item.status)" :disabled="busy" class="feed-create" @click="act(item, 'cancel', item.status === 'InProgress')">Скасувати</button>
        <button v-if="item.status === 'AwaitingConfirmation'" :disabled="busy" class="feed-create" @click="act(item, 'confirm-completion')">Підтвердити виконання</button>
        <button v-if="item.status === 'AwaitingConfirmation'" :disabled="busy" class="feed-create" @click="act(item, 'object-to-completion', true)">Заперечити</button>
        <button v-if="item.status === 'Failed'" :disabled="busy" class="feed-create" @click="act(item, 'republish')">Опублікувати повторно</button>
      </div>
    </article>
  </div>
  <p v-if="!loading && !filtered.length">Заявок не знайдено.</p>
  <div class="request-actions">
    <button class="feed-create" :disabled="page === 1 || loading" @click="page--; load()">Назад</button>
    <span>Сторінка {{ page }}</span>
    <button class="feed-create" :disabled="!next || loading" @click="page++; load()">Далі</button>
  </div>
  <section v-if="selected" class="detail-panel">
    <button class="workspace-close" @click="selected = null">×</button>
    <h2>Заявка №{{ selected.id.slice(0, 8) }}</h2>
    <p v-if="selected.address"><strong>Адреса:</strong> {{ selected.address.value }}</p>
    <p v-if="selected.acceptanceDeadline && selected.status === 'Published'"><strong>Очікуємо майстра до:</strong> {{ new Date(selected.acceptanceDeadline).toLocaleString('uk-UA') }}</p>
    <p v-if="selected.assignment"><strong>Майстер прибуде до:</strong> {{ new Date(selected.assignment.expectedArrivalAt).toLocaleString('uk-UA') }}</p>
    <p v-if="selected.status === 'InProgress' && selected.assignment?.noShowReportableFrom && !canReportNoShow(selected)" class="workspace-notice">Повідомити про неявку можна з {{ new Date(selected.assignment.noShowReportableFrom).toLocaleString('uk-UA') }}.</p>
    <div v-if="selected.status !== 'Draft'" class="request-actions">
      <button v-if="canReportNoShow(selected)" :disabled="busy" class="feed-create" @click="act(selected, 'report-no-show')">
        Майстер не прийшов
      </button>
      <button :disabled="busy" class="feed-create" @click="act(selected, 'duplicate')">Створити копію</button>
    </div>
    <p v-if="selected.confirmationDeadline && selected.status === 'AwaitingConfirmation'" class="workspace-notice">Підтвердьте виконання до {{ new Date(selected.confirmationDeadline).toLocaleString('uk-UA') }}, інакше заявку буде завершено автоматично.</p>
    <p v-if="selected.failure?.reason"><strong>Причина зриву:</strong> {{ selected.failure.reason }}</p>
    <p v-if="selected.cancellationReason"><strong>Причина скасування:</strong> {{ selected.cancellationReason }}</p>
    <p v-if="masterProfile"><strong>Майстер:</strong> рейтинг {{ masterProfile.averageRating?.toFixed(1) ?? '—' }} · відгуків {{ masterProfile.verifiedReviews }} · виконано {{ masterProfile.completedRequests }}</p>
    <template v-if="selected.status === 'Draft'">
      <label>Категорія <select v-model="editCategory"><option v-for="item in catalog" :key="item.id" :value="item.id">{{ item.name }}</option></select></label>
      <div class="request-actions"><button class="feed-create" :disabled="busy || editCategory === selected.categoryId" @click="saveCategory">Змінити категорію</button></div>
      <label>Опис <textarea v-model="editDescription" minlength="20" maxlength="2000" rows="5" /></label>
      <div class="request-actions"><button class="feed-create" :disabled="busy || editDescription.trim().length < 20" @click="saveDraft">Зберегти зміни</button></div>
    </template>
    <p v-else>{{ selected.description }}</p>
    <h3>Фотографії</h3>
    <p v-if="!selected.mediaFiles?.length">Фотографій немає.</p>
    <div v-else class="media-grid"><a v-for="file in mediaUrls" :key="file.id" :href="file.url" target="_blank" rel="noopener"><img :src="file.url" :alt="file.name" /><span>{{ file.name }}</span><button v-if="selected.status === 'Draft'" type="button" class="feed-create" :disabled="busy" @click.prevent="removeMedia(file)">Видалити</button></a></div>
    <h3>Історія статусів</h3>
    <ol class="history-list"><li v-for="row in history" :key="row.id">{{ statuses[row.to] || row.to }} · {{ new Date(row.occurredAt).toLocaleString('uk-UA') }}<small v-if="row.reason">{{ row.reason }}</small></li></ol>
    <p v-if="selected.status === 'Completed' && reviewedRequests.has(selected.id)" class="workspace-notice">Ви вже залишили відгук на цю заявку.</p>
    <form v-if="canReview(selected)" class="workspace-form" @submit.prevent="submitReview"><h3>Відгук про майстра</h3><label>Оцінка<select v-model="rating"><option v-for="value in 5" :key="value" :value="value">{{ value }} / 5</option></select></label><label>Коментар (необов’язково)<textarea v-model="reviewComment" maxlength="2000" rows="3" /></label><button class="feed-create" :disabled="busy">Опублікувати відгук</button></form>
    <form v-if="['InProgress', 'AwaitingConfirmation', 'Completed', 'Failed'].includes(selected.status)" class="workspace-form" @submit.prevent="submitComplaint"><h3>Подати скаргу</h3><label>Пояснення<textarea v-model="complaintStatement" maxlength="4000" required rows="3" /></label><label>Докази (до 10 файлів: jpeg, png, webp, heic, mp4, pdf; до 25 MiB)<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,video/mp4,application/pdf" @change="complaintFiles = [...$event.target.files]" /></label><button class="feed-create" :disabled="busy">Надіслати скаргу</button></form>
  </section>
</template>
