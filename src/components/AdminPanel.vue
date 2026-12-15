<script setup>
import { onMounted, ref } from 'vue'
import { UsersRound, LayoutGrid, ArrowUpRight } from 'lucide-vue-next'
import { users } from '../services/api.js'
import { categories } from '../services/masters.js'

const props = defineProps({ user: Object })
const section = ref('users')
const userId = ref('')
const selectedRoles = ref([])
const catalog = ref([])
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const notice = ref('')
const roleOptions = [
  { value: 0, label: 'Адміністратор платформи' },
  { value: 1, label: 'Підтримка платформи' },
  { value: 2, label: 'Майстер' },
  { value: 3, label: 'Клієнт' }
]

async function run(action, message) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try {
    await action()
    notice.value = message
  } catch (err) {
    error.value = err.message
  } finally {
    busy.value = false
  }
}

async function loadCategories() {
  loading.value = true
  try {
    catalog.value = await categories.list(true)
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

function updateRoles() {
  if (!userId.value.trim() || !selectedRoles.value.length) return
  if (!window.confirm('Замінити ролі користувача вибраним набором?')) return
  run(() => users.updateRoles(userId.value.trim(), selectedRoles.value), 'Ролі користувача оновлено.')
}

function changeAccount(active) {
  if (!userId.value.trim() || !window.confirm(active ? 'Активувати обліковий запис?' : 'Деактивувати обліковий запис?')) return
  run(() => active ? users.activate(userId.value.trim()) : users.deactivate(userId.value.trim()), active ? 'Обліковий запис активовано.' : 'Обліковий запис деактивовано.')
}

function changeCategory(item) {
  const archived = item.isArchived === true || item.status === 'Archived'
  if (!window.confirm(archived ? `Активувати категорію «${item.name}»?` : `Архівувати категорію «${item.name}»?`)) return
  run(async () => {
    if (archived) await categories.activate(item.id)
    else await categories.archive(item.id)
    await loadCategories()
  }, 'Статус категорії оновлено.')
}

onMounted(loadCategories)
</script>

<template>
  <section class="admin-panel">
    <div class="admin-intro">
      <div><h1>Панель керування<span>.</span></h1><p>Керуйте доступом користувачів і каталогом послуг платформи.</p></div>
      <div class="admin-identity"><span>ВИ УВІЙШЛИ ЯК</span><strong>{{ props.user?.username }}</strong><small>Адміністратор платформи</small></div>
    </div>
    <div class="admin-layout">
      <nav class="admin-menu" aria-label="Розділи панелі керування">
        <p>КЕРУВАННЯ</p>
        <button :class="{ active: section === 'users' }" @click="section = 'users'"><UsersRound :size="19" /><span><strong>Користувачі</strong><small>Доступ і ролі</small></span><ArrowUpRight :size="15" /></button>
        <button :class="{ active: section === 'categories' }" @click="section = 'categories'"><LayoutGrid :size="19" /><span><strong>Категорії</strong><small>Каталог послуг</small></span><ArrowUpRight :size="15" /></button>
      </nav>
      <div class="admin-content">
        <p v-if="error" class="request-error" role="alert">{{ error }}</p><p v-if="notice" class="workspace-notice" role="status">{{ notice }}</p>
        <template v-if="section === 'users'">
          <div class="admin-section-heading"><div><span>01 / ДОСТУП</span><h2>Користувачі та ролі</h2><p>Вкажіть ідентифікатор користувача для керування обліковим записом.</p></div><UsersRound :size="26" /></div>
          <form class="admin-form" @submit.prevent="updateRoles">
            <label>Ідентифікатор користувача<input v-model.trim="userId" required placeholder="UUID користувача" /></label>
            <fieldset><legend>Ролі користувача</legend><p>Вибраний набір повністю замінить поточні ролі.</p><label v-for="role in roleOptions" :key="role.value" class="admin-role"><input v-model="selectedRoles" type="checkbox" :value="role.value" /><span>{{ role.label }}</span></label></fieldset>
            <button class="admin-primary" :disabled="busy || !selectedRoles.length">Зберегти ролі <ArrowUpRight :size="16" /></button>
          </form>
          <div class="admin-account-actions"><div><strong>Статус облікового запису</strong><p>Керуйте можливістю користувача увійти на платформу.</p></div><div><button :disabled="busy || !userId" @click="changeAccount(true)">Активувати</button><button :disabled="busy || !userId" @click="changeAccount(false)">Деактивувати</button></div></div>
        </template>
        <template v-else>
          <div class="admin-section-heading"><div><span>02 / КАТАЛОГ</span><h2>Категорії послуг</h2><p>Переглядайте та змінюйте доступність категорій.</p></div><LayoutGrid :size="26" /></div>
          <p v-if="loading" role="status">Завантаження категорій…</p><p v-else-if="!catalog.length" class="admin-empty">Категорій поки немає.</p>
          <div v-else class="admin-category-list"><article v-for="item in catalog" :key="item.id"><div><strong>{{ item.name }}</strong><small>{{ item.id }}</small></div><span class="admin-badge">{{ item.isArchived || item.status === 'Archived' ? 'В архіві' : 'Активна' }}</span><button :disabled="busy" @click="changeCategory(item)">{{ item.isArchived || item.status === 'Archived' ? 'Активувати' : 'Архівувати' }}</button></article></div>
        </template>
      </div>
    </div>
  </section>
</template>
