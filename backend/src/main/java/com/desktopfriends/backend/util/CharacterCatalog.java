package com.desktopfriends.backend.util;

import java.util.List;

/** The companion characters the app ships (frontend/src/shared/characters.ts); used as avatars and themes. */
public final class CharacterCatalog {

    public static final List<String> CHARACTER_IDS = List.of("crystal", "lovie", "cloudy", "starry", "clover");
    public static final String DEFAULT_CHARACTER_ID = "crystal";
    /** What a companion can be doing (frontend/src/shared/types.ts, Posture); "away" is a break out of sight. */
    public static final List<String> POSTURES = List.of("waving", "studying", "sleeping", "gaming", "away");

    private CharacterCatalog() {
    }

    public static boolean isKnown(String characterId) {
        return characterId != null && CHARACTER_IDS.contains(characterId);
    }

    public static boolean isPosture(String posture) {
        return posture != null && POSTURES.contains(posture);
    }
}
