import type { AvatarSize } from './avatarSize';

export type Activity = 'waving' | 'studying' | 'sleeping' | 'gaming';

/** What the friend is doing right now: an animation, or out of sight on a break (characters with the "leave" gesture). */
export type Posture = Activity | 'away';

export type Gesture = 'leave' | 'starJump';

/** The status a friend shows: reported by their app, or offline once it stops reporting. */
export type PresenceStatus = 'online' | 'idle' | 'offline';

/**
 * What someone's companion is doing: its posture, and whether it picks that itself (Automatic) or its owner
 * pinned it. Mirrored on the desktops of people chatting with them.
 */
export interface CompanionState {
  posture: Posture;
  autoPosture: boolean;
}

/** Someone you can see: yourself, a friend, someone with a pending request, or a fellow group member. */
export interface FriendProfile {
  id: string;
  username: string;
  displayName: string;
  presence: PresenceStatus;
  lastSeenAt: string | null;
  /** The companion character they picked; shown as their avatar. */
  characterId: string;
  /** What that companion is doing; null when you may not see it (a request you sent, an ex-friend). */
  companion: CompanionState | null;
}

/** A friendship from the signed-in user's side: an accepted friend or a request either way. */
export interface Friendship {
  id: string;
  kind: 'friend' | 'incoming' | 'outgoing';
  friend: FriendProfile;
  createdAt: string;
}

export interface GroupMember extends FriendProfile {
  role: 'owner' | 'member';
  joinedAt: string;
}

export interface FriendGroup {
  id: string;
  name: string;
  description: string;
  /** The companion character the group uses as its avatar and colour theme. */
  characterId: string;
  inviteCode: string;
  createdAt: string;
  /** The group's chat. */
  conversationId: string | null;
  /** Owner first, then by when they joined. */
  members: GroupMember[];
  /** People already invited and not yet answered (their ids). */
  invitedIds: string[];
}

/** An invitation to a group, sent to the signed-in user. */
export interface GroupInvitation {
  id: string;
  groupId: string;
  groupName: string;
  inviter: { displayName: string; username: string } | null;
  createdAt: string;
}

/** Someone in a chat: their name and the character shown as their avatar. */
export interface ChatUser {
  id: string;
  username: string;
  displayName: string;
  characterId: string;
}

/** A chat message. kind "system" is a note from the app ("Ben joined the group."). */
export interface ChatMessage {
  id: number;
  conversationId: string;
  /** Null once their account is gone. */
  sender: ChatUser | null;
  /** Empty when deleted. */
  body: string;
  kind: 'text' | 'system';
  replyTo: { id: number; senderName: string; body: string; deleted: boolean } | null;
  createdAt: string;
  editedAt: string | null;
  deleted: boolean;
  /** One entry per emoji, in picker order. */
  reactions: { emoji: string; userIds: string[] }[];
}

/** Someone in a group's avatar show. */
export interface AvatarShowMember {
  id: string;
  username: string;
  displayName: string;
  characterId: string;
  presence: PresenceStatus;
  companion: CompanionState;
  joinedAt: string;
}

/**
 * A group chat's running avatar show: its members' companions line up on each other's desktops. members are in
 * the order they joined: the first (who started it) stands on the right, each newcomer on the left.
 */
export interface AvatarShow {
  id: string;
  conversationId: string;
  startedBy: ChatUser | null;
  startedAt: string;
  members: AvatarShowMember[];
}

/** A chat in the user's list: a group's chat or a direct chat with a friend. */
export interface Conversation {
  id: string;
  kind: 'group' | 'direct';
  /** The group's name, or the friend's. */
  title: string;
  characterId: string | null;
  group: { id: string; description: string; memberCount: number } | null;
  partner: FriendProfile | null;
  /** False in a direct chat with someone who is no longer a friend. */
  canSend: boolean;
  lastMessage: ChatMessage | null;
  lastMessageAt: string | null;
  unreadCount: number;
  muted: boolean;
  createdAt: string;
  /** The group chat's running avatar show (null when none, and always in direct chats). */
  avatarShow: AvatarShow | null;
}

/** Up to 50 messages, oldest first; nextCursor fetches the page before them. */
export interface MessagePage {
  messages: ChatMessage[];
  hasMore: boolean;
  nextCursor: number | null;
}

export interface CompanionSettings {
  characterId: string;
  activity: Posture;
  /** When on, the friend picks its own posture: waving, then studying, or sleeping late at night. */
  autoPosture: boolean;
  /** Seconds without interaction before the friend settles down. */
  idleSeconds: number;
  bedtime: string;
  wakeTime: string;
  /** Seconds of one focus session before a character with the "leave" gesture takes a break. */
  studySeconds: number;
  /** How long that break lasts, in seconds. */
  breakSeconds: number;
  /** Show a countdown of the current phase above the friend. */
  showTimer: boolean;
  avatarVisible: boolean;
  /** How big the friend is, relative to the screen it stands on. */
  avatarSize: AvatarSize;
  alwaysOnTop: boolean;
  hideInFullscreen: boolean;
  avatarPosition: { x: number; y: number } | null;
  hasSeenTrayHint: boolean;
}

export type CompanionSettingsUpdate = Partial<Pick<
  CompanionSettings,
  | 'characterId' | 'autoPosture' | 'idleSeconds' | 'bedtime' | 'wakeTime' | 'studySeconds' | 'breakSeconds'
  | 'showTimer' | 'avatarVisible' | 'avatarSize' | 'alwaysOnTop' | 'hideInFullscreen'
>> & { activity?: Activity };

/** The automatic posture and when it is due to change (null when the posture is pinned). */
export interface PostureTimer {
  posture: Posture;
  endsAt: number | null;
}

/** A companion standing on the desktop next to yours: yours, a friend you're chatting with, or a show member. */
export interface StageMember {
  userId: string;
  displayName: string;
  characterId: string;
  /** What it shows: its owner's posture as they see it (sleeping while they're offline). */
  posture: Posture;
  autoPosture: boolean;
  presence: PresenceStatus;
  isMe: boolean;
}

/**
 * Who stands on your desktop. 'direct': the friend in the open direct chat, beside you. 'group': the avatar show
 * you're in. members run from right to left: members[0] stands furthest right.
 */
export interface DesktopStage {
  kind: 'none' | 'direct' | 'group';
  conversationId: string | null;
  title: string;
  members: StageMember[];
}
