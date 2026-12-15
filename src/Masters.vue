<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import { Moon, Sun, X } from 'lucide-vue-next'
import ReviewArea from './components/ReviewArea.vue'
import ReviewDocument from './components/ReviewDocument.vue'
import ServiceAreaMap from './components/ServiceAreaMap.vue'
import NotificationBell from './components/NotificationBell.vue'
import { masters, categories } from './services/masters.js'
import { translateEnum, translateUploadStatus } from './utils/translations.js'
import { hasRole } from './utils/roles.js'

const props = defineProps({ user: Object, theme: String })
const emit = defineEmits(['navigate', 'toggle-theme'])
const admin = computed(() => hasRole(props.user, 'admin'))
const reviewer = computed(() => admin.value || hasRole(props.user, 'support'))
const worker = computed(() => hasRole(props.user, 'master'))
const client = computed(() => hasRole(props.user, 'client'))
const tab = ref('worker')
const heading = computed(() => {
  if (worker.value) return 'Кабінет майстра'
  if (client.value) return 'Стати майстром'
  if (reviewer.value) return 'Верифікація майстрів'
  return 'Стати майстром'
})
const profileLoaded = ref(false)
const profile = ref(null)
const catalog = ref([])
const queue = ref(null)
const selected = ref(null)
const error = ref('')
const notice = ref('')
const busy = ref(false)
const photo = ref('')
const uploads = ref([])
const uploadTimers = new Map()
const filter = ref('Pending')
const page = ref(1)
const categoryId = ref('')
const newCategory = ref('')
const locationSelected = ref(false)

function selectLocation(point) {
  form.latitude = point.latitude
  form.longitude = point.longitude
  locationSelected.value = true
}

function addSelectedCategory() {
  if (newCategory.value && !form.categoryIds.includes(newCategory.value)) {
    form.categoryIds.push(newCategory.value)
  }
  newCategory.value = ''
}
const reason = ref('')
const documentKind = ref('Identity')
const documentCategory = ref('')
const form = reactive({
  firstName: '', lastName: '', categoryIds: [],
  areaKind: 'Radius', latitude: 49.8397, longitude: 24.0297, radius: 15,
  boundary: '49.84,24.02\n49.85,24.05\n49.82,24.06',
  timeZoneId: 'Europe/Kyiv', hours: [{ day: 1, start: '09:00', end: '18:00' }]
})
const activeCategories = computed(() => catalog.value.filter(item => item.status === 'Active'))
const categoryName = id => catalog.value.find(item => item.id === id)?.name || id
const canSubmit = computed(() => {
  const p = profile.value
  if (!p || !['NotSubmitted', 'Rejected', 'Revoked'].includes(p.verification)) return false
  return p.verification !== 'Revoked' || !p.reverificationAllowedFrom || Date.parse(p.reverificationAllowedFrom) <= Date.now()
})const missingDocuments = computed(() => {
  const p = profile.value
  if (!p) return []
  const current = (p.documents || []).filter(d => !p.revokedAt || Date.parse(d.uploadedAt) > Date.parse(p.revokedAt))
  const missing = []
  if (!current.some(d => d.kind === 'Identity')) missing.push('Документ особи')
  for (const c of p.categories) {
    const reviewed = p.verification === 'Revoked' || c.status !== 'Verified'
    if (reviewed && !current.some(d => d.kind === 'Qualification' && d.categoryId === c.categoryId)) {
      missing.push(`Кваліфікація: ${categoryName(c.categoryId)}`)
    }
  }
  return missing
})
const extensions = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' }
const documentName = d => `${translateEnum(d.kind)}${d.categoryId ? ` (${categoryName(d.categoryId)})` : ''}`
const documentFile = d => `${d.kind === 'Identity' ? 'identity' : 'qualification'}-${String(d.id).slice(0, 8)}.${extensions[d.contentType] || 'bin'}`
const date = value => value ? new Date(value).toLocaleString('uk-UA') : '—'
const own = computed(() => selected.value?.id === props.user?.id)
const selectedPending = computed(() => selected.value?.verification === 'Pending')
const canReviewItems = computed(() => ['Pending', 'Verified'].includes(selected.value?.verification) && !own.value)
const days = ['Неділя', 'Понеділок', 'Вівторок', 'Середа', 'Четвер', 'П’ятниця', 'Субота']
let disposed = false

