import { useCallback, useEffect, useMemo, useState } from 'react';
import { resolveTableSelection, tableStorageKey } from '../utils/tableSelection';

export default function useTableSelection({
  campaign, userId, characters, attendance, selectedId, updateSelection, listAssignments, subscribe,
}) {
  const id = campaign?.id;
  const member = campaign?.isRemote && campaign.role === 'member';
  const key = tableStorageKey(id, campaign?.isRemote ? userId : null);
  const [response, setResponse] = useState(null);
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => setRevision(n => n + 1), []);
  // Al volver a una campaña se comprueban otra vez las asignaciones antes de jugar.
  if (response && (!member || response.key !== key)) setResponse(null);
  const current = member && response?.key === key && response.revision === revision ? response : null;
  const status = member ? current?.status || 'loading' : 'idle';

  useEffect(() => {
    if (!member || !userId) return;
    return subscribe(id, retry) || undefined;
  }, [member, id, userId, retry, subscribe]);

  useEffect(() => {
    if (!member || !userId) return;
    let cancelled = false;
    listAssignments(id).then(result => {
      if (cancelled) return;
      setResponse({
        key, revision, status: result.ok ? 'ready' : result.unavailable ? 'unavailable' : 'error',
        assignments: result.assignments, error: result.error,
      });
    });
    return () => { cancelled = true; };
  }, [member, id, userId, key, revision, listAssignments]);

  const savedId = useMemo(() => {
    if (selectedId) return selectedId;
    try { return localStorage.getItem(key); } catch { return null; }
  }, [key, selectedId]);
  const selection = useMemo(() => resolveTableSelection({
    characters, attendance, selectedId: savedId, member, userId, status, assignments: current?.assignments,
  }), [characters, attendance, savedId, member, userId, status, current]);

  function selectCharacter(heroId) {
    if (!selection.presentCharacters.some(hero => hero.id === heroId)) return;
    updateSelection(previous => ({ ...previous, [id]: heroId }));
    try { localStorage.setItem(key, heroId); } catch { /* La elección sigue en memoria. */ }
  }

  const needsAssignment = status === 'ready' && !current.assignments.some(row => row.user_id === userId);
  return { ...selection, selectCharacter, status, needsAssignment, error: current?.error, retry };
}
