<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { requests } from '../services/requests.js'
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
</template>