function area() {
  if (form.areaKind === 'Radius') {
    if (!Number.isFinite(form.latitude) || Math.abs(form.latitude) > 90 || !Number.isFinite(form.longitude) || Math.abs(form.longitude) > 180 || !(form.radius > 0 && form.radius <= 100)) throw new Error('Перевірте координати та радіус (до 100 км).')
    return { center: { latitude: form.latitude, longitude: form.longitude }, radiusInKilometers: form.radius, boundary: null }
  }
  const boundary = form.boundary.trim().split(/\n/).map(line => {
    const parts = line.split(',').map(value => value.trim())
    const [latitude, longitude] = parts.map(Number)
    if (parts.length !== 2 || parts.some(value => !value) || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) throw new Error('Некоректні координати полігона.')
    return { latitude, longitude }
  })
  if (boundary.length < 3 || boundary.length > 100) throw new Error('Полігон має містити 3–100 вершин.')
  return { center: null, radiusInKilometers: null, boundary }
}

function schedule() {
  const hours = form.hours.map(item => ({ day: Number(item.day), start: item.start.length === 5 ? `${item.start}:00` : item.start, end: item.end.length === 5 ? `${item.end}:00` : item.end }))
  if (!hours.length) throw new Error('Додайте хоча б один робочий інтервал.')
  for (const [index, item] of hours.entries()) {
    if (!item.start || !item.end || item.start >= item.end || hours.some((other, i) => i !== index && other.day === item.day && other.start < item.end && other.end > item.start)) throw new Error('Перевірте графік: інтервали не можуть перетинатися.')
  }
  return { timeZoneId: form.timeZoneId, hours }
}

async function loadProfile(syncForm = true) {
  try { profile.value = await masters.me() } catch (err) {
    if (err.status !== 404) throw err
    profile.value = null
  }
  profileLoaded.value = true
  const p = profile.value
  if (!p) return
  if (syncForm) Object.assign(form, { firstName: p.firstName, lastName: p.lastName, categoryIds: p.categories.map(c => c.categoryId), areaKind: p.serviceArea.kind, latitude: p.serviceArea.center?.latitude ?? p.serviceArea.boundary?.[0]?.latitude ?? 49.8397, longitude: p.serviceArea.center?.longitude ?? p.serviceArea.boundary?.[0]?.longitude ?? 24.0297, radius: p.serviceArea.radiusInKilometers ?? 15, boundary: (p.serviceArea.boundary || []).map(v => `${v.latitude},${v.longitude}`).join('\n'), timeZoneId: p.workSchedule.timeZoneId, hours: p.workSchedule.hours.map(h => ({ ...h, start: h.start.slice(0, 5), end: h.end.slice(0, 5) })) })  for (const c of p.categories) {
    if (!catalog.value.some(item => item.id === c.categoryId)) {
      try { catalog.value = [...catalog.value, await categories.detail(c.categoryId)] } catch {  }
    }
  }  if (p.verification === 'Verified' && !worker.value) {
    window.dispatchEvent(new CustomEvent('nmt:reload-user', { detail: { refreshToken: true } }))
  }
  if (photo.value) URL.revokeObjectURL(photo.value)
  photo.value = ''
  if (p.avatar) {
    try { const blob = await masters.photo(p.id); if (!disposed) photo.value = URL.createObjectURL(blob) } catch (err) { if (err.status !== 404) throw err }
  }
}

