import { useState } from 'preact/hooks';

/**
 * Shares a text through the phone's own apps (share sheet), or copies it. ParcPilote sends
 * nothing itself: the visitor chooses who receives it and how.
 */
export function ShareButton({ label, title, text, id }: { label: string; title: string; text: () => string; id: string }) {
  const [status, setStatus] = useState('');
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const share = async () => {
    const body = text();
    if (canShare) {
      try {
        await navigator.share({ title, text: body });
        setStatus('Prêt dans l’application choisie : il ne reste qu’à l’envoyer.');
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') {
          setStatus('Partage annulé.');
          return;
        }
      }
    }
    try {
      await navigator.clipboard.writeText(body);
      setStatus('Copié : collez-le dans un message à votre groupe.');
    } catch {
      setStatus('Partage impossible sur cet appareil.');
    }
  };

  return (
    <div class="share">
      <button class="btn" type="button" aria-describedby={`${id}-status`} onClick={() => void share()}>
        {label}
      </button>
      <p class="hint" id={`${id}-status`} role="status">
        {status}
      </p>
    </div>
  );
}
