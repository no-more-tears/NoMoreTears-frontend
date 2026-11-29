<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue'

const props = defineProps({ area: Object })
const container = ref(null)
const error = ref('')
let map
let disposed = false

onMounted(async () => {
  try {
    const L = window.L || await import(/* @vite-ignore */ 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet-src.esm.js')
    if (disposed) return
    if (!document.querySelector('link[data-review-map]')) {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'
      link.dataset.reviewMap = 'true'
      document.head.append(link)
    }
    map = L.map(container.value).setView([49, 31], 6)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map)
    const area = props.area
    let layer
    if (area?.boundary?.length >= 3) {
      layer = L.polygon(area.boundary.map(p => [p.latitude, p.longitude])).addTo(map)
    } else if (area?.center) {
      const point = [area.center.latitude, area.center.longitude]
      layer = L.circle(point, { radius: area.radiusInKilometers * 1000 }).addTo(map)
      L.circleMarker(point).addTo(map)
    }
    if (layer) map.fitBounds(layer.getBounds(), { padding: [24, 24], maxZoom: 14 })
  } catch {
    error.value = 'Не вдалося завантажити карту.'
  }
})

onBeforeUnmount(() => {
  disposed = true
  map?.remove()
})
</script>

<template>
  <div>
    <div ref="container" class="review-map" aria-label="Зона обслуговування" />
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>