async function run(action, message = '') {
  if (busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try { await action(); if (message) notice.value = message } catch (err) {
    error.value = err.message    if ([409, 422].includes(err.status)) {
      try { if (tab.value === 'worker' && (worker.value || client.value)) await loadProfile(); if (tab.value === 'review' && selected.value) selected.value = await masters.detail(selected.value.id) } catch {  }
    }
  } finally { busy.value = false }
}

const loadCatalog = async () => { catalog.value = await categories.list(false) }
const loadQueue = async () => { queue.value = await masters.queue({ ...(filter.value ? { verification: filter.value } : {}), pageNumber: page.value, pageSize: 20 }) }
function switchTab(value) {
  run(async () => { tab.value = value; if (value === 'worker' && (worker.value || client.value)) await loadProfile(); if (value === 'review') await loadQueue() })
}
function change(action) { return run(async () => { await action(); await loadProfile() }, 'Зміни збережено.') }
function create() {
  return run(async () => {
    if (!form.categoryIds.length) {
      throw new Error('Оберіть хоча б одну категорію.')
    }

    if (!locationSelected.value) {
      throw new Error('Оберіть мітку на карті.')
    }    profile.value = await masters.create({
      firstName: form.firstName,
      lastName: form.lastName,
      categoryIds: form.categoryIds,
      serviceArea: area(),
      workSchedule: schedule()
    })
    await loadProfile()
  }, 'Профіль створено. Завантажте документи й подайте профіль на верифікацію.')
}
async function upload(event, avatar = false) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return

  await run(async () => {
    const allowed = avatar
      ? ['image/jpeg', 'image/png', 'image/webp']
      : ['application/pdf', 'image/jpeg', 'image/png']

    if (!allowed.includes(file.type) || file.size > (avatar ? 5 : 25) * 1024 * 1024) {
      throw new Error('Неприпустимий тип або розмір файлу.')
    }

    const data = new FormData()
    data.append('file', file)

    if (!avatar) {
      data.append('kind', documentKind.value)
      if (documentKind.value === 'Qualification') {
        if (!documentCategory.value) throw new Error('Оберіть категорію.')
        data.append('categoryId', documentCategory.value)
      }
    }

    const result = await (avatar ? masters.avatar(data) : masters.upload(data))
    if (disposed) return

    uploads.value.push(result)
    if (result.status === 'Pending') {
      scheduleUploadCheck(result.id)
    } else if (result.status === 'Completed') {
      await loadProfile(false)
    }
  })
}

function scheduleUploadCheck(id, delay = 2000) {
  if (disposed || uploadTimers.has(id)) return

  const timer = setTimeout(async () => {
    uploadTimers.delete(id)
    if (disposed) return

    if (busy.value) {
      scheduleUploadCheck(id)
      return
    }

    try {
      const result = await masters.uploadStatus(id)
      if (disposed) return

      uploads.value = uploads.value.map(item => item.id === id ? result : item)

      if (result.status === 'Pending') {
        scheduleUploadCheck(id)
      } else if (result.status === 'Completed') {
        try {
          await loadProfile(false)
        } catch (err) {
          if (!disposed) error.value = err.message
        }
      }
    } catch (err) {
      if (disposed) return

      if ([401, 403, 404].includes(err.status)) {
        uploads.value = uploads.value.map(item => item.id === id
          ? { ...item, status: 'CheckError', failureReason: err.message }
          : item)
      } else {
        scheduleUploadCheck(id, 10000)
      }
    }
  }, delay)

  uploadTimers.set(id, timer)
}

async function download(action, name) {
  await run(async () => { const url = URL.createObjectURL(await action()); const link = document.createElement('a'); link.href = url; link.download = name || 'document'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000) })
}
function onNotifications(e) {  if (tab.value === 'worker' && profile.value && (e.detail || []).some(item => String(item.type).startsWith('masters.'))) {
    loadProfile(false).catch(err => { if (!disposed) error.value = err.message })
  }
}
function review(target, action) {
  run(async () => { if (['reject', 'verification-hold'].includes(action) && !reason.value.trim()) throw new Error('Вкажіть причину.'); await masters.review(selected.value.id, target, action, ['reject', 'verification-hold'].includes(action) ? reason.value.trim() : undefined); selected.value = await masters.detail(selected.value.id); await loadQueue(); reason.value = '' }, 'Рішення збережено.')
}
onMounted(() => run(async () => {
  window.addEventListener('nmt:notifications', onNotifications)
  await loadCatalog()

  if (worker.value || client.value) {
    tab.value = 'worker'
    await loadProfile()
  } else if (reviewer.value) {
    tab.value = 'review'
    await loadQueue()
  }
}))
onUnmounted(() => {
  window.removeEventListener('nmt:notifications', onNotifications)
  disposed = true
  for (const timer of uploadTimers.values()) clearTimeout(timer)
  uploadTimers.clear()
  if (photo.value) URL.revokeObjectURL(photo.value)
})
</script>

