<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { dispatch } from '../services/dispatch.js'
import { trust } from '../services/trust.js'
import { requests } from '../services/requests.js'
import { categories } from '../services/masters.js'
import { translateEnum } from '../utils/translations.js'

const props = defineProps({ isAdministrator: Boolean })
const tab = ref('distributions')
const records = ref([])
const selected = ref(null)
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const page = ref(1)
const hasNext = ref(false)
const decision = ref({ outcome: 'ViolationConfirmed', justification: '' })const appealDecision = ref({ outcome: 'DecisionUpheld', justification: '' })
const statusFilter = ref('')
const history = ref([])
const mediaUrls = ref([])
const master = ref(null)
const categoryForm = ref({ id: null, name: '', description: '' })
const incident = () => selected.value?.incident || selected.value
const confirmedViolation = () => (incident()?.finalOutcome || incident()?.decision?.outcome) === 'ViolationConfirmed'
const statusOptions = { distributions: ['Open', 'Accepted', 'Withdrawn'], incidents: ['Open', 'InReview', 'Decided', 'UnderAppeal', 'Closed'], measures: ['PendingReview', 'Escalated', 'Confirmed', 'Lifted', 'Expired'], requests: ['Draft', 'Published', 'Expired', 'InProgress', 'AwaitingConfirmation', 'Completed', 'Failed', 'Cancelled', 'Disputed'] }
const sanction = ref({ subjectRole: 'Master', step: 1, justification: '' })
const policy = ref({ weights: { reputation: .35, proximity: .25, reliability: .25, fairness: .15 }, republicationBonus: .1, restrictionPenalty: .2, waves: [{ number: 1, topShare: .2, minimumCandidates: 5, windowInMinutes: 10 }, { number: 2, topShare: .5, minimumCandidates: 0, windowInMinutes: 20 }, { number: 3, topShare: 1, minimumCandidates: 0, windowInMinutes: null }], newcomerQuota: { share: .15, completedRequestsThreshold: 10 }, limits: { activeRequestsLimit: 3, cooldownAfterRefusalInMinutes: 30, acceptanceAttemptsPerMinute: 10, throttledAcceptanceIntervalInMinutes: 10 }, effectiveFrom: '' })
const date = value => value ? new Date(value).toLocaleString('uk-UA') : '—'
const incidentId = () => selected.value?.incident?.id || selected.value?.id

async function load() {
  loading.value = true
  error.value = ''
  try {
    const filters = { pageNumber: page.value, ...(statusFilter.value ? { status: statusFilter.value } : {}) }
    if (tab.value === 'categories') {
      records.value = await categories.list(true)
      hasNext.value = false
      return
    }
    const data = tab.value === 'distributions' ? await dispatch.distributions(filters) : tab.value === 'incidents' ? await trust.supportIncidents(filters) : tab.value === 'measures' ? await trust.supportMeasures(filters) : tab.value === 'sanctions' ? await trust.supportSanctions({ pageNumber: page.value }) : tab.value === 'requests' ? await requests.support({ pageNumber: page.value, pageSize: 20, ...(statusFilter.value ? { status: statusFilter.value } : {}) }) : await dispatch.policies({ pageNumber: page.value })
    records.value = data.items || []
    hasNext.value = !!data.hasNextPage
  } catch (err) { error.value = err.message } finally { loading.value = false }
}

function switchTab(value) {
  tab.value = value
  page.value = 1
  statusFilter.value = ''
  selected.value = null
  master.value = null
  load()
}

async function open(record) {
  error.value = ''
  master.value = null
  try {
    if (tab.value === 'requests') {
      selected.value = await requests.supportDetail(record.id)
      history.value = await requests.supportHistory(record.id)
      mediaUrls.value.forEach(file => URL.revokeObjectURL(file.url))
      mediaUrls.value = await Promise.all((selected.value.mediaFiles || []).map(async (file, index) => ({ id: file.id, name: `Фото ${index + 1}`, url: URL.createObjectURL(await requests.supportMedia(record.id, file.id)) })))
      return
    }
    if (tab.value === 'categories') {
      selected.value = record
      categoryForm.value = { id: record.id, name: record.name, description: record.description || '' }
      return
    }
    selected.value = tab.value === 'distributions' ? await dispatch.distribution(record.id) : tab.value === 'incidents' ? await trust.supportIncident(record.id) : tab.value === 'policies' ? await dispatch.policy(record.id) : tab.value === 'measures' ? await trust.supportMeasure(record.id) : record
  } catch (err) { error.value = err.message }
}

