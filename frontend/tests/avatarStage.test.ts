import { describe, expect, it } from 'vitest';
import {
  applyCompanion,
  applyCompanionToChat,
  applyPresenceToChat,
  desktopStage,
  EMPTY_STAGE,
  isAvatarShowChange,
  isCompanionChange,
  isDesktopStage,
  layoutLineup,
  LINEUP_STEP,
  MAX_STAGE_MEMBERS,
  mirroredPosture,
  stageMemberCaption,
  type StageSelf,
} from '../src/shared/avatarStage';
import type { AvatarShowMember, Conversation, FriendProfile, PresenceStatus } from '../src/shared/types';

const me: StageSelf = { id: 'amy', displayName: 'Amy', characterId: 'lovie', posture: 'studying', autoPosture: true };

const friend = (id: string, displayName: string, overrides: Partial<FriendProfile> = {}): FriendProfile => ({
  id, username: `friend_${id}`, displayName, presence: 'online', lastSeenAt: null, characterId: 'clover',
  companion: { posture: 'gaming', autoPosture: false }, ...overrides,
});

const showMember = (id: string, displayName: string, joinedMinute: number, presence: PresenceStatus = 'online'): AvatarShowMember => ({
  id, username: `friend_${id}`, displayName, characterId: 'cloudy', presence,
  companion: { posture: 'waving', autoPosture: true }, joinedAt: `2026-10-21T10:${String(joinedMinute).padStart(2, '0')}:00Z`,
});

const direct = (partner: FriendProfile, overrides: Partial<Conversation> = {}): Conversation => ({
  id: `direct-${partner.id}`, kind: 'direct', title: partner.displayName, characterId: partner.characterId, group: null, partner,
  canSend: true, lastMessage: null, lastMessageAt: null, unreadCount: 0, muted: false, createdAt: '2026-10-21T09:00:00Z',
  avatarShow: null, ...overrides,
});

const group = (id: string, members: AvatarShowMember[] | null): Conversation => ({
  id, kind: 'group', title: 'Study Buddies', characterId: 'crystal', group: { id: `g-${id}`, description: '', memberCount: 4 },
  partner: null, canSend: true, lastMessage: null, lastMessageAt: null, unreadCount: 0, muted: false, createdAt: '2026-10-21T09:00:00Z',
  avatarShow: members && { id: `show-${id}`, conversationId: id, startedBy: null, startedAt: '2026-10-21T10:00:00Z', members },
});

