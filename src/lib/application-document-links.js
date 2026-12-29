export function createApplicationDocumentLink(documentRecord, application, ownerId) {
  if (!documentRecord || documentRecord.ownerId !== String(ownerId || '')) {
    throw new TypeError('This document does not belong to the signed-in account');
  }
  if (!application || application.user !== String(ownerId || '') || !String(application.id || '').trim()) {
    throw new TypeError('Choose an application owned by the signed-in account');
  }
  return {
    ...documentRecord,
    applicationId: String(application.id),
    applicationLabel: [application.role, application.company].filter(Boolean).join(' at ').slice(0, 180),
    linkedAt: new Date().toISOString(),
  };
}

export function filterApplicationDocuments(documents, applicationId = 'all') {
  if (!Array.isArray(documents)) return [];
  if (applicationId === 'all') return documents;
  if (applicationId === 'unlinked') return documents.filter(item => !item.applicationId);
  return documents.filter(item => item.applicationId === applicationId);
}

export function updateApplicationDocumentLink(documentRecord, application, ownerId) {
  if (!documentRecord || documentRecord.ownerId !== String(ownerId || '')) {
    throw new TypeError('This document does not belong to the signed-in account');
  }
  if (application === null) {
    const unlinked = { ...documentRecord };
    delete unlinked.applicationId;
    delete unlinked.applicationLabel;
    delete unlinked.linkedAt;
    return unlinked;
  }
  return createApplicationDocumentLink(documentRecord, application, ownerId);
}
