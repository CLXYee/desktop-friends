package com.desktopfriends.backend.repository;

import com.desktopfriends.backend.entity.AvatarShow;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AvatarShowRepository extends JpaRepository<AvatarShow, UUID> {

    Optional<AvatarShow> findByConversationId(UUID conversationId);

    List<AvatarShow> findAllByConversationIdIn(Collection<UUID> conversationIds);

    /** Starts the chat's show unless one is running. Returns 1 if this call started it. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            insert into avatar_shows (conversation_id, started_by, started_at)
            values (:conversationId, :startedBy, :at)
            on conflict (conversation_id) do nothing
            """, nativeQuery = true)
    int insertIfAbsent(@Param("conversationId") UUID conversationId, @Param("startedBy") UUID startedBy, @Param("at") Instant at);
}
