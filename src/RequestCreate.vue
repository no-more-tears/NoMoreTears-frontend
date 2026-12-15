<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { categories } from './services/masters.js'
import { requests } from './services/requests.js'
import { getLocationByCoordinates } from './utils/geocoding.js'
import ServiceAreaMap from './components/ServiceAreaMap.vue'

const emit = defineEmits(['navigate'])
const catalog = ref([])
const categoryId = ref('')
const description = ref('')
const address = ref('')
const point = ref(null)
const files = ref([])
const draft = ref(null)
const busy = ref(false)
const locating = ref(false)
const error = ref('')
const progress = ref('')
let selection = 0
let disposed = false

onMounted(async () => {
  try {
    catalog.value = await categories.list(false)
  } catch (err) {
    error.value = err.message
  }
})
onBeforeUnmount(() => { disposed = true })

async function select(value) {
  point.value = value
  address.value = ''
  const current = ++selection
  locating.value = true
  try {
    const location = await getLocationByCoordinates(value.latitude, value.longitude)
    if (current === selection) address.value = location.fullAddress || ''
  } catch (err) {
    if (current === selection) error.value = err.message
  } finally {
    if (current === selection) locating.value = false
  }
}

function choose(event) {
  const selected = Array.from(event.target.files)
  if (selected.length > 10 || selected.some(file =>
    file.size > 25 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp', 'image/heic'].includes(file.type)
  )) {
    error.value = 'До 10 фото JPEG, PNG, WebP або HEIC, кожне до 25 МіБ.'
    event.target.value = ''
    return
  }
  files.value = selected
  error.value = ''
}

async function submit(publish) {
  if (busy.value || locating.value) return
  error.value = ''
  if (!point.value || !address.value.trim() || !categoryId.value || description.value.trim().length < 20 || description.value.length > 2000) {
    error.value = 'Оберіть категорію, мітку, адресу та введіть опис від 20 до 2000 символів.'
    return
  }
  busy.value = true
  try {
    if (!draft.value) {
      draft.value = await requests.create({
        categoryId: categoryId.value,
        address: { value: address.value.trim(), coordinates: point.value },
        description: description.value.trim()
      })
    }
    while (files.value.length && !disposed) {
      const file = files.value[0]
      progress.value = `Перевірка: ${file.name}`
      let upload = await requests.upload(draft.value.id, file)
      files.value = files.value.slice(1)
      for (let attempt = 0; upload.status === 'Pending' && attempt < 150 && !disposed; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 2000))
        if (disposed) return
        upload = await requests.uploadStatus(draft.value.id, upload.id)
      }
      if (upload.status !== 'Completed') throw new Error(upload.failureReason || 'Перевірку фото не завершено. Чернетку збережено.')
    }
    if (disposed) return
    if (publish) await requests.action(draft.value.id, 'publish')
    emit('navigate', '/feed')
  } catch (err) {
    error.value = err.message
    if (draft.value) error.value += ' Чернетка доступна у стрічці.'
  } finally {
    busy.value = false
    progress.value = ''
  }
}
</script>

<template>
  <main class="wrap request-page">
    <button class="feed-create" @click="emit('navigate', '/feed')">← До стрічки</button>
    <h1>Створити заявку</h1>
    <form class="request-form" @submit.prevent="submit(true)">
      <fieldset :disabled="busy || !!draft">
        <label>Категорія<select v-model="categoryId" required><option value="">Оберіть послугу</option><option v-for="item in catalog" :key="item.id" :value="item.id">{{ item.name }}</option></select></label>
        <label>Опис проблеми<textarea v-model="description" minlength="20" maxlength="2000" required rows="5" /></label>
        <p>{{ description.length }} / 2000</p>
        <h2>Місце виконання</h2>
        <p>Оберіть точку на карті. Координати будуть збережені автоматично.</p>
        <ServiceAreaMap :latitude="point?.latitude ?? 49.0" :longitude="point?.longitude ?? 31.0" :radius="0" :selected="!!point" @select="select" />
        <label>Адреса<input v-model="address" required :placeholder="locating ? 'Визначаємо адресу…' : 'Вулиця, будинок, квартира'" /></label>
      </fieldset>
      
      <label>Фотографії<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic" :disabled="busy" @change="choose" /></label>
      <p v-if="draft" class="workspace-notice">Чернетку збережено. Можна додати фото ще раз і продовжити.</p>
      <p v-if="error" role="alert" class="request-error">{{ error }}</p>
      <p v-if="progress" role="status">{{ progress }}</p>
      <div class="request-actions">
        <button type="button" class="feed-create" :disabled="busy || locating" @click="submit(false)">Зберегти чернетку</button>
        <button class="feed-create" :disabled="busy || locating">Опублікувати</button>
      </div>
    </form>
  </main>
</template>
