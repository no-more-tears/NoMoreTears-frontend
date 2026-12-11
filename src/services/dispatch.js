import { request } from './api.js'

const root = '/api/dispatch'
const id = value => encodeURIComponent(value)
const page = filters => new URLSearchParams({ pageNumber: 1, pageSize: 20, ...filters })
const call = (url, method = 'GET', body) => request(url, { method, body, auth: true })

export const dispatch = {
  feed: () => call(`${root}/feed`),
  feedItem: requestId => call(`${root}/feed/${id(requestId)}`),
  me: () => call(`${root}/me`),
  distributions: (filters = {}) => call(`${root}/support/distributions?${page(filters)}`),
  distribution: distributionId => call(`${root}/support/distributions/${id(distributionId)}`),
  master: masterId => call(`${root}/support/masters/${id(masterId)}`),
  confirmStepUp: masterId => call(`${root}/support/masters/${id(masterId)}/confirm-step-up`, 'POST'),
  policies: (filters = {}) => call(`${root}/policies?${page(filters)}`),
  currentPolicy: () => call(`${root}/policies/current`),
  policy: policyId => call(`${root}/policies/${id(policyId)}`),
  createPolicy: body => call(`${root}/policies`, 'POST', body)
}
