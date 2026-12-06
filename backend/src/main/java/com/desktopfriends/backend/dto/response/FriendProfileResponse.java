package com.desktopfriends.backend.dto.response;

import com.desktopfriends.backend.entity.PresenceStatus;
import java.time.Instant;
import java.util.UUID;

/**
 * Someone the user can see, with the status their friends see. companion is what their companion is doing;
 * null when the user may not see it (a request they sent, or someone who is no longer a friend).
 */
public record FriendProfileResponse(
        UUID id, String username, String displayName, PresenceStatus presence, Instant lastSeenAt, String characterId,
        CompanionResponse companion) {
}
