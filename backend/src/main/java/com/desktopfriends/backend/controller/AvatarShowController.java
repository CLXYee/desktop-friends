package com.desktopfriends.backend.controller;

import com.desktopfriends.backend.dto.response.AvatarShowResponse;
import com.desktopfriends.backend.security.CurrentUserId;
import com.desktopfriends.backend.service.AvatarShowService;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** A group chat's avatar show: start it, join it, leave it. The chat list carries each chat's running show. */
@RestController
@RequestMapping("/api/conversations/{conversationId}/avatar-show")
public class AvatarShowController {

    private final AvatarShowService avatarShowService;

    public AvatarShowController(AvatarShowService avatarShowService) {
        this.avatarShowService = avatarShowService;
    }

    /** Starts the chat's show with you in it (or joins the one already running). */
    @PostMapping
    public AvatarShowResponse startShow(@CurrentUserId UUID userId, @PathVariable UUID conversationId) {
        return avatarShowService.startShow(userId, conversationId);
    }

    @PostMapping("/join")
    public AvatarShowResponse joinShow(@CurrentUserId UUID userId, @PathVariable UUID conversationId) {
        return avatarShowService.joinShow(userId, conversationId);
    }

    /** Leaves the show; answers 204 once it ended (you were the last one), else the show as it is now. */
    @DeleteMapping("/me")
    public ResponseEntity<AvatarShowResponse> leaveShow(@CurrentUserId UUID userId, @PathVariable UUID conversationId) {
        AvatarShowResponse show = avatarShowService.leaveShow(userId, conversationId);
        return show == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(show);
    }
}