describe('who stands on the desktop', () => {
  it('puts the friend of the open direct chat beside you, mirroring their companion', () => {
    const ben = friend('ben', 'Ben');
    const stage = desktopStage(me, [direct(ben)], 'direct-ben');
    expect(stage.kind).toBe('direct');
    expect(stage.members.map((member) => member.displayName)).toEqual(['Amy', 'Ben']);
    expect(stage.members[0]).toMatchObject({ isMe: true, characterId: 'lovie', posture: 'studying', autoPosture: true });
    // Ben pinned gaming on his side, so his companion games here too.
    expect(stage.members[1]).toMatchObject({ isMe: false, characterId: 'clover', posture: 'gaming', autoPosture: false });
  });

  it('shows a friend whose app stopped as asleep', () => {
    const stage = desktopStage(me, [direct(friend('ben', 'Ben', { presence: 'offline' }))], 'direct-ben');
    expect(stage.members[1]).toMatchObject({ posture: 'sleeping', presence: 'offline' });
    expect(mirroredPosture({ posture: 'gaming', autoPosture: false }, 'idle')).toBe('gaming');
    expect(mirroredPosture(null, 'online')).toBe('waving');
  });

  it('shows nobody without an open chat with a friend', () => {
    const ben = friend('ben', 'Ben');
    expect(desktopStage(me, [direct(ben)], null)).toEqual(EMPTY_STAGE);
    // No longer friends: the chat stays readable, but their companion doesn't come over.
    expect(desktopStage(me, [direct(ben, { canSend: false })], 'direct-ben')).toEqual(EMPTY_STAGE);
    // A group chat without a show you're in.
    expect(desktopStage(me, [group('g1', null)], 'g1')).toEqual(EMPTY_STAGE);
    expect(desktopStage(me, [group('g1', [showMember('ben', 'Ben', 1)])], 'g1')).toEqual(EMPTY_STAGE);
  });

  it('lines up a group show in the order people joined: the first on the right, newcomers on the left', () => {
    const show = group('g1', [showMember('ben', 'Ben', 1), showMember('amy', 'Amy', 2), showMember('cleo', 'Cleo', 3)]);
    const stage = desktopStage(me, [show], null);
    expect(stage).toMatchObject({ kind: 'group', conversationId: 'g1', title: 'Study Buddies' });
    expect(stage.members.map((member) => member.displayName)).toEqual(['Ben', 'Amy', 'Cleo']);
    // You are shown as your own app has you, not as the server last heard.
    expect(stage.members[1]).toMatchObject({ isMe: true, characterId: 'lovie', posture: 'studying' });
  });

  it('leaves out show members whose app stopped, and prefers your show over an open direct chat', () => {
    const show = group('g1', [showMember('amy', 'Amy', 1), showMember('ben', 'Ben', 2, 'offline'), showMember('cleo', 'Cleo', 3, 'idle')]);
    const stage = desktopStage(me, [direct(friend('dan', 'Dan')), show], 'direct-dan');
    expect(stage.kind).toBe('group');
    expect(stage.members.map((member) => member.displayName)).toEqual(['Amy', 'Cleo']);
  });

  it('keeps a big show to a few companions, always including you', () => {
    const others = Array.from({ length: 12 }, (_, index) => showMember(`p${index}`, `P${index}`, index + 1));
    const stage = desktopStage(me, [group('g1', [...others, showMember('amy', 'Amy', 30)])], null);
    expect(stage.members).toHaveLength(MAX_STAGE_MEMBERS);
    expect(stage.members[MAX_STAGE_MEMBERS - 1].isMe).toBe(true);
    expect(stage.members[0].displayName).toBe('P0');
    expect(isDesktopStage(stage)).toBe(true);
  });
});

describe('lining the windows up', () => {
  const workArea = { x: 0, y: 0, width: 1920, height: 1040 };
  const own = { x: 1600, y: 640, width: 300, height: 400 };
  const step = Math.round(300 * LINEUP_STEP);

  it('puts later members to the left of your friend when there is room', () => {
    const layout = layoutLineup(own, workArea, 3, 0, true);
    expect(layout.own).toEqual({ x: 1600, y: 640 });
    expect(layout.slots.map((slot) => slot.x)).toEqual([1600, 1600 - step, 1600 - 2 * step]);
    expect(layout.slots.every((slot) => slot.y === 640)).toBe(true);
  });

  it('moves your friend aside when an earlier member would stand off the screen', () => {
    // You joined second: the first member stands to your right, but you're near the right edge.
    const layout = layoutLineup(own, workArea, 3, 1, true);
    expect(layout.own.x).toBe(1920 - 300 - step);
    expect(layout.slots[0].x).toBe(1920 - 300);
    expect(layout.slots[2].x).toBe(layout.own.x - step);
  });

  it('keeps your friend where you drag it, and the others on the screen', () => {
    const layout = layoutLineup({ ...own, x: 20 }, workArea, 3, 0, false);
    expect(layout.own.x).toBe(20);
    expect(layout.slots[1].x).toBe(0);
    expect(layout.slots[2].x).toBe(0);
  });

  it('works on a second monitor', () => {
    const second = { x: 1920, y: 0, width: 1280, height: 1000 };
    const layout = layoutLineup({ x: 1920 + 1000, y: 600, width: 300, height: 400 }, second, 2, 1, true);
    expect(layout.slots[0].x).toBe(1920 + 1280 - 300);
    expect(layout.own.x).toBe(1920 + 1280 - 300 - step);
  });
});

