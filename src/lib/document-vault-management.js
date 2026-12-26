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
