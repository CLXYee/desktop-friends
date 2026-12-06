package com.desktopfriends.backend.dto.response;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * A group chat's running avatar show. members are in the order they joined: the first (who started it) stands
 * on the right, each newcomer joins on the left.
 */
public record AvatarShowResponse(
        UUID id, UUID conversationId, ChatUserResponse startedBy, Instant startedAt, List<AvatarShowMemberResponse> members) {
}
