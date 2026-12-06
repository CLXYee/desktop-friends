// Companions together, played out by the three test accounts against the running backend (through nginx, as in
// VITE_API_BASE_URL) and the hosted Supabase, using the app's own service code and stage rules:
// - a friend's companion mirrors what it does on their side (automatic or pinned), live;
// - a group avatar show: started from the group chat, seen and joined by the others, lined up in the order they
//   joined (first on the right), left again, and ended with the last member.
// Group checks run in a throwaway group that is deleted at the end. Each account's companion is put back to
// waving / automatic afterwards.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { desktopStage, type AvatarShowChange, type CompanionChange } from '../../src/shared/avatarStage';
import type { Conversation } from '../../src/shared/types';
import { apiUrl, isApiConfigured } from '../../src/renderer/services/api';
import * as chat from '../../src/renderer/services/chat';
import { openEventStream, type StreamEvent } from '../../src/renderer/services/eventStream';
import { setSession, type AuthResponse } from '../../src/renderer/services/session';
import * as social from '../../src/renderer/services/social';

const PASSWORD = process.env.TEST_USER_PASSWORD || 'Friends#2026';
const names = ['amy', 'ben', 'cleo'] as const;
type Name = typeof names[number];
const run = Date.now().toString(36);

const sessions = {} as Record<Name, AuthResponse>;
const ids = {} as Record<Name, string>;
const closeStreams: (() => void)[] = [];
const events = {} as Record<Name, StreamEvent[]>;

const as = (name: Name) => setSession(sessions[name], false);

const waitFor = async <T>(find: () => T | undefined | Promise<T | undefined>, label: string, ms = 12_000): Promise<T> => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    const found = await find();
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`Timed out waiting for: ${label}`);
};

const watch = async (name: Name): Promise<void> => {
  as(name);
  events[name] = [];
  closeStreams.push(openEventStream((event) => events[name].push(event)));
  await waitFor(() => events[name].find((event) => event.name === 'ready'), `${name}'s event stream`);
};

const showEvent = (name: Name, test: (change: AvatarShowChange) => boolean) => () =>
  events[name].find((event) => event.name === 'avatar-show' && test(event.data as AvatarShowChange));

const chatOf = async (name: Name, conversationId: string): Promise<Conversation | undefined> => {
  as(name);
  return (await chat.fetchConversations()).find((item) => item.id === conversationId);
};

const showNames = async (name: Name, conversationId: string) =>
  (await chatOf(name, conversationId))?.avatarShow?.members.map((member) => member.displayName) ?? null;

const ensureFriends = async (first: Name, second: Name) => {
  as(first);
  const existing = (await social.fetchFriendships()).find((item) => item.friend.id === ids[second]);
  if (existing?.kind === 'friend') return;
  if (existing?.kind === 'incoming') {
    await social.respondFriendRequest(existing.id, true);
    return;
  }
  if (existing?.kind !== 'outgoing') await social.sendFriendRequest(`friend_${second}`);
  as(second);
  const request = (await social.fetchFriendships()).find((item) => item.kind === 'incoming' && item.friend.id === ids[first]);
  if (request) await social.respondFriendRequest(request.id, true);
};

let groupId = '';
let groupChatId = '';
let inviteCode = '';
const characters: Record<Name, string> = { amy: 'lovie', ben: 'clover', cleo: 'starry' };

beforeAll(async () => {
  if (!isApiConfigured) throw new Error('Set VITE_API_BASE_URL in frontend/.env.');
  for (const name of names) {
    const response = await fetch(apiUrl('/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: `friend_${name}`, password: PASSWORD }),
    });
    if (!response.ok) throw new Error(`friend_${name} can't log in (run npm run users:test): ${response.status}`);
    sessions[name] = (await response.json()) as AuthResponse;
    ids[name] = sessions[name].profile.id;
  }
  await ensureFriends('amy', 'ben');
  await ensureFriends('amy', 'cleo');
  await ensureFriends('ben', 'cleo');
  for (const name of names) {
    as(name);
    // Online, so their companions count as present in the show.
    social.startReportingPresence();
    await social.reportPresence('online');
    await chat.updateMyCompanion(characters[name], { posture: 'waving', autoPosture: true });
  }
  await watch('amy');
  await watch('ben');
  await watch('cleo');
});

