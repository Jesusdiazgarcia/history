export function saveLocalJson(key, value, label, notify) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    const advice = error?.name === 'QuotaExceededError'
      ? 'Libera espacio en el navegador y vuelve a intentarlo.'
      : 'Revisa los permisos de almacenamiento del navegador.';
    notify?.(`No se pudo guardar ${label} en este dispositivo. ${advice}`, 'danger');
    return false;
  }
}
