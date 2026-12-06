package com.desktopfriends.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;

/**
 * Someone in an avatar show (public.avatar_show_members). joinedAt orders the line-up: the first member stands
 * on the right, each newcomer on the left. A person is in at most one show at a time.
 */
@Entity
@Table(name = "avatar_show_members")
@IdClass(AvatarShowMemberId.class)
public class AvatarShowMember {

    @Id
    @Column(name = "show_id")
    private UUID showId;

    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "conversation_id", nullable = false, updatable = false)
    private UUID conversationId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", insertable = false, updatable = false)
    private Profile profile;

    @Column(name = "joined_at", nullable = false, updatable = false)
    private Instant joinedAt;

    protected AvatarShowMember() {
    }

    public UUID getShowId() {
        return showId;
    }

    public UUID getUserId() {
        return userId;
    }

    public UUID getConversationId() {
        return conversationId;
    }

    public Profile getProfile() {
        return profile;
    }

    public Instant getJoinedAt() {
        return joinedAt;
    }
}
