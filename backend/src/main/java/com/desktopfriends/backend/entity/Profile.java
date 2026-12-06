package com.desktopfriends.backend.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.DynamicUpdate;

/**
 * One row per account (public.profiles). Supabase creates it when someone signs up; the backend only
 * changes the online status, the character and what that character is doing.
 */
@Entity
@Table(name = "profiles")
@DynamicUpdate
public class Profile {

    @Id
    private UUID id;

    @Column(nullable = false, updatable = false)
    private String username;

    @Column(name = "display_name", nullable = false)
    private String displayName;

    @Column(nullable = false, updatable = false)
    private String role;

    @Column(nullable = false)
    private PresenceStatus status = PresenceStatus.OFFLINE;

    @Column(name = "last_seen_at")
    private Instant lastSeenAt;

    /** The companion character the user picked in the app; their avatar. */
    @Column(name = "character_id", nullable = false)
    private String characterId = "crystal";

    /** What the companion is doing now: waving, studying, sleeping, gaming or away (see CharacterCatalog). */
    @Column(name = "companion_posture", nullable = false)
    private String companionPosture = "waving";

    /** True while the companion picks its posture itself (Automatic); false when the user pinned one. */
    @Column(name = "companion_auto", nullable = false)
    private boolean companionAuto = true;

    protected Profile() {
    }

    public UUID getId() {
        return id;
    }

    public String getUsername() {
        return username;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getRole() {
        return role;
    }

    public PresenceStatus getStatus() {
        return status;
    }

    public Instant getLastSeenAt() {
        return lastSeenAt;
    }

    public String getCharacterId() {
        return characterId;
    }

    public String getCompanionPosture() {
        return companionPosture;
    }

    public boolean isCompanionAuto() {
        return companionAuto;
    }

    public void changeCharacter(String characterId) {
        this.characterId = characterId;
    }

    public void changeCompanion(String posture, boolean auto) {
        this.companionPosture = posture;
        this.companionAuto = auto;
    }

    /** Records a status report from the app (also the heartbeat). */
    public void reportStatus(PresenceStatus status, Instant at) {
        this.status = status;
        this.lastSeenAt = at;
    }
}
