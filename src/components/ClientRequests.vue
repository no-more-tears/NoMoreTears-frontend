<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { requests } from '../services/requests.js'
import { trust } from '../services/trust.js'
import { categories } from '../services/masters.js'
import { getLocationByCoordinates } from '../utils/geocoding.js'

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
let generation = 0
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
    items.value = result.items.map(item => ({ ...item }))
    for (const item of items.value) {
      if (current !== generation) return
      try {
        Object.assign(item, await requests.detail(item.id))
        const coordinates = item.address?.coordinates
        if (coordinates) {
          const location = await getLocationByCoordinates(coordinates.latitude, coordinates.longitude)
          item.location = [location.city, location.district].filter(Boolean).join(', ')
        }
      } catch {
        item.location = 'Район недоступний'
      }
    }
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
  } else if (!window.confirm('Підтвердити дію?')) return
  busy.value = true
  try {
    if (action === 'delete') await requests.remove(item.id)
    else await requests.action(item.id, action, body)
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
    mediaUrls.value.forEach(URL.revokeObjectURL)
    mediaUrls.value = await Promise.all((selected.value.mediaFiles || []).map(async file => ({
      id: file.id,
      name: file.fileName || file.id,
      url: URL.createObjectURL(await requests.media(selected.value.id, file.id))
    })))
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

async function submitReview() {
  if (!selected.value || busy.value || !reviewComment.value.trim()) return
  busy.value = true
  try {
    await trust.createReview({ requestId: selected.value.id, rating: Number(rating.value), comment: reviewComment.value.trim() })
    reviewComment.value = ''
  } catch (err) { error.value = err.message } finally { busy.value = false }
}

async function submitComplaint() {
  if (!selected.value || busy.value || !complaintStatement.value.trim()) return
  busy.value = true
  try {
    const fileIds = []
    for (const file of complaintFiles.value) fileIds.push((await trust.uploadEvidence(file)).id)
    await trust.createComplaint({ requestId: selected.value.id, statement: complaintStatement.value.trim(), fileIds })
    complaintStatement.value = ''
    complaintFiles.value = []
  } catch (err) { error.value = err.message } finally { busy.value = false }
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
}

watch(status, () => { page.value = 1; load() })
onMounted(async () => {
  load()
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
  <p v-if="loading" role="status">Завантаження заявок…</p>
  <div class="feed-cards">
    <article v-for="item in filtered" :key="item.id" class="feed-request">
      <div class="feed-request-top"><span class="feed-category">{{ categoryName(item.categoryId) }}</span><span>{{ statuses[item.status] || 'Невідомий статус' }}</span></div>
      <p>{{ item.description || 'Опис завантажується' }}</p>
      <p>{{ item.location || 'Район визначається…' }}</p>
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
    <template v-if="selected.status === 'Draft'">
      <label>Опис <textarea v-model="editDescription" minlength="20" maxlength="2000" rows="5" /></label>
      <div class="request-actions"><button class="feed-create" :disabled="busy || editDescription.trim().length < 20" @click="saveDraft">Зберегти зміни</button></div>
    </template>
    <p v-else>{{ selected.description }}</p>
    <h3>Фотографії</h3>
    <p v-if="!selected.mediaFiles?.length">Фотографій немає.</p>
    <div v-else class="media-grid"><a v-for="file in mediaUrls" :key="file.id" :href="file.url" target="_blank" rel="noopener"><img :src="file.url" :alt="file.name" /><span>{{ file.name }}</span></a></div>
    <h3>Історія статусів</h3>
    <ol class="history-list"><li v-for="row in history" :key="row.id">{{ statuses[row.to] || row.to }} · {{ new Date(row.occurredAt).toLocaleString('uk-UA') }}<small v-if="row.reason">{{ row.reason }}</small></li></ol>
    <form v-if="selected.status === 'Completed'" class="workspace-form" @submit.prevent="submitReview"><h3>Відгук про майстра</h3><label>Оцінка<select v-model="rating"><option v-for="value in 5" :key="value" :value="value">{{ value }} / 5</option></select></label><label>Коментар<textarea v-model="reviewComment" maxlength="2000" required rows="3" /></label><button class="feed-create" :disabled="busy">Опублікувати відгук</button></form>
    <form v-if="['InProgress', 'AwaitingConfirmation', 'Completed', 'Failed'].includes(selected.status)" class="workspace-form" @submit.prevent="submitComplaint"><h3>Подати скаргу</h3><label>Пояснення<textarea v-model="complaintStatement" maxlength="2000" required rows="3" /></label><label>Докази<input type="file" multiple @change="complaintFiles = [...$event.target.files]" /></label><button class="feed-create" :disabled="busy">Надіслати скаргу</button></form>
  </section>
</template>
