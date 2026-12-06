package com.desktopfriends.backend.mapper;

import com.desktopfriends.backend.dto.response.AvatarShowMemberResponse;
import com.desktopfriends.backend.dto.response.AvatarShowResponse;
import com.desktopfriends.backend.entity.AvatarShow;
import com.desktopfriends.backend.entity.AvatarShowMember;
import com.desktopfriends.backend.entity.Profile;
import com.desktopfriends.backend.repository.AvatarShowMemberRepository;
import com.desktopfriends.backend.repository.AvatarShowRepository;
import com.desktopfriends.backend.repository.ProfileRepository;
import com.desktopfriends.backend.service.PresenceService;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Loads the running avatar shows of chats as the app receives them: members in the order they joined, each with
 * their status and what their companion is doing. Loads every chat's show at once for the chat list.
 */
@Component
public class AvatarShowMapper {

    private final AvatarShowRepository avatarShowRepository;
    private final AvatarShowMemberRepository avatarShowMemberRepository;
    private final ProfileRepository profileRepository;
    private final PresenceService presenceService;

    public AvatarShowMapper(AvatarShowRepository avatarShowRepository, AvatarShowMemberRepository avatarShowMemberRepository,
            ProfileRepository profileRepository, PresenceService presenceService) {
        this.avatarShowRepository = avatarShowRepository;
        this.avatarShowMemberRepository = avatarShowMemberRepository;
        this.profileRepository = profileRepository;
        this.presenceService = presenceService;
    }

    /** The chat's show, or null when none is running. */
    public AvatarShowResponse findByConversationId(UUID conversationId) {
        return findByConversationIds(List.of(conversationId)).get(conversationId);
    }

    /** The running shows of these chats, by chat id (chats without one are left out). */
    public Map<UUID, AvatarShowResponse> findByConversationIds(Collection<UUID> conversationIds) {
        if (conversationIds.isEmpty()) return Map.of();
        List<AvatarShow> shows = avatarShowRepository.findAllByConversationIdIn(conversationIds);
        if (shows.isEmpty()) return Map.of();
        Map<UUID, List<AvatarShowMember>> members = avatarShowMemberRepository
                .findAllWithProfileByShowIdIn(shows.stream().map(AvatarShow::getId).toList()).stream()
                .collect(Collectors.groupingBy(AvatarShowMember::getShowId));
        Map<UUID, Profile> starters = profileRepository.findAllById(
                        shows.stream().map(AvatarShow::getStartedBy).filter(Objects::nonNull).distinct().toList())
                .stream().collect(Collectors.toMap(Profile::getId, Function.identity()));
        return shows.stream().collect(Collectors.toMap(AvatarShow::getConversationId, show -> new AvatarShowResponse(
                show.getId(), show.getConversationId(),
                MessageMapper.toChatUser(show.getStartedBy() == null ? null : starters.get(show.getStartedBy())),
                show.getStartedAt(),
                members.getOrDefault(show.getId(), List.of()).stream().map(this::toMemberResponse).toList())));
    }

    private AvatarShowMemberResponse toMemberResponse(AvatarShowMember member) {
        Profile profile = member.getProfile();
        return new AvatarShowMemberResponse(profile.getId(), profile.getUsername(), profile.getDisplayName(), profile.getCharacterId(),
                presenceService.effectivePresence(profile), PresenceService.toCompanion(profile), member.getJoinedAt());
    }
}
