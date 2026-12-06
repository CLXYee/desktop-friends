import { useEffect, useRef, useState } from 'react';
import { avatarSizes, type AvatarSize } from '../shared/avatarSize';
import { activities, characters, hasGesture, postureAsActivity, postureLabel } from '../shared/characters';
import { defaultCompanionSettings } from '../shared/companionSettings';
import type { Activity, CompanionSettings, CompanionSettingsUpdate } from '../shared/types';
import type { BubbleAnchor } from './features/pets/bubbleAnchor';
import { CrystalAnimationPreview } from './features/pets/CrystalAnimationPreview';
import { useAccount } from './features/auth/account';
import { characterThemeStyle } from './features/pets/characterThemes';
import { LivelyAvatar, type LivelyAvatarHandle } from './features/pets/lively/LivelyAvatar';
import { PostureCountdown, usePostureTimer } from './features/pets/PostureCountdown';
import { PostureSettings } from './features/pets/PostureSettings';
import { CharacterAvatar } from './features/chat/CharacterAvatar';
import { useChat } from './features/chat/chat';
import { ChatsPage } from './features/chat/ChatsPage';
import { updateMyCompanion } from './services/chat';
import { useDesktopStage } from './features/pets/useDesktopStage';
import { totalUnread } from '../shared/chat';
import { AddFriend } from './features/social/AddFriend';
import { FriendPresence } from './features/social/FriendPresence';
import { useSocial } from './features/social/social';

const AUTOMATIC = 'automatic';

type View = { page: 'friends' } | { page: 'chats'; conversationId: string | null };

// The character picked here is also your avatar in chats, and what it does is mirrored on the desktops of
// friends chatting with you; changes are sent to the server after a moment.
const COMPANION_SYNC_DELAY_MS = 600;

