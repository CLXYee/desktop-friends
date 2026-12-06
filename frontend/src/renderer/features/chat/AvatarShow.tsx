import { useEffect, useState } from 'react';
import { postureLabel } from '../../../shared/characters';
import type { AvatarShowMember, Conversation } from '../../../shared/types';
import { useAccount } from '../auth/account';
import { characterThemeStyle } from '../pets/characterThemes';
import { CharacterAvatar } from './CharacterAvatar';
import { useChat } from './chat';

// A group chat's avatar show: a member starts it from the chat, the others see it here and can join, and
// everyone in it has the others' companions lined up next to theirs on the desktop (the first one furthest right,
// newcomers joining on the left). Each companion mirrors what its owner's companion is doing.

const errorText = (error: unknown) => (error instanceof Error && error.message ? error.message : 'Something went wrong. Please try again.');

const isIn = (conversation: Conversation, myId: string) =>
  Boolean(conversation.avatarShow?.members.some((member) => member.id === myId));

/** Starting, joining and leaving a chat's show, with its progress and the last error. */
export function useAvatarShowActions(conversationId: string) {
  const { startShow, joinShow, leaveShow } = useChat();
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [conversationId]);
  const run = (action: (id: string) => Promise<void>) => async () => {
    setIsBusy(true);
    setError(null);
    try {
      await action(conversationId);
    } catch (actionError) {
      setError(errorText(actionError));
    } finally {
      setIsBusy(false);
    }
  };
  return { isBusy, error, start: run(startShow), join: run(joinShow), leave: run(leaveShow) };
}

export type AvatarShowActions = ReturnType<typeof useAvatarShowActions>;

/** In a group chat's header: start the show, join it, or (once in) open its line-up. Each opens the pop-up. */
export function AvatarShowButton({ conversation, actions, onOpen }: {
  conversation: Conversation;
  actions: AvatarShowActions;
  onOpen: () => void;
}) {
  const { profile } = useAccount();
  const show = conversation.avatarShow;
  const joined = isIn(conversation, profile?.id ?? '');
  const label = joined ? `🎭 Avatar show · ${show?.members.length ?? 0}` : show ? '🎭 Join avatar show' : '🎭 Show avatars together';
  return (
    <button
      type="button"
      className={`social-chip${show && !joined ? ' social-chip-primary' : ''}`}
      disabled={actions.isBusy}
      title={joined
        ? 'See who is in the avatar show'
        : 'Your companions stand together on the desktop of everyone who joins'}
      onClick={() => {
        onOpen();
        if (!joined) void (show ? actions.join() : actions.start());
      }}
    >
      {label}
    </button>
  );
}

/** Above a group chat's messages while its show runs: who started it, how many are in, and Join (or Leave). */
export function AvatarShowBanner({ conversation, actions, onOpen }: {
  conversation: Conversation;
  actions: AvatarShowActions;
  onOpen: () => void;
}) {
  const { profile } = useAccount();
  const show = conversation.avatarShow;
  if (!show) return null;
  const joined = isIn(conversation, profile?.id ?? '');
  const count = show.members.length;
  const starter = show.startedBy?.id === profile?.id ? 'You' : show.startedBy?.displayName ?? 'Someone';
  return (
    <div className="avatar-show-banner" role="status">
      <span className="avatar-show-banner-faces" aria-hidden="true">
        {show.members.slice(0, 4).map((member) => (
          <CharacterAvatar key={member.id} characterId={member.characterId} name={member.displayName} size={24} />
        ))}
      </span>
      <span className="avatar-show-banner-text">
        {joined
          ? <><strong>You're in the avatar show</strong> · {count} {count === 1 ? 'companion' : 'companions'} on your desktop</>
          : <><strong>{starter} started an avatar show</strong> · {count} {count === 1 ? 'companion' : 'companions'} so far</>}
      </span>
      {joined ? (
        <>
          <button type="button" className="social-chip" onClick={onOpen}>Line-up</button>
          <button type="button" className="social-chip social-chip-danger" disabled={actions.isBusy} onClick={() => void actions.leave()}>
            Leave
          </button>
        </>
      ) : (
        <button
          type="button"
          className="social-chip social-chip-primary"
          disabled={actions.isBusy}
          onClick={() => {
            onOpen();
            void actions.join();
          }}
        >
          {actions.isBusy ? 'Joining…' : 'Join'}
        </button>
      )}
    </div>
  );
}

