export function normalizeMonsterLibrary(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item.id === 'string' && item.id &&
    typeof item.name === 'string' && item.name.trim());
}

export function saveMonsterTemplate(library, template, limit = 100) {
  const current = normalizeMonsterLibrary(library);
  if (!template || typeof template.id !== 'string' || !template.id || !template.name?.trim()) return current;
  return [template, ...current.filter((item) => item.id !== template.id)].slice(0, limit);
}

export function removeMonsterTemplate(library, id) {
  return normalizeMonsterLibrary(library).filter((item) => item.id !== id);
}