async function openMaster(masterId) {
  try { master.value = await dispatch.master(masterId) } catch (err) { error.value = err.message }
}

async function confirmStepUp() {
  await run(async () => { master.value = await dispatch.confirmStepUp(master.value.masterId) })
}

async function downloadEvidence(evidence, file) {
  try {
    const url = URL.createObjectURL(await trust.evidenceFile(incidentId(), evidence.id, file.index))
    window.open(url, '_blank', 'noopener')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (err) { error.value = err.message }
}

async function saveCategory() {
  if (!props.isAdministrator || !categoryForm.value.name.trim()) return
  const body = { name: categoryForm.value.name.trim(), description: categoryForm.value.description.trim() || null }
  await run(async () => {
    selected.value = categoryForm.value.id ? await categories.update(categoryForm.value.id, body) : await categories.create(body)
    categoryForm.value = { id: null, name: '', description: '' }
  })
}

async function toggleCategory(record) {
  if (!props.isAdministrator) return
  await run(async () => { selected.value = record.status === 'Active' ? await categories.archive(record.id) : await categories.activate(record.id) })
}

async function run(operation) { if (busy.value) return; busy.value = true; try { await operation(); await load() } catch (err) { error.value = err.message } finally { busy.value = false } }
async function take() { await run(async () => { selected.value = await trust.takeIncident(incidentId()) }) }
async function decide() { if (decision.value.justification.trim()) await run(async () => { selected.value = await trust.decideIncident(incidentId(), { ...decision.value, justification: decision.value.justification.trim() }) }) }
async function decideAppeal() { if (appealDecision.value.justification.trim()) await run(async () => { selected.value = await trust.decideAppeal(incidentId(), { ...appealDecision.value, justification: appealDecision.value.justification.trim() }) }) }
async function imposeSanction() { if (sanction.value.justification.trim()) await run(() => trust.imposeSanction(incidentId(), { ...sanction.value, justification: sanction.value.justification.trim() })) }
async function measure(action) { const justification = window.prompt('Вкажіть обґрунтування')?.trim(); if (justification) await run(async () => { selected.value = action === 'confirm' ? await trust.confirmMeasure(selected.value.id, justification) : await trust.liftMeasure(selected.value.id, justification) }) }
async function liftSanction() { const justification = window.prompt('Вкажіть обґрунтування')?.trim(); if (justification) await run(async () => { selected.value = await trust.liftSanction(selected.value.id, justification) }) }
async function createPolicy() { if (!props.isAdministrator) return; await run(async () => { const body = JSON.parse(JSON.stringify(policy.value)); if (!body.effectiveFrom) delete body.effectiveFrom; await dispatch.createPolicy(body) }) }
onMounted(load)
onUnmounted(() => mediaUrls.value.forEach(file => URL.revokeObjectURL(file.url)))
</script>

<template>
  <section class="workspace">
    <div class="workspace-heading"><div><p class="workspace-kicker">PLATFORM SUPPORT</p><h1>Моніторинг та арбітраж</h1></div><button class="feed-create" :disabled="loading" @click="load">Оновити</button></div>
    <div class="request-actions"><button class="feed-create" :aria-pressed="tab === 'distributions'" @click="switchTab('distributions')">Розподіли</button><button class="feed-create" :aria-pressed="tab === 'requests'" @click="switchTab('requests')">Заявки</button><button class="feed-create" :aria-pressed="tab === 'incidents'" @click="switchTab('incidents')">Інциденти</button><button class="feed-create" :aria-pressed="tab === 'measures'" @click="switchTab('measures')">Заходи</button><button class="feed-create" :aria-pressed="tab === 'sanctions'" @click="switchTab('sanctions')">Санкції</button><button class="feed-create" :aria-pressed="tab === 'policies'" @click="switchTab('policies')">Параметри</button><button v-if="isAdministrator" class="feed-create" :aria-pressed="tab === 'categories'" @click="switchTab('categories')">Категорії</button></div>
    <div v-if="statusOptions[tab]" class="request-actions"><select v-model="statusFilter" aria-label="Статус" @change="page = 1; load()"><option value="">Усі статуси</option><option v-for="value in statusOptions[tab]" :key="value" :value="value">{{ translateEnum(value) }}</option></select></div>
    <p v-if="error" class="request-error" role="alert">{{ error }}</p><p v-if="loading" role="status">Завантаження…</p>
    <form v-if="tab === 'categories' && isAdministrator" class="workspace-form detail-panel" @submit.prevent="saveCategory"><h3>{{ categoryForm.id ? 'Редагувати категорію' : 'Нова категорія' }}</h3><label>Назва<input v-model="categoryForm.name" maxlength="100" required /></label><label>Опис<textarea v-model="categoryForm.description" maxlength="1000" rows="2" /></label><div class="request-actions"><button class="feed-create" :disabled="busy">{{ categoryForm.id ? 'Зберегти' : 'Створити' }}</button><button v-if="categoryForm.id" type="button" class="feed-create" @click="categoryForm = { id: null, name: '', description: '' }">Скасувати</button></div></form>
    <div class="feed-cards"><article v-for="record in records" :key="record.id" class="feed-request"><div class="feed-request-top"><span class="feed-category">{{ tab === 'policies' ? `Чинна від ${date(record.effectiveFrom)}` : translateEnum(record.status || record.rule || record.kind) }}</span><span v-if="record.currentWave">Хвиля {{ record.currentWave }}</span></div><h2>{{ record.name || record.summary || `${{ incidents: translateEnum(record.kind), requests: 'Заявка', policies: 'Версія параметрів' }[tab] || 'Запис'} №${record.id.slice(0, 8)}` }}</h2><p v-if="record.createdAt && tab === 'requests'">Створено: {{ date(record.createdAt) }}</p><p v-if="record.requestId">Заявка: {{ record.requestId }}</p><p v-if="record.decisionDue">Рішення до: {{ date(record.decisionDue) }}</p><p v-if="record.candidatesCount != null">Кандидатів: {{ record.candidatesCount }}</p><button class="feed-create" @click="open(record)">Переглянути</button></article><p v-if="!loading && !records.length" class="feed-empty">Немає записів за заданими умовами.</p></div>
    <div class="request-actions"><button class="feed-create" :disabled="page === 1 || loading" @click="page--; load()">Назад</button><span>Сторінка {{ page }}</span><button class="feed-create" :disabled="!hasNext || loading" @click="page++; load()">Далі</button></div>
    <section v-if="selected" class="detail-panel"><button class="workspace-close" @click="selected = null">×</button>
      <template v-if="tab === 'distributions'"><h2>Розподіл заявки</h2><p>Поточна хвиля: {{ selected.currentWave }} · наступна: {{ date(selected.nextWaveAt) }}</p><h3>Кандидати</h3><div v-for="candidate in selected.candidates" :key="candidate.masterId" class="candidate-row"><button type="button" class="account-option" style="padding: 0" @click="openMaster(candidate.masterId)">{{ candidate.masterId }}{{ candidate.isNewcomer ? ' · новачок' : '' }}</button><span>Хвиля {{ candidate.wave }}</span><strong>{{ Math.round((candidate.score?.total || 0) * 100) }}%</strong></div>
        <div v-if="master" class="workspace-form"><h3>Майстер у Dispatch</h3><p>Приймання: {{ master.status.isReceivingRequests ? 'увімкнено' : 'вимкнено' }} · активні: {{ master.status.activeRequests }} / {{ master.status.activeRequestsLimit }} · репутація: {{ Math.round((master.performance?.reputation || 0) * 100) }}% · виконано: {{ master.performance?.completedRequests }}</p><p v-for="item in master.measures.filter(value => value.isActive)" :key="item.id">Захід: {{ translateEnum(item.kind) }}<span v-if="item.endsAt"> до {{ date(item.endsAt) }}</span></p><p v-if="master.automationSuspectedAt" class="workspace-notice">Підозра на автоматизацію з {{ date(master.automationSuspectedAt) }}.</p><button v-if="master.status.isStepUpRequired" class="feed-create" :disabled="busy" @click="confirmStepUp">Підтвердити додаткову перевірку</button></div></template>
      <template v-else-if="tab === 'requests'"><h2>Заявка №{{ selected.id.slice(0, 8) }}</h2><p>Статус: {{ translateEnum(selected.status) }}</p><p>{{ selected.description }}</p><p v-if="selected.address"><strong>Адреса:</strong> {{ selected.address.value }}</p><p>Клієнт: {{ selected.clientId }}</p><p v-if="selected.assignment">Майстер: <button type="button" class="account-option" style="display: inline; width: auto; padding: 0" @click="openMaster(selected.assignment.masterId)">{{ selected.assignment.masterId }}</button> · прибуття до {{ date(selected.assignment.expectedArrivalAt) }}</p><p v-if="selected.failure">Зрив: {{ translateEnum(selected.failure.kind) }} · {{ selected.failure.reason }}</p><p v-if="selected.cancellationReason">Скасування: {{ selected.cancellationReason }}</p><p v-if="selected.incidentId">Інцидент: {{ selected.incidentId }}</p><div v-if="mediaUrls.length" class="media-grid"><a v-for="file in mediaUrls" :key="file.id" :href="file.url" target="_blank" rel="noopener"><img :src="file.url" :alt="file.name" /><span>{{ file.name }}</span></a></div><h3>Історія</h3><ol class="history-list"><li v-for="row in history" :key="row.id">{{ translateEnum(row.to) }} · {{ translateEnum(row.transition) }} · {{ date(row.occurredAt) }}<small v-if="row.reason">{{ row.reason }}</small></li></ol>
        <div v-if="master" class="workspace-form"><h3>Майстер у Dispatch</h3><p>Приймання: {{ master.status.isReceivingRequests ? 'увімкнено' : 'вимкнено' }} · активні: {{ master.status.activeRequests }} / {{ master.status.activeRequestsLimit }}</p><button v-if="master.status.isStepUpRequired" class="feed-create" :disabled="busy" @click="confirmStepUp">Підтвердити додаткову перевірку</button></div></template>
      <template v-else-if="tab === 'categories'"><h2>{{ selected.name }}</h2><p>{{ selected.description || 'Без опису' }}</p><p>Статус: {{ translateEnum(selected.status) }}</p><div v-if="isAdministrator" class="request-actions"><button class="feed-create" :disabled="busy" @click="toggleCategory(selected)">{{ selected.status === 'Active' ? 'Архівувати' : 'Активувати' }}</button></div></template>
      <template v-else-if="tab === 'incidents'"><h2>{{ translateEnum(selected.incident?.kind || selected.kind) }} №{{ incidentId()?.slice(0, 8) }}</h2><p>{{ selected.incident?.summary || selected.summary }}</p><p>Статус: {{ translateEnum(selected.incident?.status || selected.status) }}</p><p v-if="incident()?.decisionDue">Рішення до: {{ date(incident().decisionDue) }}{{ incident().isDecisionOverdue ? ' (прострочено)' : '' }}</p><p v-if="incident()?.decision">Рішення: {{ translateEnum(incident().decision.outcome) }} · {{ incident().decision.justification }}</p><p v-if="incident()?.appeal">Апеляція: {{ incident().appeal.statement }}</p>
        <h3 v-if="incident()?.evidence?.length">Докази</h3><div v-for="evidence in incident()?.evidence || []" :key="evidence.id" class="candidate-row"><span>{{ evidence.statement }} · {{ date(evidence.submittedAt) }}</span><span></span><span><button v-for="file in evidence.files" :key="file.index" type="button" class="feed-create" @click="downloadEvidence(evidence, file)">Файл {{ file.index + 1 }}</button></span></div>
        <p v-for="item in selected.activeMeasures || []" :key="item.id">Активний захід: {{ translateEnum(item.rule) }}</p><p v-for="item in selected.sanctions || []" :key="item.id">Санкція: {{ translateEnum(item.kind) }} · крок {{ item.step }} · {{ item.isActive ? 'чинна' : 'нечинна' }}</p>
        <button v-if="(selected.incident?.status || selected.status) === 'Open'" class="feed-create" :disabled="busy" @click="take">Взяти в роботу</button><form v-if="incident()?.status === 'InReview'" class="workspace-form" @submit.prevent="decide"><h3>Рішення щодо інциденту</h3><label>Висновок<select v-model="decision.outcome"><option value="ViolationConfirmed">Порушення підтверджено</option><option value="ViolationNotConfirmed">Порушення не підтверджено</option></select></label><label>Обґрунтування<textarea v-model="decision.justification" required rows="3" /></label><button class="feed-create" :disabled="busy">Ухвалити рішення</button></form><form v-if="confirmedViolation() && ['Decided', 'Closed'].includes(incident()?.status)" class="workspace-form" @submit.prevent="imposeSanction"><h3>Накласти санкцію</h3><label>Сторона<select v-model="sanction.subjectRole"><option value="Client">Клієнт</option><option value="Master">Майстер</option></select></label><label>Крок<input v-model.number="sanction.step" type="number" min="1" required /></label><label>Обґрунтування<textarea v-model="sanction.justification" required rows="3" /></label><button class="feed-create" :disabled="busy">Накласти санкцію</button></form><form v-if="isAdministrator && incident()?.status === 'UnderAppeal'" class="workspace-form" @submit.prevent="decideAppeal"><h3>Рішення щодо апеляції</h3><label>Висновок<select v-model="appealDecision.outcome"><option value="DecisionUpheld">Залишити чинним</option><option value="DecisionOverturned">Скасувати рішення</option></select></label><label>Обґрунтування<textarea v-model="appealDecision.justification" required rows="3" /></label><button class="feed-create" :disabled="busy">Розглянути апеляцію</button></form></template>
      <template v-else-if="tab === 'measures'"><h2>{{ translateEnum(selected.rule) }}</h2><p>{{ selected.explanation }}</p><p>Статус: {{ translateEnum(selected.status) }}</p><p v-if="selected.contest">Оскарження: {{ selected.contest.statement }}</p><button v-if="['PendingReview', 'Escalated'].includes(selected.status)" class="feed-create" :disabled="busy" @click="measure('confirm')">Підтвердити</button><button v-if="['PendingReview', 'Escalated', 'Confirmed'].includes(selected.status)" class="feed-create" :disabled="busy" @click="measure('lift')">Зняти</button></template>
      <template v-else-if="tab === 'sanctions'"><h2>{{ translateEnum(selected.kind) }}</h2><p>{{ selected.justification }}</p><p>Статус: {{ selected.isActive ? 'чинна' : 'нечинна' }}</p><button v-if="selected.isActive" class="feed-create" :disabled="busy" @click="liftSanction">Зняти санкцію</button></template>
      <template v-else><h2>Версія параметрів</h2><pre>{{ JSON.stringify(selected, null, 2) }}</pre><form v-if="isAdministrator" class="workspace-form" @submit.prevent="createPolicy"><h3>Створити нову версію</h3><label>Чинна від<input v-model="policy.effectiveFrom" type="datetime-local" /></label><label>Вага репутації<input v-model.number="policy.weights.reputation" type="number" min="0" max="1" step="0.01" required /></label><label>Вага близькості<input v-model.number="policy.weights.proximity" type="number" min="0" max="1" step="0.01" required /></label><label>Вага надійності<input v-model.number="policy.weights.reliability" type="number" min="0" max="1" step="0.01" required /></label><label>Вага справедливості<input v-model.number="policy.weights.fairness" type="number" min="0" max="1" step="0.01" required /></label><label>Ліміт активних заявок<input v-model.number="policy.limits.activeRequestsLimit" type="number" min="1" required /></label><button class="feed-create" :disabled="busy">Створити версію</button></form><p v-else>Створювати версії параметрів може лише PlatformAdministrator.</p></template>
    </section>
  </section>
</template>
