package com.desktopfriends.backend.dto.response;

import java.util.UUID;

/**
 * The signed-in user's own profile; characterId is the companion shown as their avatar, companion what it is
 * doing as friends see it.
 */
public record ProfileResponse(UUID id, String username, String displayName, String role, String characterId,
        CompanionResponse companion) {
}
