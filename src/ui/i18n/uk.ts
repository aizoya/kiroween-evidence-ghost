export const uk = {
  appTitle: 'Evidence Ghost',
  langToggleLabel: 'EN',
  documentsPanel: {
    heading: 'Документи',
    dropHint: 'Перетягніть PDF або TXT сюди або торкніться, щоб вибрати файл',
    addButton: 'Додати',
    deleteButton: 'Видалити',
    typeLabel: 'Тип',
    dateLabel: 'Дата',
    confirmButton: 'Підтвердити',
    cancelButton: 'Скасувати',
    subjectLabel: 'Тема',
    extractionError: 'Не вдалося прочитати файл. Спробуйте інший PDF або текстовий файл.',
    guidanceNotice: 'Це схоже на загальні роз’яснення, а не на документ із вашої справи.',
  },
  ghostView: {
    heading: 'Огляд справи',
    missingLabel: 'Відсутній',
    staleLabel: 'Застарілий',
    expiryDateLabel: 'Дійсний до:',
  },
  readinessPanel: {
    heading: 'Що зробить цю справу готовою',
    readyMessage: 'Ця справа відповідає всім вимогам.',
  },
  rulePackSelector: {
    label: 'Набір правил',
    resetConfirm: 'Зміна набору правил очистить поточну справу. Продовжити?',
  },
} as const;
