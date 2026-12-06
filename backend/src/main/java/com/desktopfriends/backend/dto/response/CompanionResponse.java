package com.desktopfriends.backend.dto.response;

/**
 * What someone's companion is doing: its posture, and whether it picks that itself (autoPosture, the app's
 * Automatic) or the owner pinned it. Mirrored on the desktops of people chatting with them.
 */
public record CompanionResponse(String posture, boolean autoPosture) {
}
