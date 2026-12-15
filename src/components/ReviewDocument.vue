<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { masters } from '../services/masters.js'
import { translateEnum } from '../utils/translations.js'

const props = defineProps({ master: Object, document: Object })
const url = ref('')
const mime = ref('')
const text = ref('')
const status = ref('Завантаження документа…')
let disposed = false
let worker
let pdf

async function parse() {
  try {
    const blob = await masters.reviewDocument(props.master.id, props.document.id)
    if (disposed) return
    mime.value = blob.type
    url.value = URL.createObjectURL(blob)
    status.value = 'Розпізнавання тексту…'
    const parts = []
    async function recognize(source) {
      if (!worker) {
        const module = await import(/* @vite-ignore */ 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.esm.min.js')
        const instance = await module.createWorker('ukr+eng')
        if (disposed) {
          await instance.terminate()
          return ''
        }
        worker = instance
      }
      if (disposed) return ''
      const result = await worker.recognize(source)
      return result.data.text
    }
    if (blob.type === 'application/pdf') {
      const lib = await import(/* @vite-ignore */ 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs')
      lib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs'
      pdf = await lib.getDocument({ data: await blob.arrayBuffer(), isEvalSupported: false }).promise
      for (let i = 1; i <= Math.min(pdf.numPages, 10) && !disposed; i++) {
        const page = await pdf.getPage(i)
        const content = await page.getTextContent()
        let value = content.items.map(item => item.str || '').join(' ')
        if (!value.trim()) {
          const viewport = page.getViewport({ scale: 1.5 })
          const canvas = window.document.createElement('canvas')
          canvas.width = viewport.width
          canvas.height = viewport.height
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
          value = await recognize(canvas)
        }
        parts.push(value)
      }
      if (pdf.numPages > 10) parts.push('[Оброблено лише перші 10 сторінок]')
    } else if (blob.type.startsWith('image/')) {
      parts.push(await recognize(blob))
    } else {
      throw new Error('Непідтримуваний формат документа.')
    }
    if (!disposed) {
      text.value = parts.join('\n').trim()
      status.value = text.value ? 'Розпізнавання завершено' : 'Текст не знайдено'
    }
  } catch (error) {
    if (!disposed) status.value = `Не вдалося розпізнати: ${error.message}`
  } finally {
    await worker?.terminate()
    worker = null
    await pdf?.destroy()
    pdf = null
  }
}

onMounted(parse)
onBeforeUnmount(() => {
  disposed = true
  if (url.value) URL.revokeObjectURL(url.value)
  worker?.terminate()
  pdf?.destroy()
})
</script>

<template>
  <article class="review-document">
    <strong>{{ translateEnum(document.kind) }}</strong>
    <small>{{ document.fileName || (document.uploadedAt ? new Date(document.uploadedAt).toLocaleString('uk-UA') : 'Документ') }}</small>
    <img v-if="url && mime.startsWith('image/')" :src="url" alt="Документ майстра" />
    <iframe v-else-if="url && mime === 'application/pdf'" :src="url" title="PDF документа" />
    <a v-if="url" :href="url" :download="document.fileName || `${document.kind === 'Identity' ? 'identity' : 'qualification'}-${String(document.id).slice(0, 8)}.${{ 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' }[document.contentType] || 'bin'}`">Завантажити оригінал</a>
    <p role="status">{{ status }}</p>
    <details v-if="text">
      <summary>Розпізнаний текст</summary>
      <pre>{{ text }}</pre>
      <p v-if="document.kind === 'Identity'">
        Ім’я та прізвище: {{ [master.firstName, master.lastName].every(name => text.toLocaleLowerCase('uk').includes(name.toLocaleLowerCase('uk'))) ? 'знайдено в тексті' : 'потрібна ручна перевірка' }}.
      </p>
      <small>Розпізнавання не підтверджує справжність документа.</small>
    </details>
  </article>
</template>
