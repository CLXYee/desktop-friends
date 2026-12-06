package com.desktopfriends.backend.event;

import java.util.UUID;

/**
 * The user's app reported them offline (logging out or quitting). Handled inside the same transaction, e.g. to
 * take them out of an avatar show.
 */
public record UserWentOffline(UUID userId) {
}
