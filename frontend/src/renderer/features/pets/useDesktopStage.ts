import { useEffect, useMemo, useRef } from 'react';
import { desktopStage, EMPTY_STAGE } from '../../../shared/avatarStage';
import type { DesktopStage, Posture } from '../../../shared/types';
import { useAccount } from '../auth/account';
import { useChat } from '../chat/chat';

/**
 * Works out who stands next to your friend on the desktop (the friend in the open direct chat, or your group's
 * avatar show) and hands it to the desktop app, which gives each of them a window beside yours. Cleared again
 * when you log out.
 */
export function useDesktopStage(characterId: string, posture: Posture, autoPosture: boolean): DesktopStage {
  const { profile } = useAccount();
  const { conversations, activeConversationId } = useChat();
  const sent = useRef('');

  const stage = useMemo(() => (profile
    ? desktopStage({ id: profile.id, displayName: profile.displayName, characterId, posture, autoPosture }, conversations, activeConversationId)
    : EMPTY_STAGE), [profile, characterId, posture, autoPosture, conversations, activeConversationId]);

  useEffect(() => {
    const bridge: Window['desktopFriends'] | undefined = window.desktopFriends;
    const key = JSON.stringify(stage);
    if (!bridge || key === sent.current) return;
    sent.current = key;
    bridge.stage.set(stage);
  }, [stage]);

  useEffect(() => () => {
    sent.current = '';
    window.desktopFriends?.stage.set(EMPTY_STAGE);
  }, []);

  return stage;
}
