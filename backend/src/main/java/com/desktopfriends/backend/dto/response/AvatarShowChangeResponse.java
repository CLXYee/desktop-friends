package com.desktopfriends.backend.dto.response;

import java.util.UUID;

/** Sent on the live event stream ("avatar-show") to a group chat's members: the show as it is now, or null once it ended. */
public record AvatarShowChangeResponse(UUID conversationId, AvatarShowResponse show) {
}
