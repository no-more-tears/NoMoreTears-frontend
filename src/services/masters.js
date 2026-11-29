import { request } from './api.js'

const root = '/api/masters'
const me = `${root}/me`
const id = encodeURIComponent

function call(path, method = 'GET', body, responseType = 'json', auth = true) {
  return request(path, {
    method,
    body,
    responseType,
    auth
  })
}

export const masters = {
  create: data =>
    call(root, 'POST', data),

  me: () =>
    call(me),

  name: data =>
    call(`${me}/full-name`, 'PUT', data),

  area: data =>
    call(`${me}/service-area`, 'PUT', data),

  schedule: data =>
    call(`${me}/work-schedule`, 'PUT', data),

  availability: isAvailable =>
    call(`${me}/availability`, 'PUT', { isAvailable }),

  addCategory: categoryId =>
    call(`${me}/categories`, 'POST', { categoryId }),

  removeCategory: categoryId =>
    call(`${me}/categories/${id(categoryId)}`, 'DELETE'),

  avatar: data =>
    call(`${me}/avatar`, 'PUT', data),

  removeAvatar: () =>
    call(`${me}/avatar`, 'DELETE'),

  upload: data =>
    call(`${me}/documents`, 'POST', data),

  removeDocument: documentId =>
    call(`${me}/documents/${id(documentId)}`, 'DELETE'),

  document: documentId =>
    call(
      `${me}/documents/${id(documentId)}`,
      'GET',
      undefined,
      'blob'
    ),

  uploadStatus: uploadId =>
    call(`${me}/uploads/${id(uploadId)}`),

  submit: () =>
    call(`${me}/submit`, 'POST'),

  photo: masterId =>
    call(
      `${root}/${id(masterId)}/avatar`,
      'GET',
      undefined,
      'blob'
    ),

  queue: filters =>
    call(`${root}?${new URLSearchParams(filters)}`),

  detail: masterId =>
    call(`${root}/${id(masterId)}`),

  reviewDocument: (masterId, documentId) =>
    call(
      `${root}/${id(masterId)}/documents/${id(documentId)}`,
      'GET',
      undefined,
      'blob'
    ),

  review: (masterId, target, action, reason) =>
    call(
      `${root}/${id(masterId)}/${target ? `${target}/` : ''}${action}`,
      'POST',
      reason ? { reason } : undefined
    ),

  release: masterId =>
    call(`${root}/${id(masterId)}/verification-hold`, 'DELETE')
}

export const categories = {
  list: (archived = false) =>
    call(
      `/api/categories?includeArchived=${archived}`,
      'GET',
      undefined,
      'json',
      archived
    ),

  detail: categoryId =>
    call(
      `/api/categories/${id(categoryId)}`,
      'GET',
      undefined,
      'json',
      false
    ),

  create: data =>
    call('/api/categories', 'POST', data),

  update: (categoryId, data) =>
    call(`/api/categories/${id(categoryId)}`, 'PUT', data),

  archive: categoryId =>
    call(`/api/categories/${id(categoryId)}/archive`, 'POST'),

  activate: categoryId =>
    call(`/api/categories/${id(categoryId)}/activate`, 'POST')
}
