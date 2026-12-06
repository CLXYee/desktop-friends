package com.desktopfriends.backend.dto.response;

import java.util.UUID;

/** Sent on the live event stream ("companion") when someone the user can see changes character or posture. */
public record CompanionChangeResponse(UUID userId, String characterId, CompanionResponse companion) {
}
