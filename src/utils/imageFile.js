export const MAX_IMAGE_FILE_BYTES = 600 * 1024;

export function validateImageFile(file) {
  if (!file || typeof file.type !== 'string' || !file.type.startsWith('image/')) {
    throw new Error('El archivo debe ser una imagen.');
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new Error('La imagen está vacía o tiene un tamaño no válido.');
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    throw new Error('La imagen debe pesar 600 KB o menos.');
  }
}

export function readImageFile(file) {
  validateImageFile(file);

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('No se pudo leer la imagen.'));
        return;
      }
      resolve(reader.result);
    };
    reader.onerror = () => reject(reader.error || new Error('No se pudo leer la imagen.'));
    reader.onabort = () => reject(new Error('Se canceló la lectura de la imagen.'));
    reader.readAsDataURL(file);
  });
}
