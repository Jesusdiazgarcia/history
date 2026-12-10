import { useEffect, useState } from 'react';
import Icon from './Icon';

export default function InstallAppButton({ toast }) {
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    const handleInstallAvailable = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    window.addEventListener('beforeinstallprompt', handleInstallAvailable);
    return () => window.removeEventListener('beforeinstallprompt', handleInstallAvailable);
  }, []);

  if (!installPrompt) return null;

  const install = async () => {
    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      if (outcome === 'accepted') toast('Aplicación instalada.', 'heal');
      setInstallPrompt(null);
    } catch (error) {
      console.error('No se pudo instalar la aplicación.', error);
      toast('No se pudo iniciar la instalación desde este navegador.', 'danger');
    }
  };

  return (
    <button
      type="button"
      onClick={install}
      className="inline-flex min-h-11 w-full items-center gap-sm rounded px-sm text-left text-body-sm text-text-primary hover:bg-surface-2"
    >
      <Icon name="download_for_offline" size={18} />
      Instalar aplicación
    </button>
  );
}
