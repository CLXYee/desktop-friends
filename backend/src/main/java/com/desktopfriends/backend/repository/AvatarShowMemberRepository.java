package com.desktopfriends.backend.repository;

import com.desktopfriends.backend.entity.AvatarShowMember;
import com.desktopfriends.backend.entity.AvatarShowMemberId;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AvatarShowMemberRepository extends JpaRepository<AvatarShowMember, AvatarShowMemberId> {

    /** Members of these shows with their profiles, in the order they joined. */
    @Query("select m from AvatarShowMember m join fetch m.profile where m.showId in :showIds order by m.joinedAt, m.userId")
    List<AvatarShowMember> findAllWithProfileByShowIdIn(@Param("showIds") Collection<UUID> showIds);

    /** The chat of the show the user is in (at most one). */
    @Query("select m.conversationId from AvatarShowMember m where m.userId = :userId")
    List<UUID> findConversationIdsByUserId(@Param("userId") UUID userId);

    /** Adds the user to the show unless they're in it already. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            insert into avatar_show_members (show_id, conversation_id, user_id, joined_at)
            values (:showId, :conversationId, :userId, :at)
            on conflict (show_id, user_id) do nothing
            """, nativeQuery = true)
    int insertIfAbsent(@Param("showId") UUID showId, @Param("conversationId") UUID conversationId,
            @Param("userId") UUID userId, @Param("at") Instant at);

    /** Takes the user out of the chat's show. The database ends the show when its last member leaves. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = "delete from avatar_show_members where conversation_id = :conversationId and user_id = :userId", nativeQuery = true)
    int deleteFromConversation(@Param("conversationId") UUID conversationId, @Param("userId") UUID userId);
}
