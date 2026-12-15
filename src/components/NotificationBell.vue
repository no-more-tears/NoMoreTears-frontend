<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { Bell } from 'lucide-vue-next'
import { notifications, notificationRoute } from '../services/notifications.js'

const emit = defineEmits(['navigate'])

const POLL_INTERVAL = 30_000
const opened = ref(false)
const anchor = ref(null)
const items = ref([])
const unread = ref(0)
const loading = ref(false)
const error = ref('')
const hasNext = ref(false)
const page = ref(1)
const seen = new Set()
let timer
let first = true

const date = value => value ? new Date(value).toLocaleString('uk-UA') : ''
async function poll() {
  window.clearTimeout(timer)
  try {
    const { count } = await notifications.unreadCount()
    if (count > unread.value || first) {
      const latest = await notifications.list({ unreadOnly: true, pageSize: 20 })
      const fresh = (latest.items || []).filter(item => !seen.has(item.id))
      latest.items?.forEach(item => seen.add(item.id))
      if (fresh.length && !first) {
        window.dispatchEvent(new CustomEvent('nmt:notifications', { detail: fresh }))
      }
    }
    first = false
    unread.value = count
    if (opened.value && page.value === 1) await load()
  } catch {
  } finally {
    if (!document.hidden) timer = window.setTimeout(poll, POLL_INTERVAL)
  }
}

async function load(next = 1) {
  loading.value = true
  error.value = ''
  try {
    const data = await notifications.list({ pageNumber: next, pageSize: 10 })
    items.value = next === 1 ? data.items || [] : [...items.value, ...(data.items || [])]
    hasNext.value = !!data.hasNextPage
    page.value = next
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

function toggle() {
  opened.value = !opened.value
  if (opened.value) load()
}

async function open(item) {
  try {
    if (!item.isRead) {
      const updated = await notifications.read(item.id)
      items.value = items.value.map(value => value.id === item.id ? updated : value)
      unread.value = Math.max(0, unread.value - 1)
    }
  } catch (err) {
    error.value = err.message
    return
  }
  opened.value = false
  emit('navigate', notificationRoute(item))
}

async function readAll() {
  try {
    const result = await notifications.readAll()
    unread.value = result.unreadCount
    items.value = items.value.map(item => ({ ...item, isRead: true }))
  } catch (err) {
    error.value = err.message
  }
}

async function remove(item) {
  try {
    const result = await notifications.remove(item.id)
    unread.value = result.unreadCount
    items.value = items.value.filter(value => value.id !== item.id)
  } catch (err) {
    error.value = err.message
  }
}

function outside(e) {
  if (anchor.value && !anchor.value.contains(e.target)) opened.value = false
}

function visibility() {
  if (!document.hidden) poll()
}

onMounted(() => {
  poll()
  document.addEventListener('pointerdown', outside)
  document.addEventListener('visibilitychange', visibility)
})

onUnmounted(() => {
  window.clearTimeout(timer)
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('visibilitychange', visibility)
})
</script>

<template>
  <div ref="anchor" class="account-anchor">
    <button
      class="feed-icon-button"
      :aria-label="unread ? `Сповіщення: ${unread} непрочитаних` : 'Сповіщення'"
      :aria-expanded="opened"
      style="position: relative"
      @click="toggle"
    >
      <Bell :size="19" />
      <span
        v-if="unread"
        style="position: absolute; top: -6px; right: -6px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--accent); color: #fff; font-size: 11px; line-height: 18px; text-align: center"
      >{{ unread > 99 ? '99+' : unread }}</span>
    </button>

    <Transition name="account-pop">
      <div v-if="opened" class="account-popup" style="max-height: 70vh; overflow: auto">
        <div class="account-heading">
          Сповіщення
          <button v-if="unread" class="account-option" style="width: auto; display: inline; float: right; padding: 0; font-size: 12px" @click="readAll">
            Прочитати всі
          </button>
        </div>

        <p v-if="error" class="request-error" role="alert">{{ error }}</p>
        <p v-if="loading && !items.length" role="status">Завантаження…</p>
        <p v-if="!loading && !items.length" class="feed-empty">Сповіщень немає.</p>

        <div v-for="item in items" :key="item.id">
          <div class="account-divider" />
          <button class="account-option" style="display: grid; gap: 4px" @click="open(item)">
            <strong :style="{ opacity: item.isRead ? .65 : 1 }">{{ item.isRead ? '' : '● ' }}{{ item.title }}</strong>
            <small style="color: var(--muted)">{{ item.body }}</small>
            <small style="color: var(--muted)">{{ date(item.createdAt || item.occurredAt) }}</small>
          </button>
          <button class="account-option account-logout" style="padding-top: 0; font-size: 12px" @click="remove(item)">Видалити</button>
        </div>

        <button v-if="hasNext" class="account-option" :disabled="loading" @click="load(page + 1)">Показати ще</button>
      </div>
    </Transition>
  </div>
</template>
