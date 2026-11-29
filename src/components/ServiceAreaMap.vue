<script setup>
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'

const props = defineProps({
  latitude: Number,
  longitude: Number,
  radius: Number,
  selected: Boolean
})

const emit = defineEmits(['select'])

const container = ref(null)
const error = ref('')

let map
let marker
let circle
let observer
let disposed = false
let loading

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L)
  if (loading) return loading

  loading = new Promise((resolve, reject) => {
    const css = document.createElement('link')

    css.rel = 'stylesheet'
    css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
    css.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY='
    css.crossOrigin = 'anonymous'

    document.head.append(css)

    const script = document.createElement('script')

    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
    script.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo='
    script.crossOrigin = 'anonymous'

    script.onload = () => resolve(window.L)
    script.onerror = () => reject(new Error('Не вдалося завантажити карту.'))

    document.head.append(script)
  })

  return loading
}

function updateLayers() {
  if (!map) return
  if (!props.selected) return

  const point = [props.latitude, props.longitude]
  const radius = Number(props.radius) * 1000

  if (!marker) {
    marker = window.L.marker(point).addTo(map)

    circle = window.L.circle(point, {
      radius: 0
    }).addTo(map)
  }

  marker.setLatLng(point)
  circle.setLatLng(point)

  circle.setRadius(
    Number.isFinite(radius) && radius > 0 ? radius : 0
  )
}

onMounted(async () => {
  try {
    const L = await loadLeaflet()

    if (disposed) return

    map = L.map(container.value).setView(
      [props.latitude, props.longitude],
      11
    )

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map)

    map.on('click', ({ latlng }) => {
      emit('select', {
        latitude: Number(
          Math.max(-90, Math.min(90, latlng.lat)).toFixed(6)
        ),
        longitude: Number(
          latlng.wrap().lng.toFixed(6)
        )
      })
    })

    updateLayers()

    observer = new ResizeObserver(() => map?.invalidateSize())

    observer.observe(container.value)
  } catch (err) {
    error.value = err.message
  }
})

watch(
  () => [
    props.latitude,
    props.longitude,
    props.radius,
    props.selected
  ],
  updateLayers
)

onBeforeUnmount(() => {
  disposed = true

  observer?.disconnect()
  map?.remove()
})
</script>

<template>
  <div class="master-map-wrapper">
    <div
      ref="container"
      class="master-map"
      aria-label="Карта зони обслуговування"
    />

    <p
      v-if="error"
      class="masters-error"
      role="alert"
    >
      {{ error }}
    </p>
  </div>
</template>
