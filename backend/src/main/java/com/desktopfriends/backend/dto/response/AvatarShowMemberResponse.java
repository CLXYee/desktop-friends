package com.desktopfriends.backend.dto.response;

import com.desktopfriends.backend.entity.PresenceStatus;
import java.time.Instant;
import java.util.UUID;

/** Someone in an avatar show: who they are, their companion and what it is doing, and when they joined. */
public record AvatarShowMemberResponse(
        UUID id, String username, String displayName, String characterId, PresenceStatus presence,
        CompanionResponse companion, Instant joinedAt) {
}
