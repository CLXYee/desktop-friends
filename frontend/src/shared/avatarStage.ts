// Companions together on the desktop: who stands next to your friend (the friend in the open direct chat, or
// the members of the group avatar show you're in), in which order, where their windows go, and how live
// events update what they show. Shared by the app's windows and the tests.
import { isActivity, isCharacterId } from './characters';
import { isPresenceStatus } from './social';
import type {
  AvatarShow,
  CompanionState,
  Conversation,
  DesktopStage,
  FriendProfile,
  Posture,
  PresenceStatus,
  StageMember,
} from './types';

export const EMPTY_STAGE: DesktopStage = { kind: 'none', conversationId: null, title: '', members: [] };

/** Neighbours in the line-up stand this share of an avatar's width apart (the art has empty margins, so they overlap a little). */
export const LINEUP_STEP = 0.78;

export const isPosture = (value: unknown): value is Posture => value === 'away' || isActivity(value);

/** What someone's companion shows on another desktop: their posture, or asleep while they're offline. */
export const mirroredPosture = (companion: CompanionState | null, presence: PresenceStatus): Posture =>
  (presence === 'offline' ? 'sleeping' : companion?.posture ?? 'waving');

/** You, as you stand in a line-up. */
export interface StageSelf {
  id: string;
  displayName: string;
  characterId: string;
  posture: Posture;
  autoPosture: boolean;
}

const selfMember = (me: StageSelf): StageMember => ({
  userId: me.id,
  displayName: me.displayName,
  characterId: me.characterId,
  posture: me.posture,
  autoPosture: me.autoPosture,
  presence: 'online',
  isMe: true,
});

const friendMember = (profile: Pick<FriendProfile, 'id' | 'displayName' | 'characterId' | 'presence' | 'companion'>): StageMember => ({
  userId: profile.id,
  displayName: profile.displayName,
  characterId: profile.characterId,
  posture: mirroredPosture(profile.companion, profile.presence),
  autoPosture: profile.companion?.autoPosture ?? true,
  presence: profile.presence,
  isMe: false,
});

/** The chat whose avatar show you're in (at most one). */
export const myAvatarShowChat = (conversations: Conversation[], myId: string): Conversation | undefined =>
  conversations.find((conversation) => conversation.avatarShow?.members.some((member) => member.id === myId));

/**
 * Who stands on your desktop, right to left:
 * - in a group avatar show: its members in the order they joined (the first furthest right, newcomers on the
 *   left), leaving out anyone whose app stopped (offline);
 * - otherwise, while a direct chat with a friend is open: you, and your friend beside you on the left.
 */
export const desktopStage = (me: StageSelf, conversations: Conversation[], activeConversationId: string | null): DesktopStage => {
  const showChat = myAvatarShowChat(conversations, me.id);
  if (showChat?.avatarShow) {
    const present = showChat.avatarShow.members.filter((member) => member.id === me.id || member.presence !== 'offline');
    // A big show: you, and the others who joined first.
    let othersLeft = MAX_STAGE_MEMBERS - 1;
    return {
      kind: 'group',
      conversationId: showChat.id,
      title: showChat.title,
      members: present
        .filter((member) => member.id === me.id || othersLeft-- > 0)
        .map((member) => (member.id === me.id ? selfMember(me) : friendMember(member))),
    };
  }
  const active = conversations.find((conversation) => conversation.id === activeConversationId);
  if (active?.kind === 'direct' && active.canSend && active.partner) {
    return { kind: 'direct', conversationId: active.id, title: active.title, members: [selfMember(me), friendMember(active.partner)] };
  }
  return EMPTY_STAGE;
};

export const sameStage = (a: DesktopStage, b: DesktopStage): boolean => JSON.stringify(a) === JSON.stringify(b);

/** At most this many companions stand in one line-up (each is a window). */
export const MAX_STAGE_MEMBERS = 8;

const isStageMember = (value: unknown): value is StageMember => {
  const member = value as StageMember | null;
  return typeof member === 'object' && member !== null && typeof member.userId === 'string'
    && typeof member.displayName === 'string' && isCharacterId(member.characterId) && isPosture(member.posture)
    && typeof member.autoPosture === 'boolean' && isPresenceStatus(member.presence) && typeof member.isMe === 'boolean';
};

