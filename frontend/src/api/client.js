async function request(url, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = isFormData
    ? options.headers || {}
    : { 'Content-Type': 'application/json', ...(options.headers || {}) };

  const res = await fetch(url, { ...options, headers });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const message = (data && data.error) || `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data;
}

export const api = {
  getConfig: () => request('/api/config'),
  getTree: () => request('/api/tree'),
  getStarred: () => request('/api/starred'),
  getNotebooks: () => request('/api/notebooks'),
  createNotebook: (payload) =>
    request('/api/notebook', { method: 'POST', body: JSON.stringify(payload) }),
  updateNotebook: (id, payload) =>
    request(`/api/notebook/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteNotebook: (id) =>
    request(`/api/notebook/${id}`, { method: 'DELETE' }),

  getNotebook: (id) => request(`/api/notebook/${id}`),
  getSection: (id) => request(`/api/section/${id}`),
  getThread: (id) => request(`/api/thread/${id}`),

  exportSection: (id) => request(`/api/export/section/${id}`),
  exportNotebook: (id) => request(`/api/export/notebook/${id}`),

  createItem: (payload) =>
    request('/api/item', { method: 'POST', body: JSON.stringify(payload) }),
  updateItem: (type, id, payload) =>
    request(`/api/item/${type}/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteItem: (type, id) =>
    request(`/api/item/${type}/${id}`, { method: 'DELETE' }),

  createBlock: (payload) =>
    request('/api/block', { method: 'POST', body: JSON.stringify(payload) }),
  importBlocks: (threadId, blocks) =>
    request(`/api/thread/${threadId}/import`, {
      method: 'POST',
      body: JSON.stringify({ blocks }),
    }),
  updateBlock: (id, payload) =>
    request(`/api/block/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteBlock: (id) =>
    request(`/api/block/${id}`, { method: 'DELETE' }),

  uploadFile: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return request('/api/upload', { method: 'POST', body: formData });
  },

  search: (q, tag = '') => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (tag) params.set('tag', tag);
    return request(`/api/search?${params.toString()}`);
  },

  getTrash: () => request('/api/trash'),
  restoreTrash: (type, id) =>
    request('/api/trash/restore', { method: 'POST', body: JSON.stringify({ type, id }) }),
  purgeTrash: (type, id) =>
    request('/api/trash/purge', { method: 'DELETE', body: JSON.stringify({ type, id }) }),
  emptyTrash: () => request('/api/trash/empty', { method: 'DELETE' }),

  moveThread: (threadId, payload) =>
    request(`/api/thread/${threadId}/move`, { method: 'POST', body: JSON.stringify(payload) }),
  moveBlock: (blockId, payload) =>
    request(`/api/block/${blockId}/move`, { method: 'POST', body: JSON.stringify(payload) }),

  getTags: () => request('/api/tags'),
  getWikiTargets: () => request('/api/wiki-targets'),
  getBacklinks: (threadId) => request(`/api/thread/${threadId}/backlinks`),

  importBackup: (file, mode = 'merge') => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('mode', mode);
    return request('/api/backup/import', { method: 'POST', body: formData });
  },

  getTemplates: () => request('/api/templates'),
  createTemplate: (payload) =>
    request('/api/templates', { method: 'POST', body: JSON.stringify(payload) }),
  deleteTemplate: (id) =>
    request(`/api/templates/${id}`, { method: 'DELETE' }),
};
