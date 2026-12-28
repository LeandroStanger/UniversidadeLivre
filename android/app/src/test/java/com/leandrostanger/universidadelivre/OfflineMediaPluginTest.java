package com.leandrostanger.universidadelivre;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

import org.junit.Test;

public class OfflineMediaPluginTest {
    private static final String VIDEO_KEY = String.format("%064d", 0).replace('0', 'a');
    private static final String LEGACY_VIDEO_KEY = String.format("%064d", 0).replace('0', 'b');

    @Test
    public void detectsInterruptedYtDlpFilesForCurrentAndLegacyKeys() {
        Set<String> keys = new HashSet<>(Arrays.asList(VIDEO_KEY, LEGACY_VIDEO_KEY));

        assertTrue(OfflineMediaPlugin.isPartialOfflineVideoFilename(VIDEO_KEY + ".mp4.part", keys));
        assertTrue(OfflineMediaPlugin.isPartialOfflineVideoFilename(
            LEGACY_VIDEO_KEY + ".webm.part-Frag3",
            keys
        ));
        assertTrue(OfflineMediaPlugin.isPartialOfflineVideoFilename(VIDEO_KEY + ".m4a.ytdl", keys));
    }

    @Test
    public void doesNotTreatCompletedOrUnrelatedFilesAsPartial() {
        Set<String> keys = Collections.singleton(VIDEO_KEY);

        assertFalse(OfflineMediaPlugin.isPartialOfflineVideoFilename(VIDEO_KEY + ".mp4", keys));
        assertFalse(OfflineMediaPlugin.isPartialOfflineVideoFilename(LEGACY_VIDEO_KEY + ".mp4.part", keys));
        assertFalse(OfflineMediaPlugin.isPartialOfflineVideoFilename(VIDEO_KEY + ".pt.vtt", keys));
        assertFalse(OfflineMediaPlugin.isPartialOfflineVideoFilename(VIDEO_KEY + ".mp4.part", null));
    }

    @Test
    public void findsMatchingVideoDetailsWithEscapedBracesAndDescriptionBeforeVideoId() {
        String html = "ytInitialPlayerResponse = {\"videoDetails\":{"
            + "\"shortDescription\":\"Resumo com {chaves}, aspas \\\" e uma linha\\nseguinte\","
            + "\"title\":\"Palestra\",\"videoId\":\"rwbho0CgEAE\"}};";

        String details = OfflineMediaPlugin.findYouTubeVideoDetailsJson(html, "rwbho0CgEAE");

        assertTrue(details != null);
        assertTrue(details.contains("\"shortDescription\""));
    }

    @Test
    public void doesNotFindDetailsForAnotherVideo() {
        String html = "{\"videoDetails\":{\"videoId\":\"abcdefghijk\","
            + "\"shortDescription\":\"Descrição diferente\"}}";

        assertTrue(OfflineMediaPlugin.findYouTubeVideoDetailsJson(html, "rwbho0CgEAE") == null);
    }
}
