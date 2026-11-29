export const en = {
  appTitle: 'Evidence Ghost',
  langToggleLabel: 'УК',
  documentsPanel: {
    heading: 'Documents',
    dropHint: 'Drop a PDF or TXT here, or tap to choose a file',
    addButton: 'Add',
    deleteButton: 'Delete',
    typeLabel: 'Type',
    dateLabel: 'Date',
    confirmButton: 'Confirm',
    cancelButton: 'Cancel',
    subjectLabel: 'Subject',
    extractionError: 'Could not read this file. Try a different PDF or a plain text file.',
    guidanceNotice: 'This looks like general guidance, not a document from your case.',
  },
  ghostView: {
    heading: 'Claim File View',
    missingLabel: 'Missing',
    staleLabel: 'Stale',
    expiryDateLabel: 'Expires:',
  },
  readinessPanel: {
    heading: 'What would make this file ready',
    readyMessage: 'This file meets all requirements.',
  },
  rulePackSelector: {
    label: 'Rule pack',
    resetConfirm: 'Switching rule packs will clear the current claim file. Continue?',
  },
} as const;
