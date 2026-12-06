import { useEffect, useState, type CSSProperties } from 'react';
import { stageMemberCaption } from '../../../shared/avatarStage';
import { AVATAR_DESIGN_HEIGHT } from '../../../shared/avatarSize';
import { characters, postureAsActivity, postureLabel } from '../../../shared/characters';
import type { StageMember } from '../../../shared/types';
import type { BubbleAnchor } from './bubbleAnchor';
import { characterThemeStyle } from './characterThemes';
import { CrystalAnimationPreview } from './CrystalAnimationPreview';
import { LivelyAvatar } from './lively/LivelyAvatar';

const postureIcons: Record<StageMember['posture'], string> = {
  waving: '👋',
  studying: '📚',
  sleeping: '💤',
  gaming: '🎮',
  away: '☕',
};

/**
 * Someone else's companion standing next to yours on the desktop (a friend you're chatting with, or a member of
 * your group's avatar show). It mirrors what their companion does on their side: following their automatic
 * posture as it changes, or the one they pinned. A nameplate says whose it is and what it's doing.
 */
export function DesktopGuest() {
  const [member, setMember] = useState<StageMember | null>(null);
  const [bubbleAnchor, setBubbleAnchor] = useState<BubbleAnchor | null>(null);
  const [scale, setScale] = useState(() => window.innerHeight / AVATAR_DESIGN_HEIGHT);

  useEffect(() => {
    const update = () => setScale(window.innerHeight / AVATAR_DESIGN_HEIGHT);
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    let active = true;
    void window.desktopFriends.guest.getState().then((initial) => {
      if (active && initial) setMember(initial);
    });
    const unsubscribe = window.desktopFriends.guest.onState(setMember);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  if (!member) return null;

  const character = characters.find((item) => item.id === member.characterId) ?? characters[0];
  const caption = stageMemberCaption(member, postureLabel(member.posture));
  return (
    <div
      className="desktop-avatar desktop-guest"
      style={{ ...characterThemeStyle(character.id), '--avatar-scale': scale } as CSSProperties}
      title={`${member.displayName}'s ${character.name} · double-click to open the chat`}
      onDoubleClick={() => window.desktopFriends.openMainWindow()}
      onContextMenu={(event) => event.preventDefault()}
    >
      {bubbleAnchor && (
        <div
          className="posture-countdown-anchor"
          style={{ '--anchor-x': `${bubbleAnchor.x}px`, '--anchor-y': `${bubbleAnchor.y}px` } as CSSProperties}
        >
          <div className="posture-countdown guest-nameplate" role="status" aria-label={caption}>
            <span aria-hidden="true">{member.presence === 'offline' ? '💤' : postureIcons[member.posture]}</span>
            <span>{member.displayName}</span>
            {member.presence !== 'offline' && (
              <span className="guest-nameplate-mode">{member.autoPosture ? 'Auto' : 'Pinned'}</span>
            )}
          </div>
        </div>
      )}
      {character.gestures ? (
        <LivelyAvatar
          characterId={character.id}
          displayName={`${member.displayName}'s ${character.name}`}
          posture={member.posture}
          className="desktop-avatar-canvas"
          onBubbleAnchor={setBubbleAnchor}
        />
      ) : (
        <CrystalAnimationPreview
          characterId={character.id}
          displayName={`${member.displayName}'s ${character.name}`}
          activity={postureAsActivity(member.posture)}
          className="desktop-avatar-canvas"
          onBubbleAnchor={setBubbleAnchor}
        />
      )}
    </div>
  );
}