<template>
  <main class="masters-page wrap">
    <header class="masters-header">
      <a href="/feed" @click.prevent="emit('navigate', '/feed')">← До стрічки</a>
      <NotificationBell class="masters-notifications" @navigate="emit('navigate', $event)" />
      <button
        type="button"
        class="masters-theme"
        :aria-label="theme === 'dark' ? 'Світла тема' : 'Темна тема'"
        @click="emit('toggle-theme')"
      >
        <Sun v-if="theme === 'dark'" :size="19" />
        <Moon v-else :size="19" />
      </button>
    </header>
    <h1>{{ heading }}</h1>
    <nav v-if="reviewer && (worker || client)" class="masters-actions">
      <button
        :disabled="busy"
        @click="switchTab(tab === 'review' ? 'worker' : 'review')"
      >
        {{ tab === 'review' ? 'Повернутися' : 'Верифікація' }}
      </button>
    </nav>
    <p v-if="error" class="masters-error" role="alert">{{ error }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <p v-if="busy" role="status">Завантаження…</p>
    <fieldset :disabled="busy" class="masters-fieldset">
      <template v-if="tab === 'worker'">
        <p v-if="!worker && !client">Цей розділ недоступний для вашої ролі.</p>
        <template v-else>
          <section v-if="profile" class="masters-panel">
            <img v-if="photo" :src="photo" class="masters-avatar" alt="Фото майстра" />
            <h2>{{ profile.firstName }} {{ profile.lastName }}</h2>
            <p>Верифікація: {{ translateEnum(profile.verification) }} · Зона: {{ translateEnum(profile.serviceAreaStatus) }}</p>
            <p>Доступ до стрічки: {{ profile.hasFeedAccess ? 'Так' : 'Ні' }} · Обмеження: {{ profile.isRestricted ? 'Так' : 'Ні' }} · Призупинено: {{ profile.isSuspended ? 'Так' : 'Ні' }}</p>
            <p v-if="profile.submittedAt">Подано: {{ date(profile.submittedAt) }}<template v-if="profile.verifiedAt"> · верифіковано: {{ date(profile.verifiedAt) }}</template></p>
            <p v-if="profile.verificationReview?.reason" class="masters-error">Причина відхилення профілю: {{ profile.verificationReview.reason }}</p>
            <p v-if="profile.serviceAreaReview?.reason && profile.serviceAreaStatus === 'Rejected'" class="masters-error">Зону відхилено: {{ profile.serviceAreaReview.reason }}</p>
            <p v-if="profile.verificationHold">Верифікацію заблоковано: {{ profile.verificationHold.reason }}</p>
            <p v-if="profile.reverificationAllowedFrom">Повторна подача з {{ date(profile.reverificationAllowedFrom) }}</p>
            <p v-if="profile.verification === 'Verified' && profile.serviceAreaStatus === 'Pending'">Нова зона очікує перевірки. До її підтвердження стрічка заявок недоступна.</p>
            <template v-if="['NotSubmitted', 'Rejected', 'Revoked'].includes(profile.verification)">
              <p v-if="missingDocuments.length">Перед подачею завантажте: {{ missingDocuments.join(', ') }}.</p>
              <p v-else>Усі потрібні документи завантажено. Можна подавати на верифікацію.</p>
            </template>
            <p v-if="profile.verification === 'Pending'">Профіль на перевірці. Ми надішлемо сповіщення, щойно буде рішення.</p>
            <button @click="change(() => masters.availability(!profile.isAvailable))">{{ profile.isAvailable ? 'Вимкнути доступність' : 'Увімкнути доступність' }}</button>
            <button :disabled="!canSubmit || missingDocuments.length > 0" @click="change(() => masters.submit())">Подати на верифікацію</button>
          </section>
          <form v-if="!profile && profileLoaded" class="masters-panel master-create" @submit.prevent="create">
            <section>
              <h2>Загальна інформація</h2>
              <label>
                Ім’я
                <input v-model.trim="form.firstName" required autocomplete="given-name" />
              </label>
              <label>
                Прізвище
                <input v-model.trim="form.lastName" required autocomplete="family-name" />
              </label>
              <label for="master-category">Категорії</label>
              <div class="master-category-picker">
                <button
                  v-for="id in form.categoryIds"
                  :key="id"
                  type="button"
                  class="master-category-chip"
                  :aria-label="'Видалити ' + categoryName(id)"
                  @click="form.categoryIds = form.categoryIds.filter(value => value !== id)"
                >
                  {{ categoryName(id) }} <X :size="14" />
                </button>
                <select id="master-category" v-model="newCategory" @change="addSelectedCategory">
                  <option value="">Додати категорію</option>
                  <option
                    v-for="item in activeCategories.filter(item => !form.categoryIds.includes(item.id))"
                    :key="item.id"
                    :value="item.id"
                  >
                    {{ item.name }}
                  </option>
                </select>
              </div>
            </section>
            <section>
              <h2>Зона обслуговування</h2>
              <ServiceAreaMap
                :latitude="form.latitude"
                :longitude="form.longitude"
                :radius="form.radius"
                :selected="locationSelected"
                @select="selectLocation"
              />
              <p class="master-map-hint">
                {{ locationSelected ? `${form.latitude.toFixed(6)}, ${form.longitude.toFixed(6)}` : 'Натисніть на карту, щоб обрати центр зони.' }}
              </p>
              <label>
                Радіус, км
                <input v-model.number="form.radius" type="number" min="1" max="100" required />
              </label>
            </section>
            <section>
              <h2>Графік роботи</h2>
              <label>
                Часовий пояс
                <input v-model="form.timeZoneId" required />
              </label>
              <div v-for="(hour, i) in form.hours" :key="i" class="masters-actions">
                <select v-model.number="hour.day" aria-label="День">
                  <option v-for="(day, index) in days" :key="day" :value="index">{{ day }}</option>
                </select>
                <input v-model="hour.start" type="time" aria-label="Початок" required />
                <input v-model="hour.end" type="time" aria-label="Кінець" required />
                <button type="button" @click="form.hours.splice(i, 1)">Видалити</button>
              </div>
              <button type="button" @click="form.hours.push({ day: 1, start: '09:00', end: '18:00' })">
                Додати інтервал
              </button>
            </section>
            <div class="master-create-submit">
              <button type="submit">Створити профіль</button>
            </div>
          </form>
          <form
            v-if="profile"
            class="masters-panel"
            @submit.prevent="change(() => masters.name({ firstName: form.firstName, lastName: form.lastName }))"
          >
            <h2>Особисті дані</h2>
            <label>Ім’я<input v-model.trim="form.firstName" required /></label>
            <label>Прізвище<input v-model.trim="form.lastName" required /></label>
            <button :disabled="!['NotSubmitted', 'Rejected', 'Revoked'].includes(profile.verification)">
              Зберегти ім’я
            </button>
          </form>
    <form v-if="profile" class="masters-panel" @submit.prevent="change(() => masters.area(area()))">
      <h2>Зона обслуговування</h2>
      <label>Тип<select v-model="form.areaKind">
        <option>Radius</option>
        <option>Polygon</option>
      </select>
    </label>
    <template v-if="form.areaKind === 'Radius'">
      <ServiceAreaMap
        :latitude="form.latitude"
        :longitude="form.longitude"
        :radius="form.radius"
        :selected="true"
        @select="selectLocation"
      />
      <label>Широта<input v-model.number="form.latitude" type="number" step="any" min="-90" max="90" required />
    </label>
    <label>Довгота<input v-model.number="form.longitude" type="number" step="any" min="-180" max="180" required />
  </label>
  <label>Радіус, км<input v-model.number="form.radius" type="number" min="1" max="100" required />
</label>
</template>
<label v-else>Вершини (широта,довгота; одна на рядок)<textarea v-model="form.boundary" rows="5" required />
</label>
<button v-if="profile">Зберегти зону</button>
</form>
<form v-if="profile" class="masters-panel" @submit.prevent="change(() => masters.schedule(schedule()))">
  <h2>Графік роботи</h2>
  <label>Часовий пояс IANA<input v-model="form.timeZoneId" required />
</label>
<div v-for="(hour, i) in form.hours" :key="i" class="masters-actions">
  <select v-model.number="hour.day" aria-label="День">
    <option v-for="(day, index) in days" :key="day" :value="index">{{ day }}</option>
  </select>
  <input v-model="hour.start" type="time" aria-label="Початок" required />
  <input v-model="hour.end" type="time" aria-label="Кінець" required />
  <button type="button" @click="form.hours.splice(i, 1)">Видалити</button>
</div>
<button type="button" @click="form.hours.push({ day: 1, start: '09:00', end: '18:00' })">Додати інтервал</button>
<button v-if="profile">Зберегти графік</button>
</form>
<template v-if="profile">
  <section class="masters-panel">
    <h2>Категорії</h2>
    <div v-for="c in profile.categories" :key="c.categoryId" class="masters-actions">{{ categoryName(c.categoryId) }} · {{ translateEnum(c.status) }}<template v-if="c.status === 'Rejected' && c.review?.reason"> · {{ c.review.reason }}</template> <button :disabled="profile.categories.length <= 1" @click="change(() => masters.removeCategory(c.categoryId))">Видалити</button>
  </div>
  <select v-model="categoryId" aria-label="Категорія">
    <option value="">Оберіть категорію</option>
    <option v-for="c in activeCategories.filter(c => !profile.categories.some(p => p.categoryId === c.id))" :key="c.id" :value="c.id">{{ c.name }}</option>
  </select>
  <button :disabled="!categoryId" @click="change(() => masters.addCategory(categoryId))">Додати</button>
</section>
<section class="masters-panel">
  <h2>Аватар та документи</h2>
  <label>Аватар (до 5 MiB)<input type="file" accept="image/jpeg,image/png,image/webp" :disabled="busy" @change="upload($event, true)" />
</label>
<button v-if="profile.avatar" @click="change(() => masters.removeAvatar())">Видалити аватар</button>
<label>Тип документа<select v-model="documentKind">
  <option value="Identity">Документ особи</option>
  <option value="Qualification">Кваліфікація</option>
</select>
</label>
<label v-if="documentKind === 'Qualification'">Категорія<select v-model="documentCategory">
  <option value="">Оберіть</option>
  <option v-for="c in profile.categories" :key="c.categoryId" :value="c.categoryId">{{ categoryName(c.categoryId) }}</option>
</select>
</label>
<label>Документ (до 25 MiB)<input type="file" accept="application/pdf,image/jpeg,image/png" :disabled="busy" @change="upload($event)" />
</label>
<div v-for="u in uploads" :key="u.id" class="masters-upload-status" role="status">
  <span v-if="u.status === 'Pending'" class="masters-upload-spinner" aria-hidden="true"></span>
  <span>{{ u.fileName }} · {{ translateUploadStatus(u.status) }}</span>
  <span v-if="u.failureReason" class="masters-upload-error">{{ u.failureReason }}</span>
</div>
<div v-for="d in profile.documents" :key="d.id" class="masters-actions">{{ documentName(d) }} · {{ date(d.uploadedAt) }} <button @click="download(() => masters.document(d.id), documentFile(d))">Завантажити</button>
<button :disabled="profile.verification === 'Pending'" @click="change(() => masters.removeDocument(d.id))">Видалити</button>
</div>
</section>
<section v-if="profile.sanctions?.length" class="masters-panel">
  <h2>Санкції</h2>
  <p v-for="s in profile.sanctions" :key="s.id">{{ translateEnum(s.kind) }} · {{ s.isActive ? 'діє' : 'не діє' }} · з {{ date(s.imposedAt) }}<template v-if="s.expiresAt"> до {{ date(s.expiresAt) }}</template><template v-if="s.liftedAt"> · знято {{ date(s.liftedAt) }}</template></p>
</section>
</template>
</template>
</template>
<template v-if="tab === 'review' && reviewer">
  <div class="review-layout">
    <section class="masters-panel review-queue">
      <h2>Черга верифікації</h2>
      <select v-model="filter" aria-label="Статус" @change="page = 1; run(loadQueue)">
        <option value="">Усі</option>
        <option v-for="s in ['NotSubmitted', 'Pending', 'Verified', 'Rejected', 'Revoked']" :key="s" :value="s">
          {{ translateEnum(s) }}
        </option>
      </select>
      <p v-if="!queue?.items?.length">Профілі відсутні.</p>
      <button
        v-for="item in queue?.items || []"
        :key="item.id"
        class="review-person"
        :aria-pressed="selected?.id === item.id"
        @click="run(async () => { selected = await masters.detail(item.id); reason = '' })"
      >
        <strong>{{ item.firstName }} {{ item.lastName }}</strong>
        <small>{{ translateEnum(item.verification) }}<template v-if="item.isOnHold"> · заблоковано</template><template v-if="item.submittedAt"> · {{ date(item.submittedAt) }}</template></small>
      </button>
      <div class="masters-actions">
        <button :disabled="page <= 1" @click="page--; run(loadQueue)">Назад</button>
        {{ page }}
        <button :disabled="!queue?.hasNextPage" @click="page++; run(loadQueue)">Далі</button>
      </div>
    </section>
    <section v-if="selected" class="masters-panel review-detail">
      <h2>{{ selected.firstName }} {{ selected.lastName }}</h2>
      <p>Профіль: {{ translateEnum(selected.verification) }}<template v-if="selected.submittedAt"> · подано {{ date(selected.submittedAt) }}</template></p>
      <p v-if="own" class="masters-error">Це ваш власний профіль: перевіряти його не можна.</p>
      <p v-for="hold in selected.verificationHolds || []" :key="hold.placedAt">Блокування{{ hold.measureId ? ' (захід Trust)' : '' }}: {{ hold.reason }} · {{ date(hold.placedAt) }}</p>
      <p v-if="selected.verificationReview?.reason">Попереднє рішення: {{ selected.verificationReview.reason }}</p>
      <label>Причина відхилення або блокування<textarea v-model="reason" maxlength="1000" /></label>
      <section class="review-section">
        <h2>Зона обслуговування</h2>
        <p>{{ translateEnum(selected.serviceAreaStatus) }}<template v-if="selected.serviceAreaReview?.reason"> · {{ selected.serviceAreaReview.reason }}</template></p>
        <ReviewArea :key="JSON.stringify(selected.serviceArea)" :area="selected.serviceArea" />
        <div v-if="canReviewItems && selected.serviceAreaStatus === 'Pending'" class="masters-actions">
          <button :disabled="!!selected.verificationHold" @click="review('service-area', 'verify')">Підтвердити зону</button>
          <button @click="review('service-area', 'reject')">Відхилити зону</button>
        </div>
      </section>
      <section class="review-section">
        <h2>Документи</h2>
        <p v-if="!selected.documents?.length">Документів немає.</p>
        <ReviewDocument v-for="d in selected.documents" :key="selected.id + d.id" :master="selected" :document="d" />
      </section>
      <section class="review-section">
        <h2>Кваліфікація</h2>
        <div v-for="c in selected.categories" :key="c.categoryId" class="masters-actions">
          {{ categoryName(c.categoryId) }} · {{ translateEnum(c.status) }}
          <template v-if="!selected.documents?.some(d => d.kind === 'Qualification' && d.categoryId === c.categoryId)"> · немає документа</template>
          <template v-if="c.review?.reason"> · {{ c.review.reason }}</template>
          <template v-if="canReviewItems && c.status === 'Pending'">
            <button :disabled="!!selected.verificationHold || !selected.documents?.some(d => d.kind === 'Qualification' && d.categoryId === c.categoryId)" @click="review('categories/' + encodeURIComponent(c.categoryId), 'verify')">Підтвердити</button>
            <button @click="review('categories/' + encodeURIComponent(c.categoryId), 'reject')">Відхилити</button>
          </template>
        </div>
      </section>
      <section v-if="!own" class="review-section">
        <h2>Рішення щодо профілю</h2>
        <p v-if="selectedPending && (selected.categories.some(c => c.status === 'Pending') || selected.serviceAreaStatus !== 'Verified' || !selected.categories.some(c => c.status === 'Verified'))">
          Для верифікації розгляньте всі категорії (хоча б одна має бути підтверджена) і підтвердьте зону.
        </p>
        <div class="masters-actions">
          <button v-if="selectedPending" :disabled="!!selected.verificationHold || selected.categories.some(c => c.status === 'Pending') || !selected.categories.some(c => c.status === 'Verified') || selected.serviceAreaStatus !== 'Verified'" @click="review('', 'verify')">Верифікувати профіль</button>
          <button v-if="selectedPending" @click="review('', 'reject')">Відхилити профіль</button>
          <button v-if="!(selected.verificationHolds || []).some(h => !h.measureId)" @click="review('', 'verification-hold')">Заблокувати перевірку</button>
          <button v-if="(selected.verificationHolds || []).some(h => !h.measureId)" @click="run(async () => { await masters.release(selected.id); selected = await masters.detail(selected.id); await loadQueue(); reason = '' }, 'Блокування знято.')">Зняти блокування</button>
        </div>
      </section>
    </section>
    <section v-else class="masters-panel">Оберіть майстра з черги.</section>
  </div>
</template>
</fieldset>
</main>
</template>
