package com.desktopfriends.backend.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.desktopfriends.backend.support.EventStreamClient;
import com.desktopfriends.backend.support.EventStreamClient.StreamEvent;
import com.desktopfriends.backend.support.IntegrationTestSupport;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.web.server.LocalServerPort;

/**
 * Group avatar shows: started from a group chat, seen and joined by the other members, lined up in the order
 * people joined, one show per person, and ended when the last one leaves (also by leaving the group or going
 * offline).
 */
@DisplayName("Avatar shows: start, join in order, leave, and end with the last member")
class AvatarShowIntegrationTest extends IntegrationTestSupport {

    @LocalServerPort
    private int port;

    private TestUser amy;
    private TestUser ben;
    private TestUser cleo;
    private TestUser dan;
    private String groupId;
    private String chatId;

    @BeforeEach
    void amyBenAndCleoShareAGroup() throws Exception {
        amy = signUp("friend_amy", "Amy");
        ben = signUp("friend_ben", "Ben");
        cleo = signUp("friend_cleo", "Cleo");
        dan = signUp("stranger_dan", "Dan");
        groupId = read(postAs(amy, "/api/groups", Map.of("name", "Study Buddies")), "$.id");
        chatId = read(getAs(amy, "/api/groups"), "$[0].conversationId");
        String code = read(getAs(amy, "/api/groups"), "$[0].inviteCode");
        postAs(ben, "/api/groups/join", Map.of("code", code)).andExpect(status().isOk());
        postAs(cleo, "/api/groups/join", Map.of("code", code)).andExpect(status().isOk());
    }

    private String showUrl() {
        return "/api/conversations/" + chatId + "/avatar-show";
    }

    private List<String> memberNames(TestUser viewer) throws Exception {
        return readList(getAs(viewer, "/api/conversations/" + chatId), "$.avatarShow.members[*].displayName");
    }

    @Test
    void startingAShowPutsYouInItAndTellsTheGroup() throws Exception {
        try (EventStreamClient benStream = EventStreamClient.open(port, ben.accessToken());
                EventStreamClient danStream = EventStreamClient.open(port, dan.accessToken())) {
            postAs(amy, showUrl())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.conversationId").value(chatId))
                    .andExpect(jsonPath("$.startedBy.displayName").value("Amy"))
                    .andExpect(jsonPath("$.members[*].displayName", contains("Amy")))
                    .andExpect(jsonPath("$.members[0].companion.posture").value("waving"))
                    .andExpect(jsonPath("$.members[0].presence").exists());

            StreamEvent started = benStream.await(event -> event.name().equals("avatar-show"), "Ben to see the show start");
            assertThat(started.data()).contains(chatId).contains("\"displayName\":\"Amy\"");
            benStream.await(event -> event.name().equals("message") && event.data().contains("Amy started an avatar show."),
                    "the note in the chat");
            Thread.sleep(300);
            assertThat(danStream.events()).noneMatch(event -> event.name().equals("avatar-show"));
        }
        // Everyone in the group sees it on the chat (joined or not).
        getAs(cleo, "/api/conversations").andExpect(jsonPath("$[0].avatarShow.members", hasSize(1)));
    }

    @Test
    void membersLineUpInTheOrderTheyJoined() throws Exception {
        postAs(amy, showUrl()).andExpect(status().isOk());
        clock.advance(Duration.ofSeconds(5));
        postAs(cleo, showUrl() + "/join").andExpect(status().isOk());
        clock.advance(Duration.ofSeconds(5));
        postAs(ben, showUrl() + "/join")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.members[*].displayName", contains("Amy", "Cleo", "Ben")));

        // Joining twice changes nothing; neither does "starting" a show that is already running.
        postAs(cleo, showUrl() + "/join").andExpect(jsonPath("$.members[*].displayName", contains("Amy", "Cleo", "Ben")));
        postAs(ben, showUrl()).andExpect(jsonPath("$.startedBy.displayName").value("Amy"));
        List<String> notes = readList(getAs(amy, "/api/conversations/" + chatId + "/messages"), "$.messages[?(@.kind == 'system')].body");
        assertThat(notes).filteredOn(note -> note.contains("avatar show")).hasSize(1);
    }

