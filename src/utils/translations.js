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
  Polygon: 'Полігон',
  Draft: 'Чернетка',
  Published: 'Опублікована',
  Expired: 'Строк очікування минув',
  InProgress: 'У роботі',
  AwaitingConfirmation: 'Очікує підтвердження',
  Cancelled: 'Скасована',
  Disputed: 'Спірна',
  Created: 'Створено',
  MarkedAsDone: 'Позначено виконаною',
  CompletionConfirmed: 'Виконання підтверджено',
  CompletionObjected: 'Є заперечення',
  NoShowReported: 'Повідомлено про неявку',
  RefusedByMaster: 'Майстер відмовився',
  Reputation: 'Репутація',
  Proximity: 'Близькість',
  Reliability: 'Надійність',
  Fairness: 'Справедливість',
  Open: 'Відкритий',
  InReview: 'На розгляді',
  Decided: 'Рішення ухвалено',
  UnderAppeal: 'Оскаржується',
  Closed: 'Закритий',
  Complaint: 'Скарга',
  Normal: 'Звичайний',
  High: 'Високий',
  ViolationConfirmed: 'Порушення підтверджено',
  ViolationNotConfirmed: 'Порушення не підтверджено',
  DecisionUpheld: 'Рішення залишено чинним',
  DecisionOverturned: 'Рішення скасовано',
  WaveOneExclusion: 'Виключення з першої хвилі',
  Cooldown: 'Охолодження',
  AcceptanceThrottle: 'Обмеження частоти прийняття',
  StepUpVerification: 'Додаткова перевірка',
  PendingReview: 'Очікує перевірки',
  Escalated: 'Передано на розгляд',
  Confirmed: 'Підтверджено',
  Lifted: 'Знято',
  Accepted: 'Прийнято',
  Withdrawn: 'Відкликано',
  NoShow: 'Неявка',
  MasterRefusal: 'Відмова майстра'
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
