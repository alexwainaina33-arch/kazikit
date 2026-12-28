export function summarizeVaultStorage(records, quotaBytes = null) {
  const documents = Array.isArray(records) ? records : [];
  const documentCount = documents.length;
  const usedBytes = documents.reduce((total, record) => {
    const size = Number(record?.size);
    return total + (Number.isFinite(size) && size > 0 ? size : 0);
  }, 0);
  const quota = Number.isFinite(quotaBytes) && quotaBytes > 0 ? quotaBytes : null;
  const usagePercent = quota ? Math.min(100, Math.round((usedBytes / quota) * 100)) : null;
  return Object.freeze({
    documentCount,
    usedBytes,
    quotaBytes: quota,
    availableBytes: quota ? Math.max(0, quota - usedBytes) : null,
    usagePercent,
    nearQuota: usagePercent !== null && usagePercent >= 80,
  });
}

export function isOwnedVaultRecord(record, ownerId) {
  const owner = String(ownerId || '')
  return Boolean(
    owner &&
    record && typeof record === 'object' && !Array.isArray(record) &&
    typeof record.id === 'string' && record.id.length > 0 &&
    record.ownerId === owner &&
    record.envelope && record.envelope.version === 1 &&
    record.envelope.ownerId === owner &&
    Number.isFinite(record.size) && record.size > 0 &&
    record.envelope.size === record.size &&
    typeof record.createdAt === 'string'
  )
}

export function filterOwnedVaultRecords(records, ownerId) {
  return (Array.isArray(records) ? records : []).filter(record => isOwnedVaultRecord(record, ownerId))
}
