const cache = new Map()
let queue = Promise.resolve()
let lastRequest = 0

export function getLocationByCoordinates(lat, lon) {
  const key = `${Number(lat).toFixed(5)},${Number(lon).toFixed(5)}`
  if (cache.has(key)) return cache.get(key)

  const task = queue.then(async () => {
    await new Promise(resolve => setTimeout(resolve, Math.max(0, 1100 - (Date.now() - lastRequest))))
    lastRequest = Date.now()
    const params = new URLSearchParams({
      format: 'jsonv2', lat, lon, addressdetails: 1,
      'accept-language': 'uk', zoom: 18
    })
    const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`)
    if (!response.ok) throw new Error('Не вдалося визначити місцезнаходження')
    const data = await response.json()
    const address = data.address || {}
    return {
      city: address.city || address.town || address.village || address.municipality,
      district: address.city_district || address.suburb || address.district,
      fullAddress: data.display_name
    }
  })
  queue = task.catch(() => {})
  cache.set(key, task)
  task.catch(() => cache.delete(key))
  return task
}