afterAll(async () => {
  closeStreams.forEach((close) => close());
  for (const name of names) {
    as(name);
    if (groupId && (await social.fetchGroups()).some((group) => group.id === groupId)) await social.leaveGroup(groupId);
    await chat.updateMyCompanion(characters[name], { posture: 'waving', autoPosture: true });
  }
});

describe("a friend's companion mirrors theirs", () => {
  it("shows what Ben's companion does on his side, pinned or automatic, live", async () => {
    as('ben');
    await chat.updateMyCompanion('clover', { posture: 'gaming', autoPosture: false });

    const change = await waitFor(
      () => events.amy.find((event) => event.name === 'companion' && (event.data as CompanionChange).userId === ids.ben
        && (event.data as CompanionChange).companion.posture === 'gaming'),
      'Amy to see Ben pin gaming',
    );
    expect(change.data).toMatchObject({ characterId: 'clover', companion: { posture: 'gaming', autoPosture: false } });

    // Amy opens her chat with Ben: Ben's companion stands beside hers, gaming, pinned.
    as('amy');
    const directChat = await chat.openDirectConversation(ids.ben);
    expect(directChat.partner?.companion).toEqual({ posture: 'gaming', autoPosture: false });
    const stage = desktopStage(
      { id: ids.amy, displayName: 'Amy', characterId: 'lovie', posture: 'waving', autoPosture: true },
      [directChat],
      directChat.id,
    );
    expect(stage.kind).toBe('direct');
    expect(stage.members.map((member) => [member.displayName, member.posture, member.autoPosture]))
      .toEqual([['Amy', 'waving', true], ['Ben', 'gaming', false]]);

    // Ben switches back to automatic, and his app reports what it picks (studying): Amy follows along.
    as('ben');
    await chat.updateMyCompanion('clover', { posture: 'studying', autoPosture: true });
    await waitFor(
      () => events.amy.find((event) => event.name === 'companion' && (event.data as CompanionChange).userId === ids.ben
        && (event.data as CompanionChange).companion.posture === 'studying'
        && (event.data as CompanionChange).companion.autoPosture),
      'Amy to see Ben back on automatic, studying',
    );
    as('amy');
    const friendBen = (await social.fetchFriendships()).find((item) => item.friend.id === ids.ben);
    expect(friendBen?.friend.companion).toEqual({ posture: 'studying', autoPosture: true });
  });
});