export function App() {
  const [settings, setSettings] = useState<CompanionSettings>(defaultCompanionSettings);
  const { characterId, activity, avatarVisible } = settings;
  const character = characters.find((item) => item.id === characterId) ?? characters[0];
  const activityLabel = postureLabel(activity).toLowerCase();
  const livelyRef = useRef<LivelyAvatarHandle>(null);
  const [bubbleAnchor, setBubbleAnchor] = useState<BubbleAnchor | null>(null);
  const { profile, signOut } = useAccount();
  const { incoming, invitations, myPresence } = useSocial();
  const { conversations } = useChat();
  const [view, setView] = useState<View>({ page: 'friends' });
  const openChat = (conversationId: string | null) => setView({ page: 'chats', conversationId });
  const activeChatId = view.page === 'chats' ? view.conversationId : null;
  const chatBadge = totalUnread(conversations) + invitations.length;
  const activeChat = conversations.find((item) => item.id === activeChatId);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const postureTimer = usePostureTimer();
  const companion: Window['desktopFriends'] | undefined = window.desktopFriends;

  // The pickers drive the friend on the desktop; tray menu and automatic posture changes flow back here.
  useEffect(() => {
    if (!companion) return;
    let active = true;
    const apply = (next: CompanionSettings) => {
      if (active) setSettings(next);
    };
    void companion.getSettings().then(apply);
    const unsubscribe = companion.onSettingsChanged(apply);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [companion]);

  // Your companion is your avatar: keep the server's copy in step with the one on this computer, including what
  // it is doing and whether that is automatic, so friends' desktops can mirror it.
  const { autoPosture } = settings;
  useEffect(() => {
    if (!profile?.id || !companion) return;
    const timer = setTimeout(
      () => void updateMyCompanion(characterId, { posture: activity, autoPosture }).catch(() => undefined),
      COMPANION_SYNC_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [characterId, activity, autoPosture, profile?.id, companion]);

  // Friends you're chatting with (or your group's avatar show) stand next to your friend on the desktop.
  useDesktopStage(characterId, activity, autoPosture);

  const updateCompanion = (patch: CompanionSettingsUpdate) => {
    setSettings((current) => ({ ...current, ...patch }));
    companion?.updateSettings(patch);
  };

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand-mark" aria-hidden="true">df</div>
        <div className="sidebar-label">YOUR SPACE</div>
        <button
          className={`nav-item${view.page === 'friends' ? ' nav-item-active' : ''}`}
          type="button"
          aria-current={view.page === 'friends' ? 'page' : undefined}
          onClick={() => setView({ page: 'friends' })}
        >
          <span className="nav-indicator" />Friends
          {incoming.length > 0 && <span className="nav-badge" aria-label={`${incoming.length} friend requests`}>{incoming.length}</span>}
        </button>
        <button
          className={`nav-item${view.page === 'chats' ? ' nav-item-active' : ''}`}
          type="button"
          aria-current={view.page === 'chats' ? 'page' : undefined}
          onClick={() => setView({ page: 'chats', conversationId: activeChatId })}
        >
          <span className="nav-glyph">◇</span>Chats
          {chatBadge > 0 && (
            <span className="nav-badge" aria-label={`${chatBadge} unread messages and invitations`}>{chatBadge > 99 ? '99+' : chatBadge}</span>
          )}
        </button>
        <div className="sidebar-bottom" title="What your friends see">
          <span className={`connection-dot connection-dot-${myPresence}`} />
          <span>{myPresence === 'idle' ? 'Idle' : 'Online'} · Desktop app</span>
        </div>
      </aside>

      <section className="content">
        <header className="topbar">
          <div className="breadcrumb">
            YOUR SPACE <span>/</span> {view.page === 'friends' ? 'FRIENDS' : 'CHATS'}
            {activeChat && <><span>/</span> {activeChat.title.toUpperCase()}</>}
          </div>
          <div className="profile-chip">
            <CharacterAvatar characterId={characterId} name={profile?.displayName ?? '?'} size={30} />
            <span className="profile-name">
              <strong>{profile?.displayName}</strong>
              <small>@{profile?.username}{profile?.role === 'admin' && <span className="profile-role">Admin</span>}</small>
            </span>
            <button
              className="logout-button"
              type="button"
              disabled={isSigningOut}
              onClick={() => {
                setIsSigningOut(true);
                void signOut();
              }}
            >
              {isSigningOut ? 'Logging out…' : 'Log out'}
            </button>
          </div>
        </header>

        <div className={`page-content${view.page === 'chats' ? ' page-content-chat' : ''}`}>
          {view.page === 'chats' ? <ChatsPage conversationId={view.conversationId} onOpen={openChat} /> : (
            <>
              <div className="page-heading">
                <div>
                  <p className="eyebrow">WELCOME BACK, {profile?.displayName.toUpperCase()}</p>
                  <h1>Friends</h1>
                </div>
                <AddFriend />
              </div>

              <FriendPresence onOpenChat={openChat} />

              <section className="empty-state friend-stage" style={characterThemeStyle(character.id)}>
                <div className="preview-column">
                  <div className="preview-heading">
                    <p className="eyebrow">{character.name.toUpperCase()} / ANIMATION PREVIEW</p>
                    <span className="preview-live"><i />LIVE</span>
                  </div>
                  <div
                    className={`avatar-preview-stage${character.gestures ? ' avatar-preview-stage-lively' : ''}`}
                    // Touching a lively friend in the preview counts like touching it on the desktop.
                    onPointerDown={character.gestures ? () => companion?.avatar.interact() : undefined}
                    onClick={character.gestures ? () => livelyRef.current?.jump() : undefined}
                  >
                    {settings.showTimer && settings.autoPosture && (
                      <PostureCountdown
                        timer={postureTimer}
                        canTakeBreaks={hasGesture(character.id, 'leave')}
                        anchor={bubbleAnchor}
                      />
                    )}
                    <span className="preview-sun" aria-hidden="true" />
                    <span className="preview-ground" aria-hidden="true" />
                    {character.gestures ? (
                      <LivelyAvatar
                        ref={livelyRef}
                        characterId={character.id}
                        displayName={character.name}
                        posture={activity}
                        onBubbleAnchor={setBubbleAnchor}
                      />
                    ) : (
                      <CrystalAnimationPreview
                        characterId={character.id}
                        displayName={character.name}
                        activity={postureAsActivity(activity)}
                        onBubbleAnchor={setBubbleAnchor}
                      />
                    )}
                  </div>
                  <h2>{character.name}</h2>
                  <p className="empty-copy">
                    {settings.autoPosture
                      ? `${character.name} is ${activityLabel} right now. Posture changes automatically.`
                      : `Previewing ${activityLabel}.`}
                  </p>
                  <div className="preview-controls">
                    <label className="activity-picker">
                      <span>Character</span>
                      <select value={characterId} onChange={(event) => updateCompanion({ characterId: event.target.value })}>
                        {characters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                      </select>
                    </label>
                    <label className="activity-picker">
                      <span>Animation</span>
                      <select
                        value={settings.autoPosture ? AUTOMATIC : activity}
                        onChange={(event) => updateCompanion(
                          event.target.value === AUTOMATIC
                            ? { autoPosture: true }
                            : { autoPosture: false, activity: event.target.value as Activity },
                        )}
                      >
                        <option value={AUTOMATIC}>Automatic</option>
                        {activities.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                      </select>
                    </label>
                    {companion && (
                      <label className="activity-picker">
                        <span>Size</span>
                        <select
                          value={settings.avatarSize}
                          onChange={(event) => updateCompanion({ avatarSize: event.target.value as AvatarSize })}
                        >
                          {avatarSizes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                        </select>
                      </label>
                    )}
                    {companion && (
                      <label className="activity-picker">
                        <input
                          type="checkbox"
                          checked={avatarVisible}
                          onChange={(event) => updateCompanion({ avatarVisible: event.target.checked })}
                        />
                        <span>Show on desktop</span>
                      </label>
                    )}
                  </div>
                </div>

                {companion && (
                  <PostureSettings
                    characterName={character.name}
                    canTakeBreaks={hasGesture(character.id, 'leave')}
                    settings={settings}
                    onChange={updateCompanion}
                  />
                )}
              </section>
            </>
          )}

          {view.page !== 'chats' && (
            <footer className="workspace-footer">
              <span>DESKTOP FRIENDS <span className="footer-divider">·</span> DEVELOPMENT BUILD</span>
              <span>{window.desktopFriends?.platform ?? navigator.platform} <span className="footer-divider">·</span> v{window.desktopFriends?.appVersion ?? '0.1.0'}</span>
            </footer>
          )}
        </div>
      </section>
    </main>
  );
}