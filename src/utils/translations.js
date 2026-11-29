const labels = Object.freeze({
  NotSubmitted: 'Не подано',
  Pending: 'Очікує перевірки',
  Verified: 'Підтверджено',
  Rejected: 'Відхилено',
  Revoked: 'Верифікацію відкликано',
  Active: 'Активна',
  Archived: 'Архівована',
  Completed: 'Завантажено',
  Failed: 'Помилка завантаження',
  CheckError: 'Не вдалося перевірити статус',
  Identity: 'Документ особи',
  Qualification: 'Документ про кваліфікацію',
  Avatar: 'Аватарка',
  IdentityDocument: 'Документ особи',
  QualificationDocument: 'Документ про кваліфікацію',
  Warning: 'Попередження',
  Restriction: 'Обмеження',
  Suspension: 'Призупинення',
  Deverification: 'Позбавлення верифікації',
  Radius: 'Радіус',
  Polygon: 'Полігон'
})

export function translateEnum(value) {
  if (value == null || value === '') {
    return 'Не вказано'
  }

  return Object.prototype.hasOwnProperty.call(labels, value)
    ? labels[value]
    : 'Невідоме значення'
}

export function translateUploadStatus(status) {
  return status === 'Pending'
    ? 'Перевірка файлу…'
    : translateEnum(status)
}