function LineupMember({ member, isMe, startedIt }: { member: AvatarShowMember; isMe: boolean; startedIt: boolean }) {
  const isOffline = member.presence === 'offline';
  return (
    <li className={`avatar-show-member${isMe ? ' avatar-show-member-me' : ''}`} style={characterThemeStyle(member.characterId)}>
      <CharacterAvatar characterId={member.characterId} name={member.displayName} size={56} presence={member.presence} />
      <strong>{isMe ? 'You' : member.displayName}</strong>
      <span className="avatar-show-member-posture">{isOffline ? 'Offline' : postureLabel(member.companion.posture)}</span>
      {!isOffline && (
        <span className="avatar-show-member-mode" title={member.companion.autoPosture
          ? 'Follows its owner\'s automatic posture as it changes'
          : 'Its owner pinned this posture'}
        >
          {member.companion.autoPosture ? 'Auto' : 'Pinned'}
        </span>
      )}
      {startedIt && <span className="avatar-show-member-tag">Started it</span>}
    </li>
  );
}

/**
 * The pop-up that opens when you start or join a show (or open its line-up): the companions in the order they
 * stand on the desktop, right to left, each with what its owner's companion is doing.
 */
export function AvatarShowDialog({ conversation, actions, onClose }: {
  conversation: Conversation;
  actions: AvatarShowActions;
  onClose: () => void;
}) {
  const { profile } = useAccount();
  const myId = profile?.id ?? '';
  const show = conversation.avatarShow;
  const joined = isIn(conversation, myId);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="avatar-show-backdrop" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <section
        className="avatar-show-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="avatar-show-title"
        style={characterThemeStyle(conversation.characterId ?? 'crystal')}
      >
        <header className="avatar-show-dialog-header">
          <div>
            <p className="eyebrow">AVATAR SHOW · {conversation.title.toUpperCase()}</p>
            <h2 id="avatar-show-title">
              {!show ? (actions.isBusy ? 'Starting the show…' : 'No avatar show running') : joined ? 'Companions together' : 'Join the avatar show'}
            </h2>
          </div>
          <button type="button" className="chat-action" aria-label="Close" onClick={onClose}>✕</button>
        </header>

        {actions.error && <p className="social-notice social-notice-error" role="alert">{actions.error}</p>}

        {show && (
          <>
            <p className="avatar-show-hint">
              {joined
                ? 'These companions stand next to yours on your desktop, in this order. Each one does what its owner\'s companion is doing.'
                : 'Join to bring your companion along: it lines up on the left, and everyone in the show sees it on their desktop.'}
            </p>
            {/* Right to left, like on the desktop: whoever started stands furthest right, newcomers join on the left. */}
            <ol className="avatar-show-lineup" aria-label="Line-up, from the right">
              {show.members.map((member) => (
                <LineupMember key={member.id} member={member} isMe={member.id === myId} startedIt={member.id === show.startedBy?.id} />
              ))}
            </ol>
            <p className="avatar-show-direction" aria-hidden="true">← newcomers join here · started here →</p>
          </>
        )}

        <footer className="avatar-show-dialog-actions">
          {show && joined && (
            <button type="button" className="social-chip social-chip-danger" disabled={actions.isBusy} onClick={() => void actions.leave()}>
              Leave the show
            </button>
          )}
          {show && !joined && (
            <button type="button" className="social-chip social-chip-primary" disabled={actions.isBusy} onClick={() => void actions.join()}>
              {actions.isBusy ? 'Joining…' : 'Join'}
            </button>
          )}
          {!show && !actions.isBusy && (
            <button type="button" className="social-chip social-chip-primary" onClick={() => void actions.start()}>
              Start a show
            </button>
          )}
          <button type="button" className="social-chip" onClick={onClose}>Close</button>
        </footer>
      </section>
    </div>
  );
}
