package com.desktopfriends.backend.service;

import com.desktopfriends.backend.dto.response.CompanionChangeResponse;
import com.desktopfriends.backend.dto.response.ProfileResponse;
import com.desktopfriends.backend.entity.Profile;
import com.desktopfriends.backend.event.SocialEvent;
import com.desktopfriends.backend.exception.BadRequestException;
import com.desktopfriends.backend.exception.NotFoundException;
import com.desktopfriends.backend.repository.ProfileRepository;
import com.desktopfriends.backend.util.CharacterCatalog;
import java.util.Objects;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The signed-in user's own profile, character, and what that character is doing. */
@Service
public class ProfileService {

    private final ProfileRepository profileRepository;
    private final PresenceService presenceService;
    private final ApplicationEventPublisher eventPublisher;

    public ProfileService(ProfileRepository profileRepository, PresenceService presenceService, ApplicationEventPublisher eventPublisher) {
        this.profileRepository = profileRepository;
        this.presenceService = presenceService;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    public ProfileResponse getProfile(UUID userId) {
        return toResponse(findProfile(userId));
    }

    /**
     * Sets the companion character shown as the user's avatar, and what it is doing now (posture, and whether it
     * picks that itself). The app reports both as they change; null leaves a part as it is. Friends and fellow
     * group members are told live, as they mirror the companion on their desktops while chatting.
     */
    @Transactional
    public ProfileResponse updateCompanion(UUID userId, String characterId, String posture, Boolean autoPosture) {
        if (characterId == null && posture == null && autoPosture == null) {
            throw new BadRequestException("Pick a character.");
        }
        if (characterId != null && !CharacterCatalog.isKnown(characterId)) {
            throw new BadRequestException("Unknown character. Pick one of " + String.join(", ", CharacterCatalog.CHARACTER_IDS) + ".");
        }
        if ((posture == null) != (autoPosture == null)) {
            throw new BadRequestException("Send the posture together with whether it is automatic.");
        }
        if (posture != null && !CharacterCatalog.isPosture(posture)) {
            throw new BadRequestException("Unknown posture. Use one of " + String.join(", ", CharacterCatalog.POSTURES) + ".");
        }
        Profile profile = findProfile(userId);
        String characterBefore = profile.getCharacterId();
        String postureBefore = profile.getCompanionPosture();
        boolean autoBefore = profile.isCompanionAuto();
        if (characterId != null) profile.changeCharacter(characterId);
        if (posture != null) profile.changeCompanion(posture, autoPosture);

        boolean changed = !Objects.equals(characterBefore, profile.getCharacterId())
                || !Objects.equals(postureBefore, profile.getCompanionPosture()) || autoBefore != profile.isCompanionAuto();
        if (changed) {
            eventPublisher.publishEvent(new SocialEvent(presenceService.findAudienceIds(userId), SocialEvent.COMPANION,
                    new CompanionChangeResponse(userId, profile.getCharacterId(), PresenceService.toCompanion(profile))));
        }
        return toResponse(profile);
    }

    private Profile findProfile(UUID userId) {
        return profileRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException("Your profile is missing. Log out and in again."));
    }

    private static ProfileResponse toResponse(Profile profile) {
        return new ProfileResponse(profile.getId(), profile.getUsername(), profile.getDisplayName(),
                "admin".equals(profile.getRole()) ? "admin" : "user", profile.getCharacterId(), PresenceService.toCompanion(profile));
    }
}