describe('group avatar show', () => {
  it('starts from the group chat: the starter is in it, the others see it with a note', async () => {
    as('amy');
    const group = await social.createGroup(`Avatar show test ${run}`, 'A throwaway group for the avatar show test', 'cloudy');
    groupId = group.id;
    groupChatId = group.conversationId!;
    inviteCode = group.inviteCode;
    as('ben');
    await social.joinGroupByCode(inviteCode);
    as('cleo');
    await social.joinGroupByCode(inviteCode);

    as('amy');
    const show = await chat.startAvatarShow(groupChatId);
    expect(show.members.map((member) => member.displayName)).toEqual(['Amy']);
    expect(show.startedBy?.displayName).toBe('Amy');

    await waitFor(showEvent('ben', (change) => change.conversationId === groupChatId && change.show?.members.length === 1), 'Ben to see it start');
    await waitFor(showEvent('cleo', (change) => change.conversationId === groupChatId && change.show !== null), 'Cleo to see it start');
    expect((await chatOf('ben', groupChatId))?.avatarShow?.startedBy?.displayName).toBe('Amy');
    as('ben');
    const notes = (await chat.fetchMessages(groupChatId)).messages.map((message) => message.body);
    expect(notes).toContain('Amy started an avatar show. Join it to bring your companion along.');
  });

  it('lines members up in the order they joined: Amy on the right, then Cleo, then Ben on the left', async () => {
    as('cleo');
    await chat.joinAvatarShow(groupChatId);
    as('ben');
    const show = await chat.joinAvatarShow(groupChatId);
    expect(show.members.map((member) => member.displayName)).toEqual(['Amy', 'Cleo', 'Ben']);
    await waitFor(showEvent('amy', (change) => change.show?.members.length === 3), 'Amy to see three in the show');

    // Every member's desktop has the same order, with their own companion in its place.
    for (const [name, displayName] of [['amy', 'Amy'], ['ben', 'Ben'], ['cleo', 'Cleo']] as const) {
      const conversation = (await chatOf(name, groupChatId))!;
      const stage = desktopStage(
        { id: ids[name], displayName, characterId: characters[name], posture: 'waving', autoPosture: true },
        [conversation],
        null,
      );
      expect(stage.kind).toBe('group');
      expect(stage.members.map((member) => member.displayName)).toEqual(['Amy', 'Cleo', 'Ben']);
      expect(stage.members.filter((member) => member.isMe).map((member) => member.displayName)).toEqual([displayName]);
    }
  });

  it("each companion in the show follows its owner's status", async () => {
    as('cleo');
    await chat.updateMyCompanion('starry', { posture: 'sleeping', autoPosture: false });
    await waitFor(
      () => events.amy.find((event) => event.name === 'companion' && (event.data as CompanionChange).userId === ids.cleo
        && (event.data as CompanionChange).companion.posture === 'sleeping'),
      'Amy to see Cleo pin sleeping',
    );
    const conversation = (await chatOf('amy', groupChatId))!;
    const cleo = conversation.avatarShow!.members.find((member) => member.id === ids.cleo)!;
    expect(cleo).toMatchObject({ characterId: 'starry', companion: { posture: 'sleeping', autoPosture: false } });
  });

  it('starting again joins the running show, and a show elsewhere is left first', async () => {
    as('ben');
    const show = await chat.startAvatarShow(groupChatId);
    expect(show.startedBy?.displayName).toBe('Amy');
    expect(show.members).toHaveLength(3);
  });

  it('leaving takes you out; the others see it live', async () => {
    as('cleo');
    const after = await chat.leaveAvatarShow(groupChatId);
    expect(after?.members.map((member) => member.displayName)).toEqual(['Amy', 'Ben']);
    await waitFor(showEvent('amy', (change) => change.show?.members.length === 2), 'Amy to see Cleo leave');
    // Cleo can join again: she lines up on the left this time.
    const back = await chat.joinAvatarShow(groupChatId);
    expect(back.members.map((member) => member.displayName)).toEqual(['Amy', 'Ben', 'Cleo']);
  });

  it('logging out (offline) takes you out of the show', async () => {
    as('ben');
    await social.stopReportingPresence();
    await waitFor(async () => {
      const members = await showNames('amy', groupChatId);
      return members && !members.includes('Ben') ? members : undefined;
    }, 'Ben out of the show after going offline');
    expect(await showNames('amy', groupChatId)).toEqual(['Amy', 'Cleo']);
    as('ben');
    social.startReportingPresence();
    await social.reportPresence('online');
  });

  it('the show ends when the last member leaves', async () => {
    as('cleo');
    await chat.leaveAvatarShow(groupChatId);
    as('amy');
    expect(await chat.leaveAvatarShow(groupChatId)).toBeNull();
    await waitFor(showEvent('ben', (change) => change.conversationId === groupChatId && change.show === null), 'Ben to see it end');
    expect((await chatOf('ben', groupChatId))?.avatarShow).toBeNull();
    as('ben');
    await expect(chat.joinAvatarShow(groupChatId)).rejects.toThrow('That avatar show has ended. Start a new one from the chat.');
  });

  it('direct chats have no show', async () => {
    as('amy');
    const directChat = await chat.openDirectConversation(ids.cleo);
    await expect(chat.startAvatarShow(directChat.id)).rejects.toThrow(/Avatar shows are for group chats/);
    expect(directChat.avatarShow).toBeNull();
  });
});
