<script setup>
import { onMounted, ref } from 'vue'
import { dispatch } from '../services/dispatch.js'
import { trust } from '../services/trust.js'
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
const decision = ref({ outcome: 'ViolationConfirmed', justification: '' })
const sanction = ref({ subjectRole: 'Master', step: 1, justification: '' })
const policy = ref({ weights: { reputation: .35, proximity: .25, reliability: .25, fairness: .15 }, republicationBonus: .1, restrictionPenalty: .2, waves: [{ number: 1, topShare: .2, minimumCandidates: 5, windowInMinutes: 10 }, { number: 2, topShare: .5, minimumCandidates: 0, windowInMinutes: 20 }, { number: 3, topShare: 1, minimumCandidates: 0, windowInMinutes: null }], newcomerQuota: { share: .15, completedRequestsThreshold: 10 }, limits: { activeRequestsLimit: 3, cooldownAfterRefusalInMinutes: 30, acceptanceAttemptsPerMinute: 10, throttledAcceptanceIntervalInMinutes: 10 }, effectiveFrom: '' })
const date = value => value ? new Date(value).toLocaleString('uk-UA') : '—'
const incidentId = () => selected.value?.incident?.id || selected.value?.id

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = tab.value === 'distributions' ? await dispatch.distributions({ pageNumber: page.value }) : tab.value === 'incidents' ? await trust.supportIncidents({ pageNumber: page.value }) : tab.value === 'measures' ? await trust.supportMeasures({ pageNumber: page.value }) : tab.value === 'sanctions' ? await trust.supportSanctions({ pageNumber: page.value }) : await dispatch.policies({ pageNumber: page.value })
    records.value = data.items || []
    hasNext.value = !!data.hasNextPage
  } catch (err) { error.value = err.message } finally { loading.value = false }
}

async function open(record) {
  try { selected.value = tab.value === 'distributions' ? await dispatch.distribution(record.id) : tab.value === 'incidents' ? await trust.supportIncident(record.id) : tab.value === 'policies' ? await dispatch.policy(record.id) : record } catch (err) { error.value = err.message }
}

async function run(operation) { if (busy.value) return; busy.value = true; try { await operation(); await load() } catch (err) { error.value = err.message } finally { busy.value = false } }
async function take() { await run(async () => { selected.value = await trust.takeIncident(incidentId()) }) }
async function decide() { if (decision.value.justification.trim()) await run(async () => { selected.value = await trust.decideIncident(incidentId(), { ...decision.value, justification: decision.value.justification.trim() }) }) }
async function decideAppeal() { if (decision.value.justification.trim()) await run(async () => { selected.value = await trust.decideAppeal(incidentId(), { ...decision.value, justification: decision.value.justification.trim() }) }) }
async function imposeSanction() { if (sanction.value.justification.trim()) await run(() => trust.imposeSanction(incidentId(), { ...sanction.value, justification: sanction.value.justification.trim() })) }
async function measure(action) { const justification = window.prompt('Вкажіть обґрунтування')?.trim(); if (justification) await run(() => action === 'confirm' ? trust.confirmMeasure(selected.value.id, justification) : trust.liftMeasure(selected.value.id, justification)) }
async function liftSanction() { const justification = window.prompt('Вкажіть обґрунтування')?.trim(); if (justification) await run(() => trust.liftSanction(selected.value.id, justification)) }
async function createPolicy() { if (!props.isAdministrator) return; await run(async () => { const body = JSON.parse(JSON.stringify(policy.value)); if (!body.effectiveFrom) delete body.effectiveFrom; await dispatch.createPolicy(body) }) }
onMounted(load)
</script>

