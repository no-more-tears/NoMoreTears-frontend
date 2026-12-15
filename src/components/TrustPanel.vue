<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { trust } from '../services/trust.js'
import { translateEnum } from '../utils/translations.js'

const props = defineProps({ role: String })
const tab = ref('incidents')
const items = ref([])
const loading = ref(false)
const error = ref('')
const page = ref(1)
const hasNext = ref(false)
const selected = ref(null)
const statement = ref('')
const files = ref([])
const busy = ref(false)
const date = value => value ? new Date(value).toLocaleString('uk-UA') : '—'const canAddEvidence = incident => ['Open', 'InReview'].includes(incident?.status) && (!incident.evidenceDeadline || Date.parse(incident.evidenceDeadline) > Date.now())
const canAppeal = incident => incident?.status === 'Decided' && incident.appealDeadline && Date.parse(incident.appealDeadline) > Date.now() && !incident.appeal
const canContest = measure => measure.isActive && !measure.contest && ['PendingReview', 'Escalated', 'Confirmed'].includes(measure.status)
const evidenceTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'application/pdf']

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = tab.value === 'incidents' ? await trust.incidents({ pageNumber: page.value }) : tab.value === 'measures' ? await trust.measures({ pageNumber: page.value }) : await trust.sanctions({ pageNumber: page.value })
    items.value = data.items || []
    hasNext.value = !!data.hasNextPage
  } catch (err) { error.value = err.message } finally { loading.value = false }
}

async function open(item) {
  if (tab.value !== 'incidents') { selected.value = item; return }
  try { selected.value = await trust.incident(item.id) } catch (err) { error.value = err.message }
}

async function uploadFiles() {
  if (files.value.length > 10) throw new Error('Можна додати не більше 10 файлів.')
  if (files.value.some(file => !evidenceTypes.includes(file.type) || file.size > 25 * 1024 * 1024)) throw new Error('Докази: jpeg, png, webp, heic, mp4 або pdf до 25 MiB.')
  const ids = []
  for (const file of files.value) ids.push((await trust.uploadEvidence(file)).id)
  return ids
}

async function submitEvidence() {
  if (!selected.value || !statement.value.trim() || busy.value) return
  busy.value = true
  try { await trust.addEvidence(selected.value.id, { statement: statement.value.trim(), fileIds: await uploadFiles() }); statement.value = ''; files.value = []; selected.value = await trust.incident(selected.value.id) } catch (err) { error.value = err.message } finally { busy.value = false }
}

async function appeal() {
  if (!selected.value || !statement.value.trim() || busy.value) return
  busy.value = true
  try { selected.value = await trust.appeal(selected.value.id, statement.value.trim()); statement.value = '' } catch (err) { error.value = err.message } finally { busy.value = false }
}

async function contest(item) {
  const value = window.prompt('Пояснення для оскарження (до 4000 символів)')?.trim()
  if (!value || busy.value) return
  busy.value = true
  try { await trust.contestMeasure(item.id, value); await load() } catch (err) { error.value = err.message } finally { busy.value = false }
}

function onNotifications(e) {
  if ((e.detail || []).some(item => ['trust.', 'requests.request.disput'].some(prefix => String(item.type).startsWith(prefix)))) {
    load()
    if (selected.value && tab.value === 'incidents') open(selected.value)
  }
}

onMounted(() => {
  window.addEventListener('nmt:notifications', onNotifications)
  load()
})
onUnmounted(() => window.removeEventListener('nmt:notifications', onNotifications))
</script>

