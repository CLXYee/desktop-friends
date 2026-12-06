package com.desktopfriends.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * A group chat's running avatar show (public.avatar_shows): members' companions line up on each other's
 * desktops. At most one per chat; it is deleted when it ends (the database ends it when the last member leaves).
 * Created and joined with single-statement inserts (AvatarShowRepository), so two people starting one at the
 * same moment end up in the same show.
 */
@Entity
@Table(name = "avatar_shows")
public class AvatarShow {

    @Id
    private UUID id;

    @Column(name = "conversation_id", nullable = false, updatable = false)
    private UUID conversationId;

    @Column(name = "started_by", updatable = false)
    private UUID startedBy;

    @Column(name = "started_at", nullable = false, updatable = false)
    private Instant startedAt;

    protected AvatarShow() {
    }

    public UUID getId() {
        return id;
    }

    public UUID getConversationId() {
        return conversationId;
    }

    /** Null once their account is gone. */
    public UUID getStartedBy() {
        return startedBy;
    }

    public Instant getStartedAt() {
        return startedAt;
    }
}
