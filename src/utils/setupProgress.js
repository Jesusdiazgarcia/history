const TABLE_KEY = 'dd5e-visited-mesa-v1';
const PROGRESS_EVENT = 'dd5e-setup-progress';

export const isTableVisited = () => {
  try {
    return localStorage.getItem(TABLE_KEY) === '1';
  } catch {
    return false;
  }
};

export const markTableVisited = () => {
  try {
    localStorage.setItem(TABLE_KEY, '1');
  } catch (error) {
    console.error('No se pudo guardar la visita a la mesa.', error);
  }
  window.dispatchEvent(new Event(PROGRESS_EVENT));
};

export const subscribeSetupProgress = (callback) => {
  window.addEventListener(PROGRESS_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(PROGRESS_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
};
