import { useState } from 'react';
import { useLink } from './useLink';
import { blindRoll, openMailbox, readLetter, seal } from '../utils/whispers';

// Solo esta pestaña conserva la clave privada. El canal dura lo que dura el combate.
const mailboxes = new Map();
const opened = new Map();

export default function Whispers({ hero, heroes, device }) {
  const { session, send, toast } = useLink();
  const [target, setTarget] = useState('');
  const [text, setText] = useState('');
  const [reading, setReading] = useState(null);
  const [busy, setBusy] = useState(false);
  const linked = hero ? [] : heroes.filter(h => session.claims[h.id]);
  const id = hero?.id || (linked.some(h => h.id === target) ? target : linked.length === 1 ? linked[0].id : '');
  const current = session.whispers?.[id];
  const owner = session.claims[id];
  const context = session.id + '/' + id + '/' + owner;
  const mailbox = mailboxes.get(context);
  const connected = owner && current?.owner === owner && current?.address;
  const ready = connected && mailbox && current.address.n === mailbox.address.n;
  const dmBox = mailboxes.get('dm/' + context);
  const canRead = hero ? ready : dmBox && dmBox.address.n === current?.request?.n;
  const change = patch => send(s => {
    if (!owner || s.claims[id] !== owner || s.whispers?.[id]?.address?.n !== current?.address?.n) return s;
    if (patch.answer && (s.whispers?.[id]?.request?.n !== current?.request?.n || s.whispers?.[id]?.answer)) return s;
    return { ...s, whispers: { ...s.whispers, [id]: { ...s.whispers?.[id], ...patch } } };
  });
  async function run(fn) {
    setBusy(true);
    try { await fn(); } catch { toast('No se pudo abrir el canal. Vuelve a activarlo en ambas pantallas.', 'danger'); }
    finally { setBusy(false); }
  }
  if (!crypto.subtle) return <p>Los susurros necesitan HTTPS o localhost.</p>;
  const message = hero ? current?.letter : current?.answer;
  const unread = h => {
    const box = session.whispers?.[h.id];
    const address = 'dm/' + session.id + '/' + h.id + '/' + session.claims[h.id];
    return box?.answer && box.owner === session.claims[h.id] && opened.get(address) !== box.answer;
  };
  const pending = hero && ready && current.request && !current.answer;
  const fresh = hero ? ready && message && opened.get(context) !== message : linked.some(unread);
  return <details>
    <summary className="py-sm cursor-pointer text-accent-gold">Susurros y d20 oculto{pending ? ' · Tirada pendiente' : fresh ? ' · Nuevo' : ''}</summary>
    <p className="text-label-sm text-text-secondary">Canal de partida para mesas de confianza. Al recargar, reactívalo. Solo se conserva el último envío.</p>
    {!hero && <select aria-label="Destinatario del susurro" value={id} onChange={e => { setTarget(e.target.value); setReading(null); setText(''); }}>
      {linked.length !== 1 && <option value="">Elegir ficha vinculada</option>}
      {linked.map(h => <option key={h.id} value={h.id}>{h.name}{unread(h) ? ' · Resultado nuevo' : ''}</option>)}
    </select>}
    {hero && !ready && <button disabled={busy || owner !== device} onClick={() => run(async () => {
      const box = await openMailbox();
      mailboxes.set(context, box);
      change({ owner, address: box.address, letter: null, request: null, answer: null });
    })}>Activar susurros</button>}
    {!hero && id && !connected && <p>El jugador debe activar susurros en Mesa.</p>}
    {!hero && connected && <>
      <input aria-label="Susurro" placeholder="Mensaje breve" value={text} maxLength={45} onChange={e => setText(e.target.value)} />
      <button disabled={busy || !text.trim()} onClick={() => run(async () => {
        change({ letter: await seal(current.address, text.trim(), context) });
        setText('');
      })}>Enviar susurro</button>
      <button disabled={busy} onClick={() => run(async () => {
        const box = await openMailbox();
        mailboxes.set('dm/' + context, box);
        change({ request: box.address, answer: null });
      })}>{current.request && !current.answer ? 'Repetir solicitud' : 'Solicitar d20 oculto'}</button>
    </>}
    {hero && ready && <p role="status">{current.answer ? 'Tirada enviada al DM' : 'Canal activo'}</p>}
    {pending && <button disabled={busy} onClick={() => run(async () => {
      change({ answer: await seal(current.request, 'd20 · ' + blindRoll(), context) });
      toast('Resultado enviado al DM', 'gold');
    })}>Lanzar d20 solo para el DM</button>}
    {!hero && message && connected && !canRead && <p>La clave de esta tirada está en la pestaña que la pidió. Puedes solicitar otra.</p>}
    {message && connected && canRead && <button disabled={busy} onClick={() => run(async () => {
      const key = hero ? mailbox : dmBox;
      const value = await readLetter(key.privateKey, message, context);
      opened.set(hero ? context : 'dm/' + context, message);
      setReading({ message, value });
    })}>{hero ? 'Leer susurro' : 'Ver resultado'}</button>}
    {reading && reading.message === message && <p className="break-words">{reading.value} <button onClick={() => setReading(null)}>Ocultar</button></p>}
  </details>;
}
