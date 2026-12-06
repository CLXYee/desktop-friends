package com.desktopfriends.backend.controller;

import static com.desktopfriends.backend.support.EventStreamClient.named;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.desktopfriends.backend.support.EventStreamClient;
import com.desktopfriends.backend.support.EventStreamClient.StreamEvent;
import com.desktopfriends.backend.support.IntegrationTestSupport;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.web.server.LocalServerPort;

/**
 * What someone's companion is doing (posture, automatic or pinned) is reported by their app and mirrored to the
 * people allowed to see their status: friends and fellow group members, live.
 */
@DisplayName("Companion: posture and automatic/pinned reach friends and group members")
class CompanionIntegrationTest extends IntegrationTestSupport {

    @LocalServerPort
    private int port;

    private TestUser amy;
    private TestUser ben;
    private TestUser cleo;
    private TestUser dan;

    @BeforeEach
    void amyHasFriendsAndAGroup() throws Exception {
        amy = signUp("friend_amy", "Amy");
        ben = signUp("friend_ben", "Ben");
        cleo = signUp("friend_cleo", "Cleo");
        dan = signUp("stranger_dan", "Dan");
        befriend(amy, ben);
        // Cleo isn't Amy's friend but shares a group with her.
        postAs(amy, "/api/groups", Map.of("name", "Study Buddies")).andExpect(status().isCreated());
        postAs(cleo, "/api/groups/join", Map.of("code", read(getAs(amy, "/api/groups"), "$[0].inviteCode"))).andExpect(status().isOk());
    }

    private static void settle() throws InterruptedException {
        Thread.sleep(500);
    }

    @Test
    void aNewCompanionWavesAutomatically() throws Exception {
        getAs(amy, "/api/profiles/me")
                .andExpect(jsonPath("$.companion.posture").value("waving"))
                .andExpect(jsonPath("$.companion.autoPosture").value(true));
    }

    @Test
    void friendsAndGroupMembersSeeThePostureAndWhetherItIsAutomatic() throws Exception {
        putAs(amy, "/api/profiles/me", Map.of("posture", "gaming", "autoPosture", false))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companion.posture").value("gaming"))
                .andExpect(jsonPath("$.companion.autoPosture").value(false))
                // Leaving the character out keeps it.
                .andExpect(jsonPath("$.characterId").value("crystal"));

        getAs(ben, "/api/friends")
                .andExpect(jsonPath("$.friends[0].friend.companion.posture").value("gaming"))
                .andExpect(jsonPath("$.friends[0].friend.companion.autoPosture").value(false));
        getAs(cleo, "/api/groups")
                .andExpect(jsonPath("$[0].members[?(@.username == 'friend_amy')].companion.posture").value("gaming"));
        String chatId = read(postAs(ben, "/api/conversations/direct", Map.of("friendId", amy.id())), "$.id");
        getAs(ben, "/api/conversations/" + chatId)
                .andExpect(jsonPath("$.partner.companion.posture").value("gaming"))
                .andExpect(jsonPath("$.partner.companion.autoPosture").value(false));
    }

    @Test
    void aSentRequestDoesNotRevealTheCompanion() throws Exception {
        postAs(dan, "/api/friends/requests", Map.of("username", "friend_amy")).andExpect(status().isCreated());
        getAs(dan, "/api/friends").andExpect(jsonPath("$.outgoing[0].friend.companion").doesNotExist());
    }

    @Test
    void changesArriveLiveForFriendsAndGroupMembersOnly() throws Exception {
        try (EventStreamClient benStream = EventStreamClient.open(port, ben.accessToken());
                EventStreamClient cleoStream = EventStreamClient.open(port, cleo.accessToken());
                EventStreamClient danStream = EventStreamClient.open(port, dan.accessToken())) {
            putAs(amy, "/api/profiles/me", Map.of("characterId", "lovie", "posture", "studying", "autoPosture", true))
                    .andExpect(status().isOk());

            StreamEvent toBen = benStream.await(named("companion"), "Ben to see Amy's companion change");
            assertThat(toBen.data()).contains(amy.id()).contains("\"characterId\":\"lovie\"")
                    .contains("\"posture\":\"studying\"").contains("\"autoPosture\":true");
            cleoStream.await(named("companion"), "Cleo (same group) to see it too");
            settle();
            assertThat(danStream.events()).noneMatch(named("companion"));

            // Reporting the same again tells nobody.
            putAs(amy, "/api/profiles/me", Map.of("posture", "studying", "autoPosture", true)).andExpect(status().isOk());
            settle();
            assertThat(benStream.events()).filteredOn(named("companion")).hasSize(1);
        }
    }

    @Test
    void rejectsUnknownPosturesAndHalfUpdates() throws Exception {
        putAs(amy, "/api/profiles/me", Map.of("posture", "dancing", "autoPosture", true))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("Unknown posture. Use one of waving, studying, sleeping, gaming, away."));
        putAs(amy, "/api/profiles/me", Map.of("posture", "gaming"))
                .andExpect(status().isBadRequest());
        putAs(amy, "/api/profiles/me", Map.of()).andExpect(status().isBadRequest());
        getAs(amy, "/api/profiles/me").andExpect(jsonPath("$.companion.posture").value("waving"));
    }
}
