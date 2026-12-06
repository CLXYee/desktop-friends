package com.desktopfriends.backend.service;

import com.desktopfriends.backend.dto.response.AvatarShowChangeResponse;
import com.desktopfriends.backend.dto.response.AvatarShowResponse;
import com.desktopfriends.backend.entity.AvatarShow;
import com.desktopfriends.backend.entity.Conversation;
import com.desktopfriends.backend.entity.ConversationMember;
import com.desktopfriends.backend.event.SocialEvent;
import com.desktopfriends.backend.event.UserWentOffline;
import com.desktopfriends.backend.exception.BadRequestException;
import com.desktopfriends.backend.exception.NotFoundException;
import com.desktopfriends.backend.mapper.AvatarShowMapper;
import com.desktopfriends.backend.repository.AvatarShowMemberRepository;
import com.desktopfriends.backend.repository.AvatarShowRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Group avatar shows: a member starts one from a group chat, the others see it and can join, and everyone in it
 * gets the others' companions lined up on their desktop (the first on the right, newcomers on the left). Someone
 * is in one show at a time, so starting or joining another leaves the previous one. Leaving the group, logging
 * out or quitting takes them out; the show ends when the last one leaves. Every change is pushed to the chat's
 * members ("avatar-show").
 */
@Service
public class AvatarShowService {

    private final AvatarShowRepository avatarShowRepository;
    private final AvatarShowMemberRepository avatarShowMemberRepository;
    private final ConversationService conversationService;
    private final MessageService messageService;
    private final AvatarShowMapper avatarShowMapper;
    private final Clock clock;

    public AvatarShowService(AvatarShowRepository avatarShowRepository, AvatarShowMemberRepository avatarShowMemberRepository,
            ConversationService conversationService, MessageService messageService, AvatarShowMapper avatarShowMapper, Clock clock) {
        this.avatarShowRepository = avatarShowRepository;
        this.avatarShowMemberRepository = avatarShowMemberRepository;
        this.conversationService = conversationService;
        this.messageService = messageService;
        this.avatarShowMapper = avatarShowMapper;
        this.clock = clock;
    }

    /**
     * Starts the group chat's avatar show with the user in it, or joins the one already running (two members
     * starting at once end up in the same show). Starting one writes a note in the chat.
     */
    @Transactional
    public AvatarShowResponse startShow(UUID userId, UUID conversationId) {
        ConversationMember membership = conversationService.requireMembership(conversationId, userId);
        Conversation conversation = conversationService.findConversation(conversationId);
        if (conversation.isDirect()) {
            throw new BadRequestException("Avatar shows are for group chats. In a direct chat, your friend's avatar joins yours on its own.");
        }
        // Read before the inserts below, which clear the loaded entities.
        String name = membership.getProfile().getDisplayName();
        UUID groupId = conversation.getGroupId();
        Instant now = clock.instant();
        leaveOtherShows(userId, conversationId);
        boolean started = avatarShowRepository.insertIfAbsent(conversationId, userId, now) > 0;
        AvatarShow show = avatarShowRepository.findByConversationId(conversationId)
                .orElseThrow(() -> new IllegalStateException("The avatar show wasn't created"));
        avatarShowMemberRepository.insertIfAbsent(show.getId(), conversationId, userId, now);
        if (started) {
            messageService.postGroupNotice(groupId, userId, name + " started an avatar show. Join it to bring your companion along.");
        }
        return publish(conversationId);
    }

    /** Joins the group chat's running show: the user's companion lines up on the left of the others. */
    @Transactional
    public AvatarShowResponse joinShow(UUID userId, UUID conversationId) {
        conversationService.requireMembership(conversationId, userId);
        AvatarShow show = avatarShowRepository.findByConversationId(conversationId)
                .orElseThrow(() -> new NotFoundException("That avatar show has ended. Start a new one from the chat."));
        leaveOtherShows(userId, conversationId);
        avatarShowMemberRepository.insertIfAbsent(show.getId(), conversationId, userId, clock.instant());
        return publish(conversationId);
    }

    /** Takes the user out of the chat's show (nothing happens if they weren't in it). Returns the show, or null once it ended. */
    @Transactional
    public AvatarShowResponse leaveShow(UUID userId, UUID conversationId) {
        conversationService.requireMembership(conversationId, userId);
        if (avatarShowMemberRepository.deleteFromConversation(conversationId, userId) == 0) {
            return avatarShowMapper.findByConversationId(conversationId);
        }
        return publish(conversationId);
    }

    /** Logging out or quitting takes the user out of their show; the others' desktops drop their companion. */
    @EventListener
    public void onUserWentOffline(UserWentOffline event) {
        leaveOtherShows(event.userId(), null);
    }

    /** Takes the user out of any show except the one in keepConversationId. */
    private void leaveOtherShows(UUID userId, UUID keepConversationId) {
        for (UUID conversationId : avatarShowMemberRepository.findConversationIdsByUserId(userId)) {
            if (conversationId.equals(keepConversationId)) continue;
            avatarShowMemberRepository.deleteFromConversation(conversationId, userId);
            publish(conversationId);
        }
    }

    /** Tells the chat's members what its show looks like now; returns it (null once it ended). */
    private AvatarShowResponse publish(UUID conversationId) {
        AvatarShowResponse show = avatarShowMapper.findByConversationId(conversationId);
        conversationService.publishToMembers(conversationId, SocialEvent.AVATAR_SHOW, new AvatarShowChangeResponse(conversationId, show));
        return show;
    }
}