<template>
  <section class="workspace trust-panel"><div class="workspace-heading"><div><p class="workspace-kicker">TRUST</p><h1>Довіра та звернення</h1></div><button class="feed-create" :disabled="loading" @click="load">Оновити</button></div><div class="request-actions"><button class="feed-create" :aria-pressed="tab === 'incidents'" @click="tab = 'incidents'; page = 1; load()">Мої інциденти</button><button class="feed-create" :aria-pressed="tab === 'measures'" @click="tab = 'measures'; page = 1; load()">Тимчасові заходи</button><button class="feed-create" :aria-pressed="tab === 'sanctions'" @click="tab = 'sanctions'; page = 1; load()">Санкції</button></div><p v-if="error" class="request-error" role="alert">{{ error }}</p><p v-if="loading" role="status">Завантаження…</p><div class="feed-cards"><article v-for="item in items" :key="item.id" class="feed-request"><div class="feed-request-top"><span class="feed-category">{{ translateEnum(item.kind || item.rule) }}</span><span>{{ translateEnum(item.status) }}</span></div><h2>{{ item.summary || item.explanation || `Запис №${item.id.slice(0, 8)}` }}</h2><p v-if="item.decisionDue">Рішення до: {{ date(item.decisionDue) }}</p><p v-if="item.expiresAt">Діє до: {{ date(item.expiresAt) }}</p><div class="request-actions"><button class="feed-create" @click="open(item)">Деталі</button><button v-if="tab === 'measures' && canContest(item)" class="feed-create" :disabled="busy" @click="contest(item)">Оскаржити</button></div></article><p v-if="!loading && !items.length" class="feed-empty">Записів немає.</p></div><div class="request-actions"><button class="feed-create" :disabled="page === 1 || loading" @click="page--; load()">Назад</button><span>Сторінка {{ page }}</span><button class="feed-create" :disabled="!hasNext || loading" @click="page++; load()">Далі</button></div><section v-if="selected && tab === 'incidents'" class="detail-panel"><button class="workspace-close" @click="selected = null">×</button><h2>{{ translateEnum(selected.kind) }} №{{ selected.id.slice(0, 8) }}</h2><p>{{ selected.summary }}</p><p>Статус: {{ translateEnum(selected.status) }}</p><h3>Докази</h3><p v-for="evidence in selected.evidence" :key="evidence.id">{{ evidence.statement }} · {{ date(evidence.submittedAt) }}</p><p v-if="selected.decision">Рішення: {{ translateEnum(selected.decision.outcome) }} · {{ selected.decision.justification }}</p><p v-if="selected.appealDecision">Рішення щодо апеляції: {{ translateEnum(selected.appealDecision.outcome) }}</p><p v-if="selected.evidenceDeadline && canAddEvidence(selected)" class="workspace-notice">Докази приймаються до {{ date(selected.evidenceDeadline) }}.</p><p v-if="canAppeal(selected)" class="workspace-notice">Оскаржити рішення можна до {{ date(selected.appealDeadline) }}.</p><template v-if="canAddEvidence(selected) || canAppeal(selected)"><label>{{ canAppeal(selected) ? 'Пояснення для апеляції' : 'Додати пояснення' }}<textarea v-model="statement" maxlength="4000" rows="4" /></label><label v-if="canAddEvidence(selected)">Файли доказів<input type="file" multiple accept="image/jpeg,image/png,image/webp,image/heic,video/mp4,application/pdf" @change="files = [...$event.target.files]" /></label><div class="request-actions"><button v-if="canAddEvidence(selected)" class="feed-create" :disabled="busy || !statement.trim()" @click="submitEvidence">Надіслати докази</button><button v-if="canAppeal(selected)" class="feed-create" :disabled="busy || !statement.trim()" @click="appeal">Подати апеляцію</button></div></template></section><section v-if="selected && tab !== 'incidents'" class="detail-panel"><button class="workspace-close" @click="selected = null">×</button><h2>{{ translateEnum(selected.kind || selected.rule) }}</h2><p v-if="selected.explanation">{{ selected.explanation }}</p><p v-if="selected.justification">{{ selected.justification }}</p><p>Статус: {{ selected.status ? translateEnum(selected.status) : (selected.isActive ? 'чинна' : 'нечинна') }}</p><p v-if="selected.step">Крок: {{ selected.step }}</p><p v-if="selected.expiresAt">Діє до: {{ date(selected.expiresAt) }}</p><p v-if="selected.contest">Оскарження подано: {{ selected.contest.statement }}</p></section></section>
</template>