    @Test
    void theShowMirrorsEachMembersCompanion() throws Exception {
        putAs(ben, "/api/profiles/me", Map.of("characterId", "clover", "posture", "gaming", "autoPosture", false));
        postAs(amy, showUrl());
        postAs(ben, showUrl() + "/join")
                .andExpect(jsonPath("$.members[1].characterId").value("clover"))
                .andExpect(jsonPath("$.members[1].companion.posture").value("gaming"))
                .andExpect(jsonPath("$.members[1].companion.autoPosture").value(false));
    }

    @Test
    void leavingTakesYouOutAndTheLastOneOutEndsIt() throws Exception {
        postAs(amy, showUrl());
        postAs(ben, showUrl() + "/join");
        try (EventStreamClient cleoStream = EventStreamClient.open(port, cleo.accessToken())) {
            deleteAs(amy, showUrl() + "/me")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.members[*].displayName", contains("Ben")));
            // Amy still started it; she's just no longer among its members.
            cleoStream.await(event -> event.name().equals("avatar-show")
                    && event.data().substring(event.data().indexOf("\"members\"")).equals(
                            event.data().substring(event.data().indexOf("\"members\"")).replace("\"displayName\":\"Amy\"", "")),
                    "Cleo to see Amy leave");

            deleteAs(ben, showUrl() + "/me").andExpect(status().isNoContent());
            cleoStream.await(event -> event.name().equals("avatar-show") && event.data().contains("\"show\":null"), "Cleo to see it end");
        }
        getAs(cleo, "/api/conversations/" + chatId).andExpect(jsonPath("$.avatarShow").doesNotExist());
        postAs(cleo, showUrl() + "/join").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error").value("That avatar show has ended. Start a new one from the chat."));
        // Leaving a show you're not in is harmless.
        deleteAs(cleo, showUrl() + "/me").andExpect(status().isNoContent());
    }

    @Test
    void youAreInOneShowAtATime() throws Exception {
        String otherGroupChat = read(postAs(ben, "/api/groups", Map.of("name", "Gamers")), "$.conversationId");
        postAs(amy, showUrl());
        postAs(ben, showUrl() + "/join");

        postAs(ben, "/api/conversations/" + otherGroupChat + "/avatar-show")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.members[*].displayName", contains("Ben")));
        assertThat(memberNames(amy)).containsExactly("Amy");
    }

    @Test
    void leavingTheGroupOrGoingOfflineTakesYouOut() throws Exception {
        postAs(amy, showUrl());
        postAs(ben, showUrl() + "/join");
        postAs(cleo, showUrl() + "/join");

        postAs(ben, "/api/groups/" + groupId + "/leave").andExpect(status().isNoContent());
        assertThat(memberNames(amy)).containsExactly("Amy", "Cleo");

        putAs(cleo, "/api/presence", Map.of("status", "online")).andExpect(status().isNoContent());
        putAs(cleo, "/api/presence", Map.of("status", "offline")).andExpect(status().isNoContent());
        assertThat(memberNames(amy)).containsExactly("Amy");

        // The last member leaving the group ends the show with it.
        postAs(cleo, "/api/groups/" + groupId + "/leave");
        postAs(amy, "/api/groups/" + groupId + "/leave").andExpect(status().isNoContent());
        DATABASE.execute("do $$ begin if exists (select 1 from avatar_shows) or exists (select 1 from avatar_show_members) "
                + "then raise exception 'show left behind'; end if; end $$");
    }

    @Test
    void onlyMembersOfAGroupChatCanUseItsShow() throws Exception {
        postAs(dan, showUrl()).andExpect(status().isNotFound());
        postAs(amy, showUrl());
        postAs(dan, showUrl() + "/join").andExpect(status().isNotFound());
        getAs(dan, "/api/conversations/" + chatId).andExpect(status().isNotFound());

        befriend(amy, dan);
        String directChat = read(postAs(amy, "/api/conversations/direct", Map.of("friendId", dan.id())), "$.id");
        postAs(amy, "/api/conversations/" + directChat + "/avatar-show").andExpect(status().isBadRequest());
        getAs(amy, "/api/conversations/" + directChat).andExpect(jsonPath("$.avatarShow").doesNotExist());
    }
}
