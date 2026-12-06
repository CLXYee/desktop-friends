package com.desktopfriends.backend.entity;

import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

/** The composite key of avatar_show_members: (show_id, user_id). */
public class AvatarShowMemberId implements Serializable {

    private UUID showId;
    private UUID userId;

    protected AvatarShowMemberId() {
    }

    public AvatarShowMemberId(UUID showId, UUID userId) {
        this.showId = showId;
        this.userId = userId;
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof AvatarShowMemberId that && Objects.equals(showId, that.showId) && Objects.equals(userId, that.userId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(showId, userId);
    }
}
