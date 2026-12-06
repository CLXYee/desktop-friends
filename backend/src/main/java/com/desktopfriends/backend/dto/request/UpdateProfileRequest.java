package com.desktopfriends.backend.dto.request;

/**
 * The companion the user picked in the app (their avatar in chats) and what it is doing now. Fields left out
 * stay as they are; posture and autoPosture go together.
 */
public record UpdateProfileRequest(String characterId, String posture, Boolean autoPosture) {
}