<template>
  <section class="workspace">
    <div class="workspace-heading"><div><p class="workspace-kicker">PLATFORM SUPPORT</p><h1>Моніторинг та арбітраж</h1></div><button class="feed-create" :disabled="loading" @click="load">Оновити</button></div>
    <div class="request-actions"><button class="feed-create" @click="tab = 'distributions'; page = 1; load()">Розподіли</button><button class="feed-create" @click="tab = 'incidents'; page = 1; load()">Інциденти</button><button class="feed-create" @click="tab = 'measures'; page = 1; load()">Заходи</button><button class="feed-create" @click="tab = 'sanctions'; page = 1; load()">Санкції</button><button class="feed-create" @click="tab = 'policies'; page = 1; load()">Параметри</button></div>
    <p v-if="error" class="request-error" role="alert">{{ error }}</p><p v-if="loading" role="status">Завантаження…</p>
    <div class="feed-cards"><article v-for="record in records" :key="record.id" class="feed-request"><div class="feed-request-top"><span class="feed-category">{{ translateEnum(record.status || record.rule) }}</span><span v-if="record.currentWave">Хвиля {{ record.currentWave }}</span></div><h2>{{ record.summary || `Запис №${record.id.slice(0, 8)}` }}</h2><p v-if="record.requestId">Заявка: {{ record.requestId }}</p><p v-if="record.decisionDue">Рішення до: {{ date(record.decisionDue) }}</p><p v-if="record.candidatesCount != null">Кандидатів: {{ record.candidatesCount }}</p><button class="feed-create" @click="open(record)">Переглянути</button></article><p v-if="!loading && !records.length" class="feed-empty">Немає записів за заданими умовами.</p></div>
    <div class="request-actions"><button class="feed-create" :disabled="page === 1 || loading" @click="page--; load()">Назад</button><span>Сторінка {{ page }}</span><button class="feed-create" :disabled="!hasNext || loading" @click="page++; load()">Далі</button></div>
    <section v-if="selected" class="detail-panel"><button class="workspace-close" @click="selected = null">×</button>
      <template v-if="tab === 'distributions'"><h2>Розподіл заявки</h2><p>Поточна хвиля: {{ selected.currentWave }} · наступна: {{ date(selected.nextWaveAt) }}</p><h3>Кандидати</h3><div v-for="candidate in selected.candidates" :key="candidate.masterId" class="candidate-row"><span>{{ candidate.masterId }}</span><span>Хвиля {{ candidate.wave }}</span><strong>{{ Math.round((candidate.score?.total || 0) * 100) }}%</strong></div></template>
      <template v-else-if="tab === 'incidents'"><h2>{{ translateEnum(selected.incident?.kind || selected.kind) }} №{{ incidentId()?.slice(0, 8) }}</h2><p>{{ selected.incident?.summary || selected.summary }}</p><p>Статус: {{ translateEnum(selected.incident?.status || selected.status) }}</p><button v-if="(selected.incident?.status || selected.status) === 'Open'" class="feed-create" :disabled="busy" @click="take">Взяти в роботу</button><form class="workspace-form" @submit.prevent="decide"><h3>Рішення щодо інциденту</h3><label>Висновок<select v-model="decision.outcome"><option value="ViolationConfirmed">Порушення підтверджено</option><option value="ViolationNotConfirmed">Порушення не підтверджено</option></select></label><label>Обґрунтування<textarea v-model="decision.justification" required rows="3" /></label><button class="feed-create" :disabled="busy">Ухвалити рішення</button></form><form class="workspace-form" @submit.prevent="imposeSanction"><h3>Накласти санкцію</h3><label>Сторона<select v-model="sanction.subjectRole"><option value="Client">Клієнт</option><option value="Master">Майстер</option></select></label><label>Крок<input v-model.number="sanction.step" type="number" min="1" required /></label><label>Обґрунтування<textarea v-model="sanction.justification" required rows="3" /></label><button class="feed-create" :disabled="busy">Накласти санкцію</button></form><form v-if="isAdministrator && (selected.incident?.appeal || selected.appeal)" class="workspace-form" @submit.prevent="decideAppeal"><h3>Рішення щодо апеляції</h3><label>Висновок<select v-model="decision.outcome"><option value="DecisionUpheld">Залишити чинним</option><option value="DecisionOverturned">Скасувати рішення</option></select></label><label>Обґрунтування<textarea v-model="decision.justification" required rows="3" /></label><button class="feed-create" :disabled="busy">Розглянути апеляцію</button></form></template>
      <template v-else-if="tab === 'measures'"><h2>{{ translateEnum(selected.rule) }}</h2><p>{{ selected.explanation }}</p><button class="feed-create" :disabled="busy" @click="measure('confirm')">Підтвердити</button><button class="feed-create" :disabled="busy" @click="measure('lift')">Зняти</button></template>
      <template v-else-if="tab === 'sanctions'"><h2>{{ translateEnum(selected.kind) }}</h2><p>{{ selected.justification }}</p><p>Статус: {{ selected.isActive ? 'чинна' : 'нечинна' }}</p><button v-if="selected.isActive" class="feed-create" :disabled="busy" @click="liftSanction">Зняти санкцію</button></template>
      <template v-else><h2>Версія параметрів</h2><pre>{{ JSON.stringify(selected, null, 2) }}</pre><form v-if="isAdministrator" class="workspace-form" @submit.prevent="createPolicy"><h3>Створити нову версію</h3><label>Чинна від<input v-model="policy.effectiveFrom" type="datetime-local" /></label><label>Вага репутації<input v-model.number="policy.weights.reputation" type="number" min="0" max="1" step="0.01" required /></label><label>Вага близькості<input v-model.number="policy.weights.proximity" type="number" min="0" max="1" step="0.01" required /></label><label>Вага надійності<input v-model.number="policy.weights.reliability" type="number" min="0" max="1" step="0.01" required /></label><label>Вага справедливості<input v-model.number="policy.weights.fairness" type="number" min="0" max="1" step="0.01" required /></label><label>Ліміт активних заявок<input v-model.number="policy.limits.activeRequestsLimit" type="number" min="1" required /></label><button class="feed-create" :disabled="busy">Створити версію</button></form><p v-else>Створювати версії параметрів може лише PlatformAdministrator.</p></template>
    </section>
  </section>
</template>
