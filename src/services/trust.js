import { request } from './api.js'

const root = '/api/trust'
const id = value => encodeURIComponent(value)
const page = filters => new URLSearchParams({ pageNumber: 1, pageSize: 20, ...filters })
const call = (url, method = 'GET', body, responseType = 'json') => request(url, { method, body, auth: true, responseType })

export const trust = {
  createReview: body => call(`${root}/reviews`, 'POST', body),
  myReviews: (filters = {}) => call(`${root}/reviews/me?${page(filters)}`),
  masterProfile: masterId => call(`${root}/masters/${id(masterId)}/profile`),
  masterReviews: (masterId, filters = {}) => call(`${root}/masters/${id(masterId)}/reviews?${page(filters)}`),
  uploadEvidence: file => { const body = new FormData(); body.append('file', file); return call(`${root}/evidence-files`, 'POST', body) },
  createComplaint: body => call(`${root}/complaints`, 'POST', body),
  incidents: (filters = {}) => call(`${root}/incidents?${page(filters)}`),
  incident: incidentId => call(`${root}/incidents/${id(incidentId)}`),
  addEvidence: (incidentId, body) => call(`${root}/incidents/${id(incidentId)}/evidence`, 'POST', body),
  appeal: (incidentId, statement) => call(`${root}/incidents/${id(incidentId)}/appeal`, 'POST', { statement }),
  measures: (filters = {}) => call(`${root}/measures?${page(filters)}`),
  contestMeasure: (measureId, statement) => call(`${root}/measures/${id(measureId)}/contest`, 'POST', { statement }),
  sanctions: (filters = {}) => call(`${root}/sanctions?${page(filters)}`),
  supportIncidents: (filters = {}) => call(`${root}/support/incidents?${page(filters)}`),
  supportIncident: incidentId => call(`${root}/support/incidents/${id(incidentId)}`),
  takeIncident: incidentId => call(`${root}/support/incidents/${id(incidentId)}/take`, 'POST'),
  decideIncident: (incidentId, body) => call(`${root}/support/incidents/${id(incidentId)}/decision`, 'POST', body),
  decideAppeal: (incidentId, body) => call(`${root}/support/incidents/${id(incidentId)}/appeal-decision`, 'POST', body),
  imposeSanction: (incidentId, body) => call(`${root}/support/incidents/${id(incidentId)}/sanctions`, 'POST', body),
  evidenceFile: (incidentId, evidenceId, fileIndex) => call(`${root}/support/incidents/${id(incidentId)}/evidence/${id(evidenceId)}/files/${fileIndex}`, 'GET', undefined, 'blob'),
  supportSanctions: (filters = {}) => call(`${root}/support/sanctions?${page(filters)}`),
  liftSanction: (sanctionId, justification) => call(`${root}/support/sanctions/${id(sanctionId)}/lift`, 'POST', { justification }),
  supportMeasures: (filters = {}) => call(`${root}/support/measures?${page(filters)}`),
  supportMeasure: measureId => call(`${root}/support/measures/${id(measureId)}`),
  confirmMeasure: (measureId, justification) => call(`${root}/support/measures/${id(measureId)}/confirm`, 'POST', { justification }),
  liftMeasure: (measureId, justification) => call(`${root}/support/measures/${id(measureId)}/lift`, 'POST', { justification })
}