/** Checks a stage sent between windows: a known kind and well-formed members, you among them exactly once (unless empty). */
export const isDesktopStage = (value: unknown): value is DesktopStage => {
  const stage = value as DesktopStage | null;
  if (typeof stage !== 'object' || stage === null || !['none', 'direct', 'group'].includes(stage.kind)) return false;
  if (!Array.isArray(stage.members) || stage.members.length > MAX_STAGE_MEMBERS || !stage.members.every(isStageMember)) return false;
  return stage.members.length === 0 || stage.members.filter((member) => member.isMe).length === 1;
};

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LineupLayout {
  /** Where your own friend stands (moved only to make room, and only when allowed). */
  own: { x: number; y: number };
  /** Where each slot's window goes, slot 0 furthest right; includes yours at mySlot. */
  slots: { x: number; y: number }[];
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/**
 * Lines the avatar windows up on one row with yours at mySlot: earlier slots to its right, later ones to its
 * left. With moveOwn, your friend steps aside if the row would run off the screen; otherwise (while you drag it)
 * it stays put and the others are kept on the screen.
 */
export const layoutLineup = (own: Rect, workArea: Rect, slotCount: number, mySlot: number, moveOwn: boolean): LineupLayout => {
  const step = Math.round(own.width * LINEUP_STEP);
  const left = workArea.x;
  const right = workArea.x + workArea.width - own.width;
  let ownX = own.x;
  if (moveOwn) {
    const rightmost = ownX + mySlot * step;
    if (rightmost > right) ownX -= rightmost - right;
    const leftmost = ownX - (slotCount - 1 - mySlot) * step;
    if (leftmost < left) ownX += left - leftmost;
    ownX = clamp(ownX, left, right);
  }
  const slots = Array.from({ length: slotCount }, (_, slot) => (
    slot === mySlot ? { x: ownX, y: own.y } : { x: clamp(ownX + (mySlot - slot) * step, left, right), y: own.y }
  ));
  return { own: { x: ownX, y: own.y }, slots };
};

// ---------------------------------------------------------------------------------------------------------
// Live events
// ---------------------------------------------------------------------------------------------------------

/** "companion": someone changed character or posture. */
export interface CompanionChange {
  userId: string;
  characterId: string;
  companion: CompanionState;
}

/** "avatar-show": a group chat's show as it is now, or null once it ended. */
export interface AvatarShowChange {
  conversationId: string;
  show: AvatarShow | null;
}

/** "presence": someone's status changed. */
export interface PresenceChange {
  userId: string;
  presence: PresenceStatus;
  lastSeenAt: string | null;
}

export const isCompanionChange = (value: unknown): value is CompanionChange => {
  const change = value as CompanionChange | null;
  return typeof change === 'object' && change !== null && typeof change.userId === 'string'
    && typeof change.characterId === 'string' && isPosture(change.companion?.posture)
    && typeof change.companion.autoPosture === 'boolean';
};

export const isAvatarShowChange = (value: unknown): value is AvatarShowChange => {
  const change = value as AvatarShowChange | null;
  return typeof change === 'object' && change !== null && typeof change.conversationId === 'string'
    && (change.show === null || Array.isArray(change.show?.members));
};

/** Applies a companion change to someone shown with that id (people who may not see it stay as they are). */
export const applyCompanion = <T extends FriendProfile>(profile: T, change: CompanionChange): T =>
  (profile.id === change.userId
    ? { ...profile, characterId: change.characterId, companion: profile.companion && change.companion }
    : profile);

const patchShow = (show: AvatarShow | null, userId: string, patch: (member: AvatarShow['members'][number]) => AvatarShow['members'][number]) =>
  (show && show.members.some((member) => member.id === userId)
    ? { ...show, members: show.members.map((member) => (member.id === userId ? patch(member) : member)) }
    : show);

/** A companion change, wherever the person shows up in a chat: as the friend of a direct chat or in a show. */
export const applyCompanionToChat = (conversation: Conversation, change: CompanionChange): Conversation => {
  const partner = conversation.partner && applyCompanion(conversation.partner, change);
  const isPartner = conversation.kind === 'direct' && conversation.partner?.id === change.userId;
  return {
    ...conversation,
    partner,
    characterId: isPartner ? change.characterId : conversation.characterId,
    avatarShow: patchShow(conversation.avatarShow, change.userId,
      (member) => ({ ...member, characterId: change.characterId, companion: change.companion })),
  };
};

/** A status change, wherever the person shows up in a chat. */
export const applyPresenceToChat = (conversation: Conversation, change: PresenceChange): Conversation => ({
  ...conversation,
  partner: conversation.partner?.id === change.userId && conversation.canSend
    ? { ...conversation.partner, presence: change.presence, lastSeenAt: change.lastSeenAt }
    : conversation.partner,
  avatarShow: patchShow(conversation.avatarShow, change.userId, (member) => ({ ...member, presence: change.presence })),
});

/** Nameplate text over a mirrored companion, e.g. "Ben · Studying · Auto". */
export const stageMemberCaption = (member: Pick<StageMember, 'displayName' | 'posture' | 'autoPosture' | 'presence'>, postureName: string): string =>
  member.presence === 'offline'
    ? `${member.displayName} · Offline`
    : `${member.displayName} · ${postureName} · ${member.autoPosture ? 'Auto' : 'Pinned'}`;