describe('live updates', () => {
  it('applies a companion change to the friend of a direct chat and to show members', () => {
    const change = { userId: 'ben', characterId: 'starry', companion: { posture: 'sleeping' as const, autoPosture: true } };
    const chat = applyCompanionToChat(direct(friend('ben', 'Ben')), change);
    expect(chat.partner).toMatchObject({ characterId: 'starry', companion: { posture: 'sleeping', autoPosture: true } });
    expect(chat.characterId).toBe('starry');

    const show = applyCompanionToChat(group('g1', [showMember('amy', 'Amy', 1), showMember('ben', 'Ben', 2)]), change);
    expect(show.avatarShow?.members[1]).toMatchObject({ characterId: 'starry', companion: { posture: 'sleeping' } });
    expect(show.avatarShow?.members[0].characterId).toBe('cloudy');
    expect(show.characterId).toBe('crystal');
  });

  it("doesn't reveal a companion to someone who may not see it", () => {
    const hidden = friend('ben', 'Ben', { companion: null });
    expect(applyCompanion(hidden, { userId: 'ben', characterId: 'starry', companion: { posture: 'gaming', autoPosture: false } }).companion)
      .toBeNull();
  });

  it('applies status changes to the friend of a direct chat and to show members', () => {
    const change = { userId: 'ben', presence: 'offline' as const, lastSeenAt: '2026-10-21T11:00:00Z' };
    expect(applyPresenceToChat(direct(friend('ben', 'Ben')), change).partner).toMatchObject({ presence: 'offline' });
    expect(applyPresenceToChat(group('g1', [showMember('ben', 'Ben', 1)]), change).avatarShow?.members[0].presence).toBe('offline');
  });

  it('recognises the live events', () => {
    expect(isCompanionChange({ userId: 'ben', characterId: 'lovie', companion: { posture: 'away', autoPosture: true } })).toBe(true);
    expect(isCompanionChange({ userId: 'ben', characterId: 'lovie', companion: { posture: 'dancing', autoPosture: true } })).toBe(false);
    expect(isAvatarShowChange({ conversationId: 'g1', show: null })).toBe(true);
    expect(isAvatarShowChange({ conversationId: 'g1', show: group('g1', []).avatarShow })).toBe(true);
    expect(isAvatarShowChange({ show: null })).toBe(false);
  });
});

describe('checking a stage sent between windows', () => {
  const stage = desktopStage(me, [direct(friend('ben', 'Ben'))], 'direct-ben');

  it('accepts a real stage and the empty one', () => {
    expect(isDesktopStage(stage)).toBe(true);
    expect(isDesktopStage(EMPTY_STAGE)).toBe(true);
  });

  it('refuses unknown characters, postures, and stages without exactly one of you', () => {
    expect(isDesktopStage({ ...stage, members: [stage.members[0], { ...stage.members[1], characterId: 'dragon' }] })).toBe(false);
    expect(isDesktopStage({ ...stage, members: [stage.members[0], { ...stage.members[1], posture: 'dancing' }] })).toBe(false);
    expect(isDesktopStage({ ...stage, members: [stage.members[1]] })).toBe(false);
    expect(isDesktopStage({ ...stage, members: [stage.members[0], stage.members[0]] })).toBe(false);
    expect(isDesktopStage({ ...stage, kind: 'party' })).toBe(false);
    expect(isDesktopStage(null)).toBe(false);
  });
});

it('captions a mirrored companion with whose it is and whether it follows its owner', () => {
  expect(stageMemberCaption({ displayName: 'Ben', posture: 'studying', autoPosture: true, presence: 'online' }, 'Studying'))
    .toBe('Ben · Studying · Auto');
  expect(stageMemberCaption({ displayName: 'Ben', posture: 'gaming', autoPosture: false, presence: 'idle' }, 'Gaming'))
    .toBe('Ben · Gaming · Pinned');
  expect(stageMemberCaption({ displayName: 'Ben', posture: 'sleeping', autoPosture: true, presence: 'offline' }, 'Sleeping'))
    .toBe('Ben · Offline');
});
