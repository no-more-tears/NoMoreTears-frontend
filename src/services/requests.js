import { request } from './api.js'

const root = '/api/requests'
const path = id => `${root}/${encodeURIComponent(id)}`

function call(url, method = 'GET', body) {
  return request(url, { method, body, auth: true })
}

export const requests = {
  list: (pageNumber, status) => call(`${root}?${new URLSearchParams({
    pageNumber,
    pageSize: 10,
    ...(status ? { status } : {})
  })}`),
  detail: id => call(path(id)),
  history: id => call(`${path(id)}/history`),
  create: body => call(root, 'POST', body),
  update: (id, field, body) => call(`${path(id)}/${field}`, 'PUT', body),
  remove: id => call(path(id), 'DELETE'),
  upload: (id, file) => {
    const body = new FormData()
    body.append('file', file)
    return call(`${path(id)}/media`, 'POST', body)
  },
  uploadStatus: (id, uploadId) => call(`${path(id)}/uploads/${encodeURIComponent(uploadId)}`),
  action: (id, action, body) => call(`${path(id)}/${action}`, 'POST', body)
}
