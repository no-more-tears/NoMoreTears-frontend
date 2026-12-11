<script setup>
import { onMounted, ref } from 'vue'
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
const date = value => value ? new Date(value).toLocaleString('uk-UA') : '—'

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
  const value = window.prompt('Пояснення для оскарження (до 1000 символів)')?.trim()
  if (!value || busy.value) return
  busy.value = true
  try { await trust.contestMeasure(item.id, value); await load() } catch (err) { error.value = err.message } finally { busy.value = false }
}

onMounted(load)
</script>

<template>
  <section class="workspace trust-panel"><div class="workspace-heading"><div><p class="workspace-kicker">TRUST</p><h1>Довіра та звернення</h1></div><button class="feed-create" :disabled="loading" @click="load">Оновити</button></div><div class="request-actions"><button class="feed-create" :aria-pressed="tab === 'incidents'" @click="tab = 'incidents'; page = 1; load()">Мої інциденти</button><button class="feed-create" :aria-pressed="tab === 'measures'" @click="tab = 'measures'; page = 1; load()">Тимчасові заходи</button><button class="feed-create" :aria-pressed="tab === 'sanctions'" @click="tab = 'sanctions'; page = 1; load()">Санкції</button></div><p v-if="error" class="request-error" role="alert">{{ error }}</p><p v-if="loading" role="status">Завантаження…</p><div class="feed-cards"><article v-for="item in items" :key="item.id" class="feed-request"><div class="feed-request-top"><span class="feed-category">{{ translateEnum(item.kind || item.rule) }}</span><span>{{ translateEnum(item.status) }}</span></div><h2>{{ item.summary || item.explanation || `Запис №${item.id.slice(0, 8)}` }}</h2><p v-if="item.decisionDue">Рішення до: {{ date(item.decisionDue) }}</p><p v-if="item.expiresAt">Діє до: {{ date(item.expiresAt) }}</p><div class="request-actions"><button class="feed-create" @click="open(item)">Деталі</button><button v-if="tab === 'measures' && item.isActive" class="feed-create" :disabled="busy" @click="contest(item)">Оскаржити</button></div></article><p v-if="!loading && !items.length" class="feed-empty">Записів немає.</p></div><div class="request-actions"><button class="feed-create" :disabled="page === 1 || loading" @click="page--; load()">Назад</button><span>Сторінка {{ page }}</span><button class="feed-create" :disabled="!hasNext || loading" @click="page++; load()">Далі</button></div><section v-if="selected && tab === 'incidents'" class="detail-panel"><button class="workspace-close" @click="selected = null">×</button><h2>{{ translateEnum(selected.kind) }} №{{ selected.id.slice(0, 8) }}</h2><p>{{ selected.summary }}</p><p>Статус: {{ translateEnum(selected.status) }}</p><h3>Докази</h3><p v-for="evidence in selected.evidence" :key="evidence.id">{{ evidence.statement }} · {{ date(evidence.submittedAt) }}</p><label>Додати пояснення<textarea v-model="statement" maxlength="2000" rows="4" /></label><label>Файли доказів<input type="file" multiple @change="files = [...$event.target.files]" /></label><div class="request-actions"><button class="feed-create" :disabled="busy || !statement.trim()" @click="submitEvidence">Надіслати докази</button><button v-if="selected.appealDeadline" class="feed-create" :disabled="busy || !statement.trim()" @click="appeal">Подати апеляцію</button></div></section></section>
</template>
