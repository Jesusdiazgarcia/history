import { useGame } from '../context/GameContext';

export function useLink() {
  const { campaignState, updateCampaignState, requestDiceRoll, toast } = useGame();
  const session = campaignState.combatSession;
  function send(change) {
    updateCampaignState(current => current.combatSession?.id === session.id && current.liveTable
      ? { combatSession: change(current.combatSession, current.liveTable) } : {});
  }
  return { session, send, requestDiceRoll, toast, table: campaignState.liveTable };
}
