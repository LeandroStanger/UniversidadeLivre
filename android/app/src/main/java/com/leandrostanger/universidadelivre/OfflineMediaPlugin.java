package com.leandrostanger.universidadelivre;

import android.Manifest;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.database.Cursor;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.Log;
import android.webkit.MimeTypeMap;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@CapacitorPlugin(
    name = "OfflineMedia",
    permissions = {
        @Permission(alias = "storage", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE })
    }
)
public class OfflineMediaPlugin extends Plugin {
    private static final String TAG = "OfflineMediaPlugin";
    private static final String OFFLINE_MEDIA_INDEX = "offline-media-index";
    private static final String OFFLINE_MEDIA_INDEX_KEY = "entries";
    private static final String OFFLINE_PLAYER_CACHE = "offline-player";
    private static final List<String> MEDIA_EXTENSIONS = Arrays.asList(".mp4", ".webm");
    private static final int MAX_DOWNLOADABLE_VIDEOS = 1500;
    private static final int MAX_CONCURRENT_VIDEO_DOWNLOADS = 3;
    private static final int MAX_DOWNLOAD_ATTEMPTS = 3;
    private static final int MAX_YOUTUBE_PAGE_CHARS = 12 * 1024 * 1024;
    private static final long SUBTITLE_RATE_LIMIT_COOLDOWN_MILLIS = 15 * 60 * 1000L;
    private final ExecutorService storageExecutor = Executors.newSingleThreadExecutor();
    private final ExecutorService stageDownloadExecutor = Executors.newSingleThreadExecutor();
    private final ExecutorService videoDownloadExecutor =
        Executors.newFixedThreadPool(MAX_CONCURRENT_VIDEO_DOWNLOADS);
    private final ExecutorService metadataExecutor = Executors.newFixedThreadPool(2);
    private final ScheduledExecutorService downloadMonitor = Executors.newSingleThreadScheduledExecutor();

    @PluginMethod
    public void downloadFile(PluginCall call) {
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P
            && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "storagePermissionCallback");
            return;
        }
        enqueuePublicDownload(call);
    }

    @PermissionCallback
    private void storagePermissionCallback(PluginCall call) {
        if (getPermissionState("storage") != PermissionState.GRANTED) {
            call.reject("É necessária permissão de armazenamento para salvar o arquivo.");
            return;
        }
        enqueuePublicDownload(call);
    }

    private void enqueuePublicDownload(PluginCall call) {
        String url = call.getString("url");
        String filename = sanitizeFilename(call.getString("filename", "download"));
        String directory = sanitizeRelativeDirectory(call.getString("directory", "Biblioteca/Livros"));
        String downloadId = call.getString("downloadId", UUID.randomUUID().toString());
        if (!isHttpsUrl(url)) {
            call.reject("O endereço do arquivo precisa usar HTTPS.");
            return;
        }

        try {
            DownloadManager manager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
            if (manager == null) throw new IllegalStateException("O gerenciador de downloads do Android não está disponível.");

            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
            request.setTitle(filename);
            request.setDescription("Universidade Livre");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
            request.setAllowedOverMetered(true);
            request.setAllowedOverRoaming(false);
            request.setDestinationInExternalPublicDir(
                Environment.DIRECTORY_DOCUMENTS,
                "Universidade Livre/" + directory + "/" + filename
            );
            String mimeType = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extensionOf(filename));
            if (!TextUtils.isEmpty(mimeType)) request.setMimeType(mimeType);

            long platformDownloadId = manager.enqueue(request);
            call.setKeepAlive(true);
            monitorPublicDownload(manager, platformDownloadId, downloadId, filename, call);
            notifyFileProgress(downloadId, "starting", 0, filename, 0, -1);
        } catch (Exception error) {
            Log.e(TAG, "Não foi possível iniciar o download do arquivo.", error);
            call.setKeepAlive(false);
            call.reject(error.getMessage() == null ? "Não foi possível iniciar o download." : error.getMessage(), error);
        }
    }

    private void monitorPublicDownload(
        DownloadManager manager,
        long platformDownloadId,
        String downloadId,
        String filename,
        PluginCall call
    ) {
        AtomicBoolean finished = new AtomicBoolean(false);
        ScheduledFuture<?>[] scheduled = new ScheduledFuture<?>[1];
        scheduled[0] = downloadMonitor.scheduleWithFixedDelay(() -> {
            if (finished.get()) return;
            try (Cursor cursor = manager.query(new DownloadManager.Query().setFilterById(platformDownloadId))) {
                if (cursor == null || !cursor.moveToFirst()) {
                    finishDownload(call, finished, scheduled[0], downloadId, filename,
                        platformDownloadId,
                        new IllegalStateException("O Android não encontrou o download iniciado."));
                    return;
                }

                int status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                long downloadedBytes = cursor.getLong(cursor.getColumnIndexOrThrow(
                    DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR
                ));
                long totalBytes = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                int percent = totalBytes > 0
                    ? (int) Math.min(100, downloadedBytes * 100 / totalBytes)
                    : -1;

                if (status == DownloadManager.STATUS_SUCCESSFUL) {
                    notifyFileProgress(downloadId, "complete", 100, filename, downloadedBytes, totalBytes);
                    finishDownload(call, finished, scheduled[0], downloadId, filename, platformDownloadId, null);
                } else if (status == DownloadManager.STATUS_FAILED) {
                    int reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                    notifyFileProgress(downloadId, "failed", percent, filename, downloadedBytes, totalBytes);
                    finishDownload(call, finished, scheduled[0], downloadId, filename,
                        platformDownloadId,
                        new IllegalStateException("O Android falhou ao baixar o arquivo (código " + reason + ")."));
                } else {
                    notifyFileProgress(downloadId, "downloading", percent, filename, downloadedBytes, totalBytes);
                }
            } catch (Exception error) {
                finishDownload(call, finished, scheduled[0], downloadId, filename, platformDownloadId, error);
            }
        }, 100, 500, TimeUnit.MILLISECONDS);
    }

    private void finishDownload(
        PluginCall call,
        AtomicBoolean finished,
        ScheduledFuture<?> scheduled,
        String downloadId,
        String filename,
        long platformDownloadId,
        Exception error
    ) {
        if (!finished.compareAndSet(false, true)) return;
        if (scheduled != null) scheduled.cancel(false);
        call.setKeepAlive(false);
        if (error == null) {
            call.resolve(new JSObject()
                .put("downloadId", downloadId)
                .put("platformDownloadId", platformDownloadId)
                .put("filename", filename));
        } else {
            Log.e(TAG, "O download público do Android não foi concluído.", error);
            call.reject(readableError(error), error);
        }
    }

    @PluginMethod
    public void installApk(PluginCall call) {
        Long platformDownloadId = call.getLong("platformDownloadId");
        if (platformDownloadId == null || platformDownloadId <= 0) {
            call.reject("O identificador do APK baixado é inválido.");
            return;
        }

        try {
            getDownloadedApkUri(platformDownloadId);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !getContext().getPackageManager().canRequestPackageInstalls()) {
                Intent settingsIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())
                );
                startActivityForResult(call, settingsIntent, "onInstallPermissionResult");
                return;
            }

            openApkInstaller(call, platformDownloadId);
        } catch (Exception error) {
            rejectApkInstallation(call, error);
        }
    }

    @ActivityCallback
    private void onInstallPermissionResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            && !getContext().getPackageManager().canRequestPackageInstalls()) {
            call.resolve(new JSObject().put("status", "permission-required"));
            return;
        }

        Long platformDownloadId = call.getLong("platformDownloadId");
        if (platformDownloadId == null || platformDownloadId <= 0) {
            call.reject("O identificador do APK baixado é inválido.");
            return;
        }

        try {
            openApkInstaller(call, platformDownloadId);
        } catch (Exception error) {
            rejectApkInstallation(call, error);
        }
    }

    private Uri getDownloadedApkUri(long platformDownloadId) {
        DownloadManager manager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
        if (manager == null) {
            throw new IllegalStateException("O gerenciador de downloads do Android não está disponível.");
        }
        try (Cursor cursor = manager.query(
            new DownloadManager.Query().setFilterById(platformDownloadId)
        )) {
            if (cursor == null || !cursor.moveToFirst()
                || cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))
                    != DownloadManager.STATUS_SUCCESSFUL) {
                throw new IllegalStateException("O APK ainda não foi baixado com sucesso.");
            }
            String title = cursor.getString(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TITLE));
            if (title == null || !title.toLowerCase(Locale.ROOT).endsWith(".apk")) {
                throw new IllegalStateException("O arquivo baixado não é um APK.");
            }
        }

        Uri apkUri = manager.getUriForDownloadedFile(platformDownloadId);
        if (apkUri == null) {
            throw new IllegalStateException("O Android não disponibilizou o APK para instalação.");
        }
        return apkUri;
    }

    private void openApkInstaller(PluginCall call, long platformDownloadId) {
        Uri apkUri = getDownloadedApkUri(platformDownloadId);
        Intent installIntent = new Intent(Intent.ACTION_INSTALL_PACKAGE);
        installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
        installIntent.setClipData(ClipData.newRawUri("APK", apkUri));
        installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try {
            getActivity().startActivity(installIntent);
        } catch (ActivityNotFoundException noPackageInstaller) {
            Intent fallbackIntent = new Intent(Intent.ACTION_VIEW);
            fallbackIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            fallbackIntent.setClipData(ClipData.newRawUri("APK", apkUri));
            fallbackIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(fallbackIntent);
        }
        call.resolve(new JSObject().put("status", "installer-opened"));
    }

    private void rejectApkInstallation(PluginCall call, Exception error) {
        Log.e(TAG, "Não foi possível abrir o instalador de APK do Android.", error);
        call.reject(
            error.getMessage() == null
                ? "Não foi possível abrir o instalador de APK do Android."
                : error.getMessage(),
            error
        );
    }

    private void notifyFileProgress(
        String downloadId,
        String status,
        int percent,
        String filename,
        long downloadedBytes,
        long totalBytes
    ) {
        JSObject progress = new JSObject();
        progress.put("downloadId", downloadId);
        progress.put("status", status);
        progress.put("currentTitle", filename);
        progress.put("videoPercent", percent < 0 ? JSONObject.NULL : percent);
        progress.put("downloadedBytes", downloadedBytes);
        progress.put("totalBytes", totalBytes < 0 ? JSONObject.NULL : totalBytes);
        notifyListeners("downloadProgress", progress);
    }

    @PluginMethod
    public void downloadStage(PluginCall call) {
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P
            && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "stageStoragePermissionCallback");
            return;
        }

        JSArray videos = call.getArray("videos");
        if (videos == null || videos.length() == 0 || videos.length() > MAX_DOWNLOADABLE_VIDEOS) {
            call.reject("A lista de videoaulas para download é inválida.");
            return;
        }

        List<String> urls = new ArrayList<>(videos.length());
        List<JSONObject> stageVideos = new ArrayList<>(videos.length());
        for (int index = 0; index < videos.length(); index++) {
            try {
                JSONObject video = videos.getJSONObject(index);
                String url = video.optString("url", "");
                if (!isHttpsUrl(url)) {
                    call.reject("A videoaula " + (index + 1) + " não possui um endereço HTTPS válido.");
                    return;
                }
                urls.add(url);
                stageVideos.add(video);
            } catch (JSONException error) {
                call.reject("Os dados da videoaula " + (index + 1) + " são inválidos.", error);
                return;
            }
        }

        String downloadId = call.getString("downloadId", UUID.randomUUID().toString());
        call.setKeepAlive(true);
        stageDownloadExecutor.execute(() -> {
            long stageStartedAt = System.currentTimeMillis();
            AtomicInteger completedCount = new AtomicInteger();
            AtomicInteger failedCount = new AtomicInteger();
            ConcurrentLinkedQueue<JSObject> failures = new ConcurrentLinkedQueue<>();
            ConcurrentHashMap<Integer, Integer> videoProgress = new ConcurrentHashMap<>();
            YtdlnisHeadlessEngine engine = null;
            try {
                notifyProgress(downloadId, "starting", 0, 0, 0, videos.length(),
                    "", -1, stageStartedAt, stageStartedAt, 0);
                engine = new YtdlnisHeadlessEngine(getContext());
                engine.initialize();
                final YtdlnisHeadlessEngine activeEngine = engine;

                String language = call.getString("language", "pt");
                List<Future<?>> downloads = new ArrayList<>(videos.length());
                for (int index = 0; index < videos.length(); index++) {
                    final int videoIndex = index;
                    downloads.add(videoDownloadExecutor.submit(() -> downloadStageVideo(
                        activeEngine,
                        stageVideos.get(videoIndex),
                        urls.get(videoIndex),
                        videoIndex,
                        videos.length(),
                        language,
                        downloadId,
                        stageStartedAt,
                        completedCount,
                        failedCount,
                        videoProgress,
                        failures
                    )));
                }
                for (Future<?> download : downloads) {
                    download.get();
                }

                JSArray failedVideos = new JSArray();
                for (JSObject failure : failures) {
                    failedVideos.put(failure);
                }
                int completed = completedCount.get();
                int failed = failedCount.get();
                notifyProgress(downloadId, "complete", videos.length(),
                    completed, failed, videos.length(), "", 100,
                    stageStartedAt, stageStartedAt, 100);
                JSObject result = new JSObject();
                result.put("downloaded", completed);
                result.put("failed", failedVideos);
                call.resolve(result);
            } catch (InterruptedException error) {
                Thread.currentThread().interrupt();
                if (engine != null) engine.cancel();
                Log.e(TAG, "O download da etapa foi interrompido.", error);
                call.reject("O download da etapa foi interrompido.", error);
            } catch (Exception error) {
                Log.e(TAG, "O runtime headless do YTDLnis não pôde concluir a etapa.", error);
                notifyProgress(downloadId, "error", completedCount.get() + failedCount.get(),
                    completedCount.get(), failedCount.get(), videos.length(), "", -1,
                    stageStartedAt, stageStartedAt);
                call.reject(readableError(error), error);
            } finally {
                call.setKeepAlive(false);
            }
        });
    }

    private void downloadStageVideo(
        YtdlnisHeadlessEngine engine,
        JSONObject video,
        String url,
        int videoIndex,
        int totalCount,
        String language,
        String downloadId,
        long stageStartedAt,
        AtomicInteger completedCount,
        AtomicInteger failedCount,
        ConcurrentHashMap<Integer, Integer> videoProgress,
        ConcurrentLinkedQueue<JSObject> failures
    ) {
        int currentIndex = videoIndex + 1;
        String title = video.optString("title", url);
        long videoStartedAt = System.currentTimeMillis();
        int completedBeforeVideo = completedCount.get();
        int failedBeforeVideo = failedCount.get();
        File directory = null;
        boolean downloadedFileReady = false;

        try {
            String relativeDirectory = getStorageRelativeDirectory(video.optJSONObject("location"), language);
            directory = getOfflineDirectory(relativeDirectory);
            videoProgress.put(videoIndex, 0);
            notifyProgress(downloadId, "downloading", currentIndex,
                completedBeforeVideo, failedBeforeVideo, totalCount, title, 0,
                videoStartedAt, stageStartedAt,
                getOverallProgress(videoProgress, totalCount));

            String outputTemplate = new File(directory, getVideoKey(url) + ".%(ext)s").getAbsolutePath();
            int attempt = 0;
            while (attempt < MAX_DOWNLOAD_ATTEMPTS) {
                attempt++;
                try {
                    File existingFile = findOrMigrateOfflineVideo(directory, relativeDirectory, url);
                    downloadedFileReady = existingFile != null;
                    if (existingFile == null) {
                        engine.download(getCanonicalYouTubeUrl(url), outputTemplate, percent -> notifyProgress(
                            downloadId, "downloading", currentIndex,
                            completedCount.get(), failedCount.get(), totalCount, title, percent,
                            videoStartedAt, stageStartedAt,
                            updateVideoProgress(videoProgress, videoIndex, percent, totalCount)
                        ));
                        existingFile = findOfflineVideo(directory, url);
                        if (existingFile == null) {
                            throw new IOException("O YTDLnis terminou sem criar um vídeo reproduzível.");
                        }
                        downloadedFileReady = true;
                    }

                    videoProgress.put(videoIndex, 100);
                    notifyProgress(downloadId, "saving", currentIndex,
                        completedCount.get(), failedCount.get(), totalCount, title, 100,
                        videoStartedAt, stageStartedAt,
                        getOverallProgress(videoProgress, totalCount));
                    ensurePublicOfflineVideo(existingFile, relativeDirectory, url, percent -> notifyProgress(
                        downloadId, "saving", currentIndex,
                        completedCount.get(), failedCount.get(), totalCount, title, percent,
                        videoStartedAt, stageStartedAt,
                        updateVideoProgress(videoProgress, videoIndex, percent, totalCount)
                    ));
                    rememberOfflineMedia(video, relativeDirectory, existingFile.getName());
                    downloadOfflineSubtitleIfAvailable(
                        engine,
                        url,
                        language,
                        directory,
                        relativeDirectory
                    );

                    int completed = completedCount.incrementAndGet();
                    notifyProgress(downloadId, "video-complete", currentIndex,
                        completed, failedCount.get(), totalCount, title, 100,
                        videoStartedAt, stageStartedAt,
                        getOverallProgress(videoProgress, totalCount));
                    return;
                } catch (InterruptedException error) {
                    Thread.currentThread().interrupt();
                    recordVideoFailure(downloadId, url, title, videoIndex, totalCount,
                        videoStartedAt, stageStartedAt, completedCount, failedCount, videoProgress, failures, error);
                    return;
                } catch (Exception error) {
                    if (attempt >= MAX_DOWNLOAD_ATTEMPTS) throw error;
                    long delayMillis = getRetryDelayMillis(attempt);
                    videoProgress.put(videoIndex, 0);
                    Log.w(TAG, "Falha ao baixar/salvar a videoaula. Nova tentativa " + attempt
                        + " em " + delayMillis + " ms.", error);
                    notifyRetryingProgress(downloadId, currentIndex,
                        completedCount.get(), failedCount.get(), totalCount, title,
                        videoStartedAt, stageStartedAt,
                        updateVideoProgress(videoProgress, videoIndex, 0, totalCount),
                        attempt,
                        getRetryReason(error));
                    Thread.sleep(delayMillis);
                }
            }
        } catch (Exception error) {
            recordVideoFailure(downloadId, url, title, videoIndex, totalCount,
                videoStartedAt, stageStartedAt, completedCount, failedCount, videoProgress, failures, error);
        }
    }

    private void downloadOfflineSubtitleIfAvailable(
        YtdlnisHeadlessEngine engine,
        String url,
        String language,
        File directory,
        String relativeDirectory
    ) throws InterruptedException {
        String videoId = getYouTubeVideoId(url);
        if (videoId == null || !Arrays.asList("pt", "en", "es").contains(language)) return;

        String key = getVideoKey(url);
        File caption = new File(directory, key + "." + language + ".vtt");
        if (caption.isFile() && caption.length() > 0) {
            try {
                ensurePublicOfflineSubtitle(caption, relativeDirectory);
            } catch (Exception error) {
                Log.w(TAG, "Não foi possível publicar a legenda offline na pasta Documentos.", error);
            }
            return;
        }

        File retryAfterFile = new File(directory, key + "." + language + ".captions.retry");
        if (retryAfterFile.isFile()) {
            try (FileInputStream input = new FileInputStream(retryAfterFile)) {
                byte[] bytes = new byte[(int) Math.min(retryAfterFile.length(), 32)];
                int count = input.read(bytes);
                long retryAfter = Long.parseLong(new String(bytes, 0, Math.max(count, 0), java.nio.charset.StandardCharsets.UTF_8).trim());
                if (retryAfter > System.currentTimeMillis()) return;
            } catch (Exception error) {
                Log.w(TAG, "Não foi possível ler o prazo de nova tentativa da legenda.", error);
            }
        }

        String outputPrefix = key + ".captions-" + UUID.randomUUID();
        File outputPath = new File(directory, outputPrefix + ".%(ext)s");
        try {
            engine.downloadSubtitle(
                getCanonicalYouTubeUrl(url),
                outputPath.getAbsolutePath(),
                language
            );
            File[] captions = directory.listFiles(file ->
                file.getName().startsWith(outputPrefix + "." + language)
                    && file.getName().toLowerCase(Locale.ROOT).endsWith(".vtt")
            );
            if (captions == null || captions.length == 0) return;
            Arrays.sort(captions, (first, second) -> Integer.compare(first.getName().length(), second.getName().length()));
            if (caption.exists() && !caption.delete()) {
                throw new IOException("Não foi possível substituir a legenda offline.");
            }
            if (!captions[0].renameTo(caption)) {
                throw new IOException("Não foi possível salvar a legenda offline.");
            }
            ensurePublicOfflineSubtitle(caption, relativeDirectory);
            if (retryAfterFile.exists() && !retryAfterFile.delete()) {
                Log.w(TAG, "Não foi possível limpar o prazo de nova tentativa da legenda.");
            }
        } catch (InterruptedException error) {
            throw error;
        } catch (Exception error) {
            if (error.getMessage() != null && error.getMessage().matches("(?s).*\\b429\\b.*|.*too many requests.*")) {
                try (FileOutputStream output = new FileOutputStream(retryAfterFile)) {
                    String retryAfter = String.valueOf(System.currentTimeMillis() + SUBTITLE_RATE_LIMIT_COOLDOWN_MILLIS);
                    output.write(retryAfter.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                } catch (IOException statusError) {
                    Log.e(TAG, "Não foi possível salvar o prazo de nova tentativa da legenda.", statusError);
                }
            }
            Log.w(TAG, "Não foi possível baixar a legenda; o vídeo continua disponível offline.", error);
        } finally {
            File[] temporaryFiles = directory.listFiles(file -> file.getName().startsWith(outputPrefix + "."));
            if (temporaryFiles != null) {
                for (File temporaryFile : temporaryFiles) {
                    if (temporaryFile.exists() && !temporaryFile.delete()) {
                        Log.w(TAG, "Não foi possível remover um arquivo temporário de legenda.");
                    }
                }
            }
        }
    }

    private void recordVideoFailure(
        String downloadId,
        String url,
        String title,
        int videoIndex,
        int totalCount,
        long videoStartedAt,
        long stageStartedAt,
        AtomicInteger completedCount,
        AtomicInteger failedCount,
        ConcurrentHashMap<Integer, Integer> videoProgress,
        ConcurrentLinkedQueue<JSObject> failures,
        Exception error
    ) {
        int failed = failedCount.incrementAndGet();
        videoProgress.put(videoIndex, 100);
        JSObject failure = new JSObject();
        failure.put("url", url);
        failure.put("title", title);
        failure.put("error", readableError(error));
        failures.add(failure);
        Log.e(TAG, "O YTDLnis headless não conseguiu baixar uma videoaula.", error);
        notifyProgress(downloadId, "video-failed", videoIndex + 1,
            completedCount.get(), failed, totalCount, title, -1,
            videoStartedAt, stageStartedAt,
            getOverallProgress(videoProgress, totalCount));
    }

    private int updateVideoProgress(
        ConcurrentHashMap<Integer, Integer> videoProgress,
        int videoIndex,
        int percent,
        int totalCount
    ) {
        videoProgress.put(videoIndex, percent);
        return getOverallProgress(videoProgress, totalCount);
    }

    private int getOverallProgress(
        ConcurrentHashMap<Integer, Integer> videoProgress,
        int totalCount
    ) {
        int totalPercent = 0;
        for (int percent : videoProgress.values()) {
            totalPercent += percent;
        }
        return totalPercent / totalCount;
    }

    private long getRetryDelayMillis(int attempt) {
        int exponent = Math.min(attempt - 1, 5);
        long backoff = Math.min(60_000L, 2_000L * (1L << exponent));
        return backoff + ThreadLocalRandom.current().nextLong(1_000L);
    }

    private void notifyRetryingProgress(
        String downloadId,
        int currentIndex,
        int completedCount,
        int failedCount,
        int totalCount,
        String title,
        long videoStartedAt,
        long stageStartedAt,
        int overallPercent,
        int attempt,
        String retryReason
    ) {
        JSObject progress = createProgress(downloadId, "retrying", currentIndex,
            completedCount, failedCount, totalCount, title, -1,
            videoStartedAt, stageStartedAt, overallPercent);
        progress.put("attempt", attempt);
        progress.put("retryReason", retryReason);
        notifyListeners("downloadProgress", progress);
    }

    private String getRetryReason(Exception error) {
        String reason = readableError(error)
            .replaceAll("https?://\\S+", "[URL]")
            .replaceAll("[\\r\\n\\t]+", " ")
            .trim();
        return reason.length() > 180 ? reason.substring(reason.length() - 180) : reason;
    }

    @PermissionCallback
    private void stageStoragePermissionCallback(PluginCall call) {
        if (getPermissionState("storage") != PermissionState.GRANTED) {
            call.reject("É necessária permissão de armazenamento para salvar as videoaulas.");
            return;
        }
        downloadStage(call);
    }

    @PluginMethod
    public void getStageDownloadStatus(PluginCall call) {
        JSArray videos = call.getArray("videos");
        if (videos == null) {
            call.reject("A lista de videoaulas é inválida.");
            return;
        }

        call.setKeepAlive(true);
        storageExecutor.execute(() -> {
            try {
                JSArray downloadedIndexes = new JSArray();
                JSArray partialIndexes = new JSArray();
                String language = call.getString("language", "pt");
                List<String> relativeDirectories = new ArrayList<>(videos.length());
                List<String> distinctDirectories = new ArrayList<>();
                Set<String> seenDirectories = new HashSet<>();
                for (int index = 0; index < videos.length(); index++) {
                    JSONObject video = videos.getJSONObject(index);
                    String relativeDirectory = getStorageRelativeDirectory(video.optJSONObject("location"), language);
                    relativeDirectories.add(relativeDirectory);
                    if (seenDirectories.add(relativeDirectory)) distinctDirectories.add(relativeDirectory);
                }

                Map<String, Set<String>> publicFiles = getPublicOfflineVideoNames(distinctDirectories);
                File offlineRoot = getLegacyOfflineDirectory();
                for (int index = 0; index < videos.length(); index++) {
                    JSONObject video = videos.getJSONObject(index);
                    String url = video.optString("url", "");
                    if (!isSupportedMediaUrl(url)) continue;

                    String relativeDirectory = relativeDirectories.get(index);
                    File directory = new File(offlineRoot, relativeDirectory);
                    File file = findOfflineVideo(directory, url);
                    if (file == null) file = findOfflineVideoWithKey(directory, hash(url));
                    if (file == null) file = findOfflineVideoWithKey(offlineRoot, hash(url));
                    Set<String> publicFilenames = publicFiles.get(relativeDirectory);
                    String publicFilename = findPublicOfflineVideoFilename(publicFilenames, url);
                    if (file != null || publicFilename != null) {
                        downloadedIndexes.put(index);
                        rememberOfflineMedia(
                            video,
                            relativeDirectory,
                            file != null ? file.getName() : publicFilename
                        );
                    } else if (hasPartialOfflineVideo(directory, url)
                        || hasPartialOfflineVideo(offlineRoot, url)) {
                        partialIndexes.put(index);
                    }
                }
                call.setKeepAlive(false);
                call.resolve(new JSObject()
                    .put("downloadedIndexes", downloadedIndexes)
                    .put("partialIndexes", partialIndexes));
            } catch (Exception error) {
                Log.e(TAG, "Não foi possível verificar os downloads offline.", error);
                call.setKeepAlive(false);
                call.reject(readableError(error), error);
            }
        });
    }

    @PluginMethod
    public void removeStageDownloads(PluginCall call) {
        JSArray videos = call.getArray("videos");
        if (videos == null) {
            call.reject("A lista de videoaulas é inválida.");
            return;
        }

        call.setKeepAlive(true);
        storageExecutor.execute(() -> {
            try {
                String language = call.getString("language", "pt");
                int removedCount = 0;
                for (int index = 0; index < videos.length(); index++) {
                    JSONObject video = videos.getJSONObject(index);
                    String url = video.optString("url", "");
                    if (!isSupportedMediaUrl(url)) continue;
                    String relativeDirectory = getStorageRelativeDirectory(video.optJSONObject("location"), language);
                    File directory = getOfflineDirectory(relativeDirectory);
                    removedCount += deleteOfflineVideoFiles(directory, url);
                    removedCount += deleteOfflineVideoFiles(getLegacyOfflineDirectory(), url);
                    String legacyPrefix = hash(url) + ".";
                    File[] legacyFiles = getLegacyOfflineDirectory().listFiles(
                        (parent, name) -> name.startsWith(legacyPrefix)
                    );
                    if (legacyFiles != null) {
                        for (File file : legacyFiles) {
                            if (file.isFile() && file.delete()) removedCount++;
                        }
                    }
                    removedCount += deletePublicVideo(relativeDirectory, url);
                }
                call.setKeepAlive(false);
                call.resolve(new JSObject().put("removedCount", removedCount));
            } catch (Exception error) {
                Log.e(TAG, "Não foi possível apagar os downloads offline.", error);
                call.setKeepAlive(false);
                call.reject(readableError(error), error);
            }
        });
    }

    @PluginMethod
    public void resolveOfflineVideo(PluginCall call) {
        String url = call.getString("url");
        if (!isSupportedMediaUrl(url)) {
            call.resolve(new JSObject().put("fileUrl", (String) null));
            return;
        }

        call.setKeepAlive(true);
        storageExecutor.execute(() -> {
            try {
                String language = call.getString("language", "pt");
                String relativeDirectory = getStorageRelativeDirectory(call.getObject("location"), language);
                File directory = getOfflineDirectory(relativeDirectory);
                File file = findOrMigrateOfflineVideo(directory, relativeDirectory, url);
                if (file != null) ensurePublicOfflineVideo(file, relativeDirectory, url);
                call.setKeepAlive(false);
                call.resolve(new JSObject().put("fileUrl", file == null ? null : Uri.fromFile(file).toString()));
            } catch (Exception error) {
                Log.e(TAG, "Não foi possível localizar a videoaula offline.", error);
                call.setKeepAlive(false);
                call.reject(readableError(error), error);
            }
        });
    }

    @PluginMethod
    public void getOfflineMediaLibrary(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
            && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "offlineLibraryPermissionCallback");
            return;
        }

        loadOfflineMediaLibrary(call);
    }

    @PermissionCallback
    private void offlineLibraryPermissionCallback(PluginCall call) {
        if (getPermissionState("storage") != PermissionState.GRANTED) {
            call.reject("É necessária permissão de armazenamento para consultar os vídeos offline.");
            return;
        }
        loadOfflineMediaLibrary(call);
    }

    private void loadOfflineMediaLibrary(PluginCall call) {
        call.setKeepAlive(true);
        storageExecutor.execute(() -> {
            try {
                JSArray items = new JSArray();
                Set<String> foundEntries = new HashSet<>();
                JSONObject metadataIndex = loadOfflineMediaIndex();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    Uri collection = MediaStore.Files.getContentUri("external");
                    String rootPath = Environment.DIRECTORY_DOCUMENTS + "/Universidade Livre/";
                    String selection = MediaStore.MediaColumns.RELATIVE_PATH + " LIKE ? AND "
                        + MediaStore.MediaColumns.IS_PENDING + "=0";
                    String[] projection = {
                        MediaStore.MediaColumns._ID,
                        MediaStore.MediaColumns.DISPLAY_NAME,
                        MediaStore.MediaColumns.MIME_TYPE,
                        MediaStore.MediaColumns.RELATIVE_PATH,
                        MediaStore.MediaColumns.SIZE,
                        MediaStore.MediaColumns.DATE_MODIFIED
                    };
                    try (Cursor cursor = getContext().getContentResolver().query(
                        collection,
                        projection,
                        selection,
                        new String[] { rootPath + "%" },
                        MediaStore.MediaColumns.DATE_MODIFIED + " DESC"
                    )) {
                        if (cursor != null) {
                            while (cursor.moveToNext()) {
                                String filename = cursor.getString(cursor.getColumnIndexOrThrow(
                                    MediaStore.MediaColumns.DISPLAY_NAME
                                ));
                                String relativePath = cursor.getString(cursor.getColumnIndexOrThrow(
                                    MediaStore.MediaColumns.RELATIVE_PATH
                                ));
                                long size = cursor.getLong(cursor.getColumnIndexOrThrow(
                                    MediaStore.MediaColumns.SIZE
                                ));
                                if (size <= 0 || TextUtils.isEmpty(filename) || !isMediaFilename(filename)) continue;
                                JSObject item = createOfflineMediaLibraryItem(
                                    cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID)),
                                    filename,
                                    cursor.getString(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.MIME_TYPE)),
                                    relativePath,
                                    size,
                                    cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.DATE_MODIFIED)),
                                    metadataIndex
                                );
                                if (item != null) {
                                    items.put(item);
                                    foundEntries.add(getOfflineMediaIndexId(relativePath, filename));
                                }
                            }
                        }
                    }
                } else {
                    File publicRoot = new File(
                        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
                        "Universidade Livre"
                    );
                    collectLegacyOfflineMedia(publicRoot, publicRoot, items, foundEntries, metadataIndex);
                }

                pruneOfflineMediaIndex(foundEntries);
                call.setKeepAlive(false);
                call.resolve(new JSObject().put("items", items));
            } catch (Exception error) {
                Log.e(TAG, "Não foi possível consultar a biblioteca offline.", error);
                call.setKeepAlive(false);
                call.reject(readableError(error), error);
            }
        });
    }

    @PluginMethod
    public void resolveOfflineMediaFile(PluginCall call) {
        String relativePath = call.getString("relativePath", "");
        String filename = call.getString("filename", "");
        if (!isValidOfflineLibraryPath(relativePath, filename)) {
            call.reject("O arquivo selecionado não pertence à biblioteca offline.");
            return;
        }

        call.setKeepAlive(true);
        storageExecutor.execute(() -> {
            try {
                File cachedFile = copyOfflineLibraryFileToCache(relativePath, filename);
                call.setKeepAlive(false);
                call.resolve(new JSObject()
                    .put("fileUrl", Uri.fromFile(cachedFile).toString())
                    .put("cacheKey", cachedFile.getName()));
            } catch (Exception error) {
                Log.e(TAG, "Não foi possível abrir o arquivo offline selecionado.", error);
                call.setKeepAlive(false);
                call.reject(readableError(error), error);
            }
        });
    }

    @PluginMethod
    public void releaseOfflineMediaFile(PluginCall call) {
        String cacheKey = call.getString("cacheKey", "");
        if (!cacheKey.matches("[a-f0-9]{64}\\.(mp4|webm)")) {
            call.reject("O identificador do arquivo temporário é inválido.");
            return;
        }

        File cachedFile = new File(new File(getContext().getCacheDir(), OFFLINE_PLAYER_CACHE), cacheKey);
        if (cachedFile.exists() && !cachedFile.delete()) {
            call.reject("Não foi possível liberar o arquivo temporário do player.");
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void resolveOfflineSubtitle(PluginCall call) {
        String url = call.getString("url");
        String language = call.getString("language", "pt");
        if (getYouTubeVideoId(url) == null || !Arrays.asList("pt", "en", "es").contains(language)) {
            call.resolve(new JSObject().put("fileUrl", (String) null));
            return;
        }

        call.setKeepAlive(true);
        storageExecutor.execute(() -> {
            try {
                String fallbackLanguage = call.getString("language", "pt");
                String relativeDirectory = getStorageRelativeDirectory(call.getObject("location"), fallbackLanguage);
                File directory = getOfflineDirectory(relativeDirectory);
                File caption = getOfflineSubtitleFile(directory, url, language);
                if (caption == null) {
                    caption = restorePublicOfflineSubtitle(directory, relativeDirectory, url, language);
                } else {
                    try {
                        ensurePublicOfflineSubtitle(caption, relativeDirectory);
                    } catch (Exception publishError) {
                        Log.w(TAG, "Não foi possível publicar a legenda offline na pasta Documentos.", publishError);
                    }
                }
                call.setKeepAlive(false);
                call.resolve(new JSObject().put(
                    "fileUrl",
                    caption != null && caption.isFile() && caption.length() > 0
                        ? Uri.fromFile(caption).toString()
                        : null
                ));
            } catch (Exception error) {
                Log.e(TAG, "Não foi possível localizar a legenda offline.", error);
                call.setKeepAlive(false);
                call.reject(readableError(error), error);
            }
        });
    }

    @PluginMethod
    public void getYouTubeDescription(PluginCall call) {
        String videoId = call.getString("videoId", "");
        if (!videoId.matches("[A-Za-z0-9_-]{11}")) {
            call.reject("O identificador do vídeo do YouTube é inválido.");
            return;
        }

        call.setKeepAlive(true);
        metadataExecutor.execute(() -> {
            try {
                String description = fetchYouTubeDescription(videoId);
                call.setKeepAlive(false);
                call.resolve(new JSObject()
                    .put("videoId", videoId)
                    .put("description", description));
            } catch (Exception error) {
                Log.e(TAG, "Não foi possível carregar a descrição do vídeo do YouTube.", error);
                call.setKeepAlive(false);
                call.reject(readableError(error), error);
            }
        });
    }

    private String fetchYouTubeDescription(String videoId) throws IOException, JSONException {
        HttpURLConnection connection = (HttpURLConnection) new URL(
            "https://www.youtube.com/watch?v=" + videoId
        ).openConnection();
        connection.setConnectTimeout(5_000);
        connection.setReadTimeout(12_000);
        connection.setInstanceFollowRedirects(true);
        connection.setRequestProperty("Accept", "text/html");
        connection.setRequestProperty(
            "User-Agent",
            "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36"
        );

        try {
            int status = connection.getResponseCode();
            if (status < 200 || status >= 300) {
                throw new IOException("O YouTube respondeu com HTTP " + status + ".");
            }

            StringBuilder html = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(connection.getInputStream(), StandardCharsets.UTF_8)
            )) {
                char[] buffer = new char[8_192];
                int count;
                while ((count = reader.read(buffer)) != -1) {
                    if (html.length() + count > MAX_YOUTUBE_PAGE_CHARS) {
                        throw new IOException("A página do YouTube excedeu o limite de leitura.");
                    }
                    html.append(buffer, 0, count);
                }
            }

            String detailsJson = findYouTubeVideoDetailsJson(html.toString(), videoId);
            if (detailsJson != null) {
                JSONObject details = new JSONObject(detailsJson);
                if (!videoId.equals(details.optString("videoId"))) {
                    throw new IOException("O YouTube retornou os detalhes de outro vídeo.");
                }
                String description = details.optString("shortDescription", null);
                if (description == null) description = details.optString("description", null);
                if (description != null) return description;
            }
            throw new IOException("O YouTube não forneceu a descrição deste vídeo.");
        } finally {
            connection.disconnect();
        }
    }

    static String findYouTubeVideoDetailsJson(String html, String videoId) {
        if (html == null || videoId == null) return null;

        String key = "\"videoDetails\"";
        int searchFrom = 0;
        Pattern videoIdPattern = Pattern.compile(
            "(?<!\\\\)\"videoId\"\\s*:\\s*\"" + Pattern.quote(videoId) + "\""
        );
        while (searchFrom < html.length()) {
            int keyPosition = html.indexOf(key, searchFrom);
            if (keyPosition < 0) return null;

            int cursor = keyPosition + key.length();
            while (cursor < html.length() && Character.isWhitespace(html.charAt(cursor))) cursor++;
            if (cursor >= html.length() || html.charAt(cursor) != ':') {
                searchFrom = cursor;
                continue;
            }
            cursor++;
            while (cursor < html.length() && Character.isWhitespace(html.charAt(cursor))) cursor++;
            if (cursor >= html.length() || html.charAt(cursor) != '{') {
                searchFrom = cursor;
                continue;
            }

            int objectEnd = findJsonObjectEnd(html, cursor);
            if (objectEnd < 0) return null;
            String detailsJson = html.substring(cursor, objectEnd + 1);
            if (videoIdPattern.matcher(detailsJson).find()) return detailsJson;
            searchFrom = objectEnd + 1;
        }
        return null;
    }

    private static int findJsonObjectEnd(String value, int objectStart) {
        int depth = 0;
        boolean inString = false;
        boolean escaped = false;
        for (int index = objectStart; index < value.length(); index++) {
            char character = value.charAt(index);
            if (inString) {
                if (escaped) escaped = false;
                else if (character == '\\') escaped = true;
                else if (character == '"') inString = false;
                continue;
            }
            if (character == '"') inString = true;
            else if (character == '{') depth++;
            else if (character == '}' && --depth == 0) return index;
        }
        return -1;
    }

    private String getCanonicalYouTubeUrl(String url) {
        String videoId = getYouTubeVideoId(url);
        return videoId == null ? url : "https://www.youtube.com/watch?v=" + videoId;
    }

    private File getOfflineSubtitleFile(File directory, String url, String language) {
        String youtubeId = getYouTubeVideoId(url);
        if (youtubeId == null || !Arrays.asList("pt", "en", "es").contains(language)) return null;
        File caption = new File(directory, getVideoKey(url) + "." + language + ".vtt");
        return caption.isFile() && caption.length() > 0 ? caption : null;
    }

    private File getOfflineDirectory(String relativeDirectory) throws Exception {
        File root = getLegacyOfflineDirectory();
        File directory = new File(root, relativeDirectory);
        String rootPath = root.getCanonicalPath() + File.separator;
        if (!directory.getCanonicalPath().startsWith(rootPath)) {
            throw new IllegalArgumentException("O caminho do download está fora da biblioteca offline.");
        }
        if (!directory.isDirectory() && !directory.mkdirs() && !directory.isDirectory()) {
            throw new IllegalStateException("Não foi possível criar o armazenamento offline.");
        }
        return directory;
    }

    private File getLegacyOfflineDirectory() throws Exception {
        File directory = new File(getContext().getFilesDir(), "offline-media");
        if (!directory.isDirectory() && !directory.mkdirs() && !directory.isDirectory()) {
            throw new IllegalStateException("Não foi possível criar o armazenamento offline.");
        }
        return directory;
    }

    private File findOfflineVideo(File directory, String url) {
        if (!isSupportedMediaUrl(url)) return null;
        return findOfflineVideoWithKey(directory, getVideoKey(url));
    }

    private File findOfflineVideoWithKey(File directory, String key) {
        for (String extension : MEDIA_EXTENSIONS) {
            File file = new File(directory, key + extension);
            if (file.isFile() && file.length() > 0) return file;
        }
        return null;
    }

    private boolean hasPartialOfflineVideo(File directory, String url) throws IOException {
        if (!directory.isDirectory() || !isSupportedMediaUrl(url)) return false;
        File[] files = directory.listFiles();
        if (files == null) {
            throw new IOException("Não foi possível verificar downloads incompletos.");
        }
        Set<String> videoKeys = new HashSet<>(getOfflineVideoKeys(url));
        for (File file : files) {
            if (file.isFile() && isPartialOfflineVideoFilename(file.getName(), videoKeys)) return true;
        }
        return false;
    }

    static boolean isPartialOfflineVideoFilename(String filename, Set<String> videoKeys) {
        if (filename == null || videoKeys == null || videoKeys.isEmpty()) return false;
        boolean incompleteSuffix = filename.endsWith(".part")
            || filename.contains(".part-Frag")
            || filename.endsWith(".ytdl");
        if (!incompleteSuffix) return false;
        for (String videoKey : videoKeys) {
            if (filename.startsWith(videoKey + ".")) return true;
        }
        return false;
    }

    private File findOrMigrateOfflineVideo(File directory, String relativeDirectory, String url) throws Exception {
        File existing = findOfflineVideo(directory, url);
        if (existing != null) return existing;

        File legacyDirectory = getLegacyOfflineDirectory();
        for (String extension : MEDIA_EXTENSIONS) {
            File legacyFile = new File(legacyDirectory, hash(url) + extension);
            if (!legacyFile.isFile() || legacyFile.length() == 0) continue;
            File migratedFile = new File(directory, getVideoKey(url) + extension);
            copyFile(legacyFile, migratedFile);
            return migratedFile;
        }
        return restorePublicOfflineVideo(directory, relativeDirectory, url);
    }

    private File restorePublicOfflineVideo(File directory, String relativeDirectory, String url) throws Exception {
        List<String> videoKeys = getOfflineVideoKeys(url);

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            File publicDirectory = getLegacyPublicDirectory(relativeDirectory);
            for (String videoKey : videoKeys) {
                for (String extension : MEDIA_EXTENSIONS) {
                    File publicFile = new File(publicDirectory, videoKey + extension);
                    if (!publicFile.isFile() || publicFile.length() == 0) continue;
                    File restoredFile = new File(directory, getVideoKey(url) + extension);
                    copyFile(publicFile, restoredFile);
                    return restoredFile;
                }
            }
            return null;
        }

        String relativePath = getPublicRelativePath(relativeDirectory);
        Uri collection = MediaStore.Files.getContentUri("external");
        String selection = MediaStore.MediaColumns.DISPLAY_NAME + "=? AND "
            + MediaStore.MediaColumns.RELATIVE_PATH + "=? AND "
            + MediaStore.MediaColumns.IS_PENDING + "=0";
        for (String videoKey : videoKeys) {
            for (String extension : MEDIA_EXTENSIONS) {
                String[] selectionArgs = { videoKey + extension, relativePath };
                try (Cursor cursor = getContext().getContentResolver().query(
                    collection,
                    new String[] { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.SIZE },
                    selection,
                    selectionArgs,
                    null
                )) {
                    if (cursor == null) continue;
                    while (cursor.moveToNext()) {
                        if (cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE)) <= 0) {
                            continue;
                        }
                        Uri publicVideo = Uri.withAppendedPath(
                            collection,
                            String.valueOf(cursor.getLong(cursor.getColumnIndexOrThrow(
                                MediaStore.MediaColumns._ID
                            )))
                        );
                        File restoredFile = new File(directory, getVideoKey(url) + extension);
                        restoreMediaStoreVideo(publicVideo, restoredFile);
                        return restoredFile;
                    }
                }
            }
        }
        return null;
    }

    private List<String> getOfflineVideoKeys(String url) {
        List<String> videoKeys = new ArrayList<>();
        videoKeys.add(getVideoKey(url));
        String legacyKey = hash(url);
        if (!videoKeys.contains(legacyKey)) videoKeys.add(legacyKey);
        return videoKeys;
    }

    private boolean publicHasOfflineVideo(Set<String> filenames, String url) {
        if (filenames == null) return false;
        for (String key : getOfflineVideoKeys(url)) {
            for (String extension : MEDIA_EXTENSIONS) {
                if (filenames.contains(key + extension)) return true;
            }
        }
        return false;
    }

    private Map<String, Set<String>> getPublicOfflineVideoNames(List<String> relativeDirectories) throws Exception {
        Map<String, Set<String>> filenamesByDirectory = new HashMap<>();
        for (String relativeDirectory : relativeDirectories) {
            filenamesByDirectory.put(relativeDirectory, new HashSet<>());
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            for (String relativeDirectory : relativeDirectories) {
                File directory = getExistingLegacyPublicDirectory(relativeDirectory);
                File[] files = directory.listFiles();
                if (files == null) continue;
                for (File file : files) {
                    if (file.isFile() && file.length() > 0 && isMediaFilename(file.getName())) {
                        filenamesByDirectory.get(relativeDirectory).add(file.getName());
                    }
                }
            }
            return filenamesByDirectory;
        }

        List<String> paths = new ArrayList<>();
        for (String relativeDirectory : relativeDirectories) {
            paths.add(getPublicRelativePath(relativeDirectory));
        }

        Uri collection = MediaStore.Files.getContentUri("external");
        final int queryBatchSize = 900;
        for (int start = 0; start < paths.size(); start += queryBatchSize) {
            int batchSize = Math.min(queryBatchSize, paths.size() - start);
            StringBuilder selection = new StringBuilder()
                .append(MediaStore.MediaColumns.RELATIVE_PATH)
                .append(" IN (");
            String[] selectionArgs = new String[batchSize];
            for (int index = 0; index < batchSize; index++) {
                if (index > 0) selection.append(',');
                selection.append('?');
                selectionArgs[index] = paths.get(start + index);
            }
            selection.append(") AND ")
                .append(MediaStore.MediaColumns.IS_PENDING)
                .append("=0");

            try (Cursor cursor = getContext().getContentResolver().query(
                collection,
                new String[] {
                    MediaStore.MediaColumns.RELATIVE_PATH,
                    MediaStore.MediaColumns.DISPLAY_NAME,
                    MediaStore.MediaColumns.SIZE
                },
                selection.toString(),
                selectionArgs,
                null
            )) {
                if (cursor == null) continue;
                while (cursor.moveToNext()) {
                    String relativePath = cursor.getString(cursor.getColumnIndexOrThrow(
                        MediaStore.MediaColumns.RELATIVE_PATH
                    ));
                    String filename = cursor.getString(cursor.getColumnIndexOrThrow(
                        MediaStore.MediaColumns.DISPLAY_NAME
                    ));
                    long size = cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE));
                    if (size <= 0 || TextUtils.isEmpty(filename) || !isMediaFilename(filename)) continue;
                    String relativeDirectory = getStorageDirectoryFromPublicPath(relativePath);
                    Set<String> filenames = filenamesByDirectory.get(relativeDirectory);
                    if (filenames != null) filenames.add(filename);
                }
            }
        }
        return filenamesByDirectory;
    }

    private String getStorageDirectoryFromPublicPath(String relativePath) {
        String prefix = Environment.DIRECTORY_DOCUMENTS + "/Universidade Livre/";
        if (relativePath == null || !relativePath.startsWith(prefix)) return "";
        String directory = relativePath.substring(prefix.length());
        while (directory.endsWith("/")) directory = directory.substring(0, directory.length() - 1);
        return directory;
    }

    private JSObject createOfflineMediaLibraryItem(
        long mediaId,
        String filename,
        String mimeType,
        String relativePath,
        long size,
        long dateModified,
        JSONObject metadataIndex
    ) throws JSONException {
        String rootPath = Environment.DIRECTORY_DOCUMENTS + "/Universidade Livre/";
        if (relativePath == null || !relativePath.startsWith(rootPath)) return null;

        String indexId = getOfflineMediaIndexId(relativePath, filename);
        JSONObject metadata = metadataIndex.optJSONObject(indexId);
        String title = metadata == null ? "" : metadata.optString("title", "").trim();
        if (title.isEmpty()) {
            int extensionStart = filename.lastIndexOf('.');
            title = extensionStart > 0 ? filename.substring(0, extensionStart) : filename;
        }

        JSObject item = new JSObject()
            .put("id", hash(indexId))
            .put("filename", filename)
            .put("title", title)
            .put("mimeType", TextUtils.isEmpty(mimeType) ? getMimeType(filename) : mimeType)
            .put("relativePath", relativePath)
            .put("size", size)
            .put("dateModified", dateModified);
        if (mediaId > 0) {
            item.put("contentUri", Uri.withAppendedPath(
                MediaStore.Files.getContentUri("external"),
                String.valueOf(mediaId)
            ).toString());
        }
        if (metadata != null) {
            String sourceUrl = metadata.optString("url", "");
            if (isSupportedMediaUrl(sourceUrl)) item.put("sourceUrl", sourceUrl);
            JSONObject location = metadata.optJSONObject("location");
            if (location != null) item.put("location", location);
        }
        return item;
    }

    private void collectLegacyOfflineMedia(
        File root,
        File directory,
        JSArray items,
        Set<String> foundEntries,
        JSONObject metadataIndex
    ) throws Exception {
        if (!directory.isDirectory()) return;
        File[] entries = directory.listFiles();
        if (entries == null) {
            throw new IOException("Não foi possível ler a pasta de vídeos offline.");
        }

        String rootPath = root.getCanonicalPath();
        for (File entry : entries) {
            if (entry.isDirectory()) {
                collectLegacyOfflineMedia(root, entry, items, foundEntries, metadataIndex);
                continue;
            }
            if (!entry.isFile() || entry.length() <= 0 || !isMediaFilename(entry.getName())) continue;

            String parentPath = entry.getParentFile().getCanonicalPath();
            String relativeDirectory = parentPath.equals(rootPath)
                ? ""
                : parentPath.substring(rootPath.length() + 1).replace(File.separatorChar, '/');
            String relativePath = Environment.DIRECTORY_DOCUMENTS + "/Universidade Livre/"
                + (relativeDirectory.isEmpty() ? "" : relativeDirectory + "/");
            JSObject item = createOfflineMediaLibraryItem(
                0,
                entry.getName(),
                getMimeType(entry.getName()),
                relativePath,
                entry.length(),
                entry.lastModified() / 1000,
                metadataIndex
            );
            if (item != null) {
                items.put(item);
                foundEntries.add(getOfflineMediaIndexId(relativePath, entry.getName()));
            }
        }
    }

    private String getOfflineMediaIndexId(String relativePath, String filename) {
        return relativePath + filename;
    }

    private synchronized JSONObject loadOfflineMediaIndex() throws JSONException {
        SharedPreferences preferences = getContext().getSharedPreferences(
            OFFLINE_MEDIA_INDEX,
            Context.MODE_PRIVATE
        );
        String serializedIndex = preferences.getString(OFFLINE_MEDIA_INDEX_KEY, "{}");
        return new JSONObject(serializedIndex);
    }

    private synchronized void rememberOfflineMedia(
        JSONObject video,
        String relativeDirectory,
        String filename
    ) throws JSONException {
        if (TextUtils.isEmpty(filename) || !isMediaFilename(filename)) return;
        String relativePath = getPublicRelativePath(relativeDirectory);
        JSONObject entry = new JSONObject()
            .put("title", video.optString("title", ""))
            .put("url", video.optString("url", ""));
        JSONObject location = video.optJSONObject("location");
        if (location != null) entry.put("location", location);

        JSONObject index = loadOfflineMediaIndex();
        index.put(getOfflineMediaIndexId(relativePath, filename), entry);
        getContext().getSharedPreferences(OFFLINE_MEDIA_INDEX, Context.MODE_PRIVATE)
            .edit()
            .putString(OFFLINE_MEDIA_INDEX_KEY, index.toString())
            .apply();
    }

    private synchronized void pruneOfflineMediaIndex(Set<String> foundEntries) throws JSONException {
        JSONObject index = loadOfflineMediaIndex();
        List<String> staleEntries = new ArrayList<>();
        java.util.Iterator<String> keys = index.keys();
        while (keys.hasNext()) {
            String key = keys.next();
            if (!foundEntries.contains(key)) staleEntries.add(key);
        }
        if (staleEntries.isEmpty()) return;
        for (String staleEntry : staleEntries) index.remove(staleEntry);
        getContext().getSharedPreferences(OFFLINE_MEDIA_INDEX, Context.MODE_PRIVATE)
            .edit()
            .putString(OFFLINE_MEDIA_INDEX_KEY, index.toString())
            .apply();
    }

    private String findPublicOfflineVideoFilename(Set<String> filenames, String url) {
        if (filenames == null) return null;
        for (String key : getOfflineVideoKeys(url)) {
            for (String extension : MEDIA_EXTENSIONS) {
                String filename = key + extension;
                if (filenames.contains(filename)) return filename;
            }
        }
        return null;
    }

    private boolean isValidOfflineLibraryPath(String relativePath, String filename) {
        String rootPath = Environment.DIRECTORY_DOCUMENTS + "/Universidade Livre/";
        if (relativePath == null
            || !relativePath.startsWith(rootPath)
            || !relativePath.endsWith("/")
            || relativePath.contains("\\")
            || relativePath.contains("/../")
            || TextUtils.isEmpty(filename)
            || filename.contains("/")
            || filename.contains("\\")
            || ".".equals(filename)
            || "..".equals(filename)
            || !isMediaFilename(filename)) {
            return false;
        }
        return true;
    }

    private File copyOfflineLibraryFileToCache(String relativePath, String filename) throws Exception {
        File cacheDirectory = new File(getContext().getCacheDir(), OFFLINE_PLAYER_CACHE);
        if (!cacheDirectory.isDirectory() && !cacheDirectory.mkdirs() && !cacheDirectory.isDirectory()) {
            throw new IOException("Não foi possível preparar o player offline.");
        }
        int extensionStart = filename.lastIndexOf('.');
        String extension = filename.substring(extensionStart).toLowerCase(Locale.ROOT);
        File destination = new File(cacheDirectory, hash(relativePath + filename) + extension);
        Uri sourceUri = null;
        File legacySource = null;
        long expectedSize;

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            String documentsPath = Environment.DIRECTORY_DOCUMENTS + "/";
            String relativeFilePath = relativePath.substring(documentsPath.length()) + filename;
            legacySource = new File(
                Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS),
                relativeFilePath
            );
            if (!legacySource.isFile() || legacySource.length() <= 0) {
                throw new IOException("O vídeo offline não está mais disponível na pasta Documentos.");
            }
            expectedSize = legacySource.length();
        } else {
            Uri collection = MediaStore.Files.getContentUri("external");
            String selection = MediaStore.MediaColumns.DISPLAY_NAME + "=? AND "
                + MediaStore.MediaColumns.RELATIVE_PATH + "=? AND "
                + MediaStore.MediaColumns.IS_PENDING + "=0";
            try (Cursor cursor = getContext().getContentResolver().query(
                collection,
                new String[] { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.SIZE },
                selection,
                new String[] { filename, relativePath },
                null
            )) {
                if (cursor == null || !cursor.moveToFirst()) {
                    throw new IOException("O vídeo offline não está mais disponível na pasta Documentos.");
                }
                expectedSize = cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE));
                if (expectedSize <= 0) throw new IOException("O vídeo offline está vazio.");
                long mediaId = cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID));
                sourceUri = Uri.withAppendedPath(collection, String.valueOf(mediaId));
            }
        }

        if (destination.isFile() && destination.length() == expectedSize) return destination;
        File temporary = new File(cacheDirectory, destination.getName() + ".partial");
        try {
            InputStream input = legacySource != null
                ? new FileInputStream(legacySource)
                : getContext().getContentResolver().openInputStream(sourceUri);
            if (input == null) throw new IOException("Não foi possível abrir o vídeo offline.");
            try (InputStream source = input; OutputStream output = new FileOutputStream(temporary)) {
                copyStream(source, output);
            }
            if (temporary.length() != expectedSize) {
                throw new IOException("A cópia do vídeo offline ficou incompleta.");
            }
            if (destination.exists() && !destination.delete()) {
                throw new IOException("Não foi possível atualizar o arquivo temporário do player.");
            }
            if (!temporary.renameTo(destination)) {
                throw new IOException("Não foi possível preparar o vídeo offline para reprodução.");
            }
            return destination;
        } finally {
            if (temporary.exists() && !temporary.delete()) {
                Log.w(TAG, "Não foi possível remover um arquivo temporário do player offline.");
            }
        }
    }

    private String getMimeType(String filename) {
        String extension = MimeTypeMap.getFileExtensionFromUrl(filename);
        String mimeType = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
        return mimeType == null ? "application/octet-stream" : mimeType;
    }

    private boolean isMediaFilename(String filename) {
        String lowerName = filename.toLowerCase(Locale.ROOT);
        return MEDIA_EXTENSIONS.stream().anyMatch(lowerName::endsWith);
    }

    private void restoreMediaStoreVideo(Uri source, File destination) throws Exception {
        File temporaryFile = new File(destination.getParentFile(), destination.getName() + ".importing");
        try {
            try (InputStream input = getContext().getContentResolver().openInputStream(source);
                 OutputStream output = new FileOutputStream(temporaryFile)) {
                if (input == null) {
                    throw new IllegalStateException("Não foi possível abrir o vídeo offline salvo no armazenamento público.");
                }
                copyStream(input, output);
            }
            if (temporaryFile.length() == 0) {
                throw new IllegalStateException("O vídeo offline salvo no armazenamento público está vazio.");
            }
            if (destination.exists() && !destination.delete()) {
                throw new IllegalStateException("Não foi possível substituir a cópia local do vídeo offline.");
            }
            if (!temporaryFile.renameTo(destination)) {
                throw new IllegalStateException("Não foi possível restaurar o vídeo offline para o player.");
            }
        } finally {
            if (temporaryFile.exists() && !temporaryFile.delete()) {
                Log.w(TAG, "Não foi possível remover um arquivo temporário de restauração: "
                    + temporaryFile.getName());
            }
        }
    }

    private int deleteOfflineVideoFiles(File directory, String url) {
        String prefix = getVideoKey(url) + ".";
        File[] files = directory.listFiles((parent, name) -> name.startsWith(prefix));
        if (files == null) return 0;
        int deleted = 0;
        for (File file : files) {
            if (file.isFile()) {
                if (file.delete()) deleted++;
                else Log.w(TAG, "Não foi possível remover um arquivo offline: " + file.getName());
            }
        }
        return deleted;
    }

    private void ensurePublicOfflineVideo(File source, String relativeDirectory, String url) throws Exception {
        ensurePublicOfflineVideo(source, relativeDirectory, url, null);
    }

    private void ensurePublicOfflineVideo(
        File source,
        String relativeDirectory,
        String url,
        ProgressListener progressListener
    ) throws Exception {
        if (!source.isFile() || source.length() <= 0) {
            throw new IllegalStateException("O arquivo de vídeo baixado está vazio ou indisponível.");
        }
        long expectedSize = source.length();
        if (publicOfflineVideoExists(relativeDirectory, url, expectedSize)) return;
        publishOfflineVideo(source, relativeDirectory, progressListener);
        if (!publicOfflineVideoExists(relativeDirectory, url, expectedSize)) {
            throw new IllegalStateException("O vídeo não foi confirmado na pasta Documentos.");
        }
    }

    private boolean publicOfflineVideoExists(String relativeDirectory, String url, long expectedSize) throws Exception {
        String relativePath = getPublicRelativePath(relativeDirectory);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            File publicDirectory = getExistingLegacyPublicDirectory(relativeDirectory);
            for (String key : getOfflineVideoKeys(url)) {
                for (String extension : MEDIA_EXTENSIONS) {
                    File file = new File(publicDirectory, key + extension);
                    if (file.isFile() && file.length() == expectedSize) return true;
                }
            }
            return false;
        }

        Uri collection = MediaStore.Files.getContentUri("external");
        String selection = MediaStore.MediaColumns.DISPLAY_NAME + "=? AND "
            + MediaStore.MediaColumns.RELATIVE_PATH + "=? AND "
            + MediaStore.MediaColumns.IS_PENDING + "=0";
        for (String key : getOfflineVideoKeys(url)) {
            for (String extension : MEDIA_EXTENSIONS) {
                String[] selectionArgs = { key + extension, relativePath };
                try (Cursor cursor = getContext().getContentResolver().query(
                    collection,
                    new String[] { MediaStore.MediaColumns.SIZE },
                    selection,
                    selectionArgs,
                    null
                )) {
                    if (cursor != null) {
                        while (cursor.moveToNext()) {
                            if (cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE))
                                == expectedSize) return true;
                        }
                    }
                }
            }
        }
        return false;
    }

    private int deletePublicVideo(String relativeDirectory, String url) throws Exception {
        String publicRelativePath = getPublicRelativePath(relativeDirectory);
        int deleted = 0;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            Uri collection = MediaStore.Files.getContentUri("external");
            for (String key : getOfflineVideoKeys(url)) {
                for (String extension : MEDIA_EXTENSIONS) {
                    String selection = MediaStore.MediaColumns.DISPLAY_NAME + "=? AND "
                        + MediaStore.MediaColumns.RELATIVE_PATH + "=?";
                    String[] selectionArgs = { key + extension, publicRelativePath };
                    try (Cursor cursor = getContext().getContentResolver().query(
                        collection, new String[] { MediaStore.MediaColumns._ID }, selection, selectionArgs, null
                    )) {
                        if (cursor == null) continue;
                        while (cursor.moveToNext()) {
                            Uri item = Uri.withAppendedPath(collection,
                                String.valueOf(cursor.getLong(
                                    cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID)
                                )));
                            deleted += getContext().getContentResolver().delete(item, null, null);
                        }
                    }
                }
            }
            return deleted;
        }

        File publicDirectory = getLegacyPublicDirectory(relativeDirectory);
        for (String key : getOfflineVideoKeys(url)) {
            for (String extension : MEDIA_EXTENSIONS) {
                File publicFile = new File(publicDirectory, key + extension);
                if (publicFile.isFile() && publicFile.delete()) deleted++;
            }
        }
        return deleted;
    }

    private String getStorageRelativeDirectory(JSONObject location, String fallbackLanguage) {
        String type = location == null ? "" : location.optString("type", "");
        if ("auditorio".equals(type)) return "Auditório";
        if ("biblioteca-audio".equals(type)) return "Biblioteca/Áudio";
        if (!type.isEmpty()) throw new IllegalArgumentException("Local de armazenamento do download inválido.");

        String language = location == null ? fallbackLanguage : location.optString("language", fallbackLanguage);
        String category = location == null ? "outros" : location.optString("category", "outros");
        if (!Arrays.asList("pt", "en", "es").contains(language)) {
            throw new IllegalArgumentException("Idioma do armazenamento offline inválido.");
        }

        String languageDirectory;
        switch (language) {
            case "en":
                languageDirectory = "English";
                break;
            case "es":
                languageDirectory = "Español";
                break;
            default:
                languageDirectory = "Português";
        }

        if (location == null) {
            return languageDirectory + "/Outros/Mídias/Downloads/Mídias";
        }

        String categoryDirectory;
        switch (category) {
            case "graduacao":
                categoryDirectory = "Graduação";
                break;
            case "idiomas":
                categoryDirectory = "Idiomas";
                break;
            case "pos-graduacao":
                categoryDirectory = "Pós-graduação";
                break;
            case "ensino-medio":
                categoryDirectory = "Ensino Médio";
                break;
            case "trilha":
                categoryDirectory = "Trilhas";
                break;
            case "outros":
                categoryDirectory = "Outros";
                break;
            default:
                throw new IllegalArgumentException("Categoria do armazenamento offline inválida.");
        }

        String course = sanitizePathSegment(location.optString("course", "Curso"), "Curso");
        String stage = sanitizePathSegment(location.optString("stage", "Etapa"), "Etapa");
        String discipline = sanitizePathSegment(location.optString("discipline", "Disciplina"), "Disciplina");
        return "Cursos/" + languageDirectory + "/" + categoryDirectory + "/" + course + "/" + stage + "/" + discipline;
    }

    private String sanitizeRelativeDirectory(String value) {
        String normalized = TextUtils.isEmpty(value) ? "Biblioteca/Livros" : value;
        String[] parts = normalized.split("[/\\\\]+");
        StringBuilder safePath = new StringBuilder();
        for (String part : parts) {
            if (TextUtils.isEmpty(part)) continue;
            if (safePath.length() > 0) safePath.append('/');
            safePath.append(sanitizePathSegment(part, "Downloads"));
        }
        if (safePath.length() == 0) return "Biblioteca/Livros";
        return safePath.toString();
    }

    private String sanitizePathSegment(String value, String fallback) {
        String safe = value == null ? "" : value.trim()
            .replaceAll("[<>:\"/\\\\|?*\\p{Cntrl}]+", "-")
            .replaceAll("\\s+", " ")
            .replaceAll("[. ]+$", "");
        if (safe.isEmpty() || ".".equals(safe) || "..".equals(safe)) return fallback;
        if (safe.length() > 100) safe = safe.substring(0, 100).trim();
        return safe.isEmpty() ? fallback : safe;
    }

    private String getPublicRelativePath(String relativeDirectory) {
        return Environment.DIRECTORY_DOCUMENTS + "/Universidade Livre/"
            + sanitizeRelativeDirectory(relativeDirectory) + "/";
    }

    private File getLegacyPublicDirectory(String relativeDirectory) throws Exception {
        File directory = getExistingLegacyPublicDirectory(relativeDirectory);
        if (!directory.isDirectory() && !directory.mkdirs() && !directory.isDirectory()) {
            throw new IllegalStateException("Não foi possível criar a pasta pública dos downloads.");
        }
        return directory;
    }

    private File getExistingLegacyPublicDirectory(String relativeDirectory) throws Exception {
        File documents = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS);
        File root = new File(documents, "Universidade Livre").getCanonicalFile();
        File directory = new File(root, sanitizeRelativeDirectory(relativeDirectory)).getCanonicalFile();
        if (!directory.getPath().startsWith(root.getPath() + File.separator)) {
            throw new IllegalArgumentException("O caminho do download está fora da biblioteca.");
        }
        return directory;
    }

    private void ensurePublicOfflineSubtitle(File source, String relativeDirectory) throws Exception {
        if (!source.isFile() || source.length() <= 0) {
            throw new IllegalStateException("A legenda offline está vazia ou indisponível.");
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            File target = new File(getLegacyPublicDirectory(relativeDirectory), source.getName());
            if (target.isFile() && target.length() == source.length()) return;
            copyFile(source, target, null);
            return;
        }

        String relativePath = getPublicRelativePath(relativeDirectory);
        Uri collection = MediaStore.Files.getContentUri("external");
        String[] selectionArgs = { source.getName(), relativePath };
        try (Cursor cursor = getContext().getContentResolver().query(
            collection,
            new String[] { MediaStore.MediaColumns._ID },
            MediaStore.MediaColumns.DISPLAY_NAME + "=? AND "
                + MediaStore.MediaColumns.RELATIVE_PATH + "=?",
            selectionArgs,
            null
        )) {
            if (cursor != null) {
                while (cursor.moveToNext()) {
                    Uri oldItem = Uri.withAppendedPath(collection,
                        String.valueOf(cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID))));
                    getContext().getContentResolver().delete(oldItem, null, null);
                }
            }
        }

        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, source.getName());
        values.put(MediaStore.MediaColumns.MIME_TYPE, "text/vtt");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri item = getContext().getContentResolver().insert(collection, values);
        if (item == null) throw new IllegalStateException("Não foi possível registrar a legenda na pasta pública.");
        try (InputStream input = new FileInputStream(source);
             OutputStream output = getContext().getContentResolver().openOutputStream(item, "w")) {
            if (output == null) throw new IllegalStateException("Não foi possível gravar a legenda na pasta pública.");
            copyStream(input, output);
            ContentValues completed = new ContentValues();
            completed.put(MediaStore.MediaColumns.IS_PENDING, 0);
            getContext().getContentResolver().update(item, completed, null, null);
        } catch (Exception error) {
            getContext().getContentResolver().delete(item, null, null);
            throw error;
        }
    }

    private File restorePublicOfflineSubtitle(
        File directory,
        String relativeDirectory,
        String url,
        String language
    ) throws Exception {
        String youtubeId = getYouTubeVideoId(url);
        if (youtubeId == null) return null;
        String filename = getVideoKey(url) + "." + language + ".vtt";

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            File source = new File(getExistingLegacyPublicDirectory(relativeDirectory), filename);
            if (!source.isFile() || source.length() <= 0) return null;
            File destination = new File(directory, filename);
            copyFile(source, destination, null);
            return destination.isFile() && destination.length() > 0 ? destination : null;
        }

        String relativePath = getPublicRelativePath(relativeDirectory);
        Uri collection = MediaStore.Files.getContentUri("external");
        try (Cursor cursor = getContext().getContentResolver().query(
            collection,
            new String[] { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.SIZE },
            MediaStore.MediaColumns.DISPLAY_NAME + "=? AND "
                + MediaStore.MediaColumns.RELATIVE_PATH + "=? AND "
                + MediaStore.MediaColumns.IS_PENDING + "=0",
            new String[] { filename, relativePath },
            null
        )) {
            if (cursor == null || !cursor.moveToFirst()) return null;
            Uri source = Uri.withAppendedPath(collection,
                String.valueOf(cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID))));
            File destination = new File(directory, filename);
            try (InputStream input = getContext().getContentResolver().openInputStream(source);
                 OutputStream output = new FileOutputStream(destination)) {
                if (input == null) return null;
                copyStream(input, output);
            }
            return destination.isFile() && destination.length() > 0 ? destination : null;
        }
    }

    private void publishOfflineVideo(
        File source,
        String relativeDirectory,
        ProgressListener progressListener
    ) throws Exception {
        long expectedSize = source.length();
        if (expectedSize <= 0) {
            throw new IllegalStateException("O arquivo de vídeo baixado está vazio.");
        }
        String filename = source.getName();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            File directory = getLegacyPublicDirectory(relativeDirectory);
            File target = new File(directory, filename);
            File temporary = new File(directory, "." + filename + "." + UUID.randomUUID() + ".partial");
            try {
                copyFile(source, temporary, progressListener);
                if (temporary.length() != expectedSize) {
                    throw new IllegalStateException("A cópia do vídeo para Documentos ficou incompleta.");
                }
                if (target.exists() && !target.delete()) {
                    throw new IllegalStateException("Não foi possível substituir o vídeo em Documentos.");
                }
                if (!temporary.renameTo(target)) {
                    throw new IllegalStateException("Não foi possível concluir o salvamento em Documentos.");
                }
            } finally {
                if (temporary.exists() && !temporary.delete()) {
                    Log.w(TAG, "Não foi possível remover um arquivo público temporário: "
                        + temporary.getName());
                }
            }
            return;
        }

        String relativePath = getPublicRelativePath(relativeDirectory);
        Uri collection = MediaStore.Files.getContentUri("external");
        String selection = MediaStore.MediaColumns.DISPLAY_NAME + "=? AND "
            + MediaStore.MediaColumns.RELATIVE_PATH + "=?";
        String[] selectionArgs = { filename, relativePath };
        try (Cursor cursor = getContext().getContentResolver().query(
            collection, new String[] { MediaStore.MediaColumns._ID }, selection, selectionArgs, null
        )) {
            if (cursor != null) {
                while (cursor.moveToNext()) {
                    Uri oldItem = Uri.withAppendedPath(collection,
                        String.valueOf(cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID))));
                    getContext().getContentResolver().delete(oldItem, null, null);
                }
            }
        }

        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, filename);
        values.put(MediaStore.MediaColumns.MIME_TYPE, filename.endsWith(".webm") ? "video/webm" : "video/mp4");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, relativePath);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri item = getContext().getContentResolver().insert(collection, values);
        if (item == null) throw new IllegalStateException("Não foi possível registrar o vídeo na pasta pública.");
        try {
            try (InputStream input = new FileInputStream(source);
                 OutputStream output = getContext().getContentResolver().openOutputStream(item, "w")) {
                if (output == null) throw new IllegalStateException("Não foi possível gravar o vídeo na pasta pública.");
                copyStream(input, output, expectedSize, progressListener);
            }

            ContentValues completed = new ContentValues();
            completed.put(MediaStore.MediaColumns.IS_PENDING, 0);
            int updatedRows = getContext().getContentResolver().update(item, completed, null, null);
            if (updatedRows != 1 || !mediaStoreVideoMatches(item, expectedSize)) {
                throw new IllegalStateException("O vídeo não foi finalizado na pasta pública do Android.");
            }
        } catch (Exception error) {
            getContext().getContentResolver().delete(item, null, null);
            throw error;
        }
    }

    private boolean mediaStoreVideoMatches(Uri item, long expectedSize) {
        try (Cursor cursor = getContext().getContentResolver().query(
            item,
            new String[] { MediaStore.MediaColumns.SIZE, MediaStore.MediaColumns.IS_PENDING },
            null,
            null,
            null
        )) {
            return cursor != null
                && cursor.moveToFirst()
                && cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE)) == expectedSize
                && cursor.getInt(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.IS_PENDING)) == 0;
        }
    }

    private void copyFile(File source, File target) throws Exception {
        copyFile(source, target, null);
    }

    private void copyFile(File source, File target, ProgressListener progressListener) throws Exception {
        if (source.getCanonicalPath().equals(target.getCanonicalPath())) return;
        File parent = target.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs() && !parent.isDirectory()) {
            throw new IllegalStateException("Não foi possível criar a pasta de destino.");
        }
        try (InputStream input = new FileInputStream(source);
             OutputStream output = new FileOutputStream(target)) {
            copyStream(input, output, source.length(), progressListener);
        }
    }

    private void copyStream(InputStream input, OutputStream output) throws Exception {
        copyStream(input, output, -1, null);
    }

    private void copyStream(
        InputStream input,
        OutputStream output,
        long totalBytes,
        ProgressListener progressListener
    ) throws Exception {
        byte[] buffer = new byte[64 * 1024];
        int count;
        long copiedBytes = 0;
        int lastReportedPercent = -1;
        while ((count = input.read(buffer)) != -1) {
            output.write(buffer, 0, count);
            copiedBytes += count;
            if (progressListener != null && totalBytes > 0) {
                int percent = (int) Math.min(100, copiedBytes * 100 / totalBytes);
                if (percent != lastReportedPercent) {
                    progressListener.onProgress(percent);
                    lastReportedPercent = percent;
                }
            }
        }
        if (progressListener != null) progressListener.onProgress(100);
        output.flush();
    }

    private String getVideoKey(String url) {
        String youtubeId = getYouTubeVideoId(url);
        return hash(youtubeId == null ? url : "youtube:" + youtubeId);
    }

    private String getYouTubeVideoId(String value) {
        Uri uri = Uri.parse(value);
        String host = uri.getHost();
        if (host == null) return null;
        host = host.toLowerCase(Locale.ROOT);
        if (host.startsWith("www.")) host = host.substring(4);
        String id = null;
        if ("youtu.be".equals(host)) {
            String[] parts = uri.getPathSegments().toArray(new String[0]);
            if (parts.length > 0) id = parts[0];
        } else if (Arrays.asList("youtube.com", "m.youtube.com", "youtube-nocookie.com").contains(host)) {
            if ("/watch".equals(uri.getPath())) {
                id = uri.getQueryParameter("v");
            } else {
                String[] parts = uri.getPathSegments().toArray(new String[0]);
                if (parts.length > 1 && Arrays.asList("embed", "shorts", "live").contains(parts[0])) id = parts[1];
            }
        }
        return id != null && id.matches("[A-Za-z0-9_-]{11}") ? id : null;
    }

    private void notifyProgress(
        String downloadId,
        String status,
        int currentIndex,
        int completedCount,
        int failedCount,
        int totalCount,
        String title,
        int percent,
        long videoStartedAt,
        long stageStartedAt
    ) {
        notifyProgress(downloadId, status, currentIndex, completedCount, failedCount, totalCount,
            title, percent, videoStartedAt, stageStartedAt, -1);
    }

    private void notifyProgress(
        String downloadId,
        String status,
        int currentIndex,
        int completedCount,
        int failedCount,
        int totalCount,
        String title,
        int percent,
        long videoStartedAt,
        long stageStartedAt,
        int overallPercent
    ) {
        JSObject progress = createProgress(downloadId, status, currentIndex, completedCount,
            failedCount, totalCount, title, percent, videoStartedAt, stageStartedAt, overallPercent);
        notifyListeners("downloadProgress", progress);
    }

    private JSObject createProgress(
        String downloadId,
        String status,
        int currentIndex,
        int completedCount,
        int failedCount,
        int totalCount,
        String title,
        int percent,
        long videoStartedAt,
        long stageStartedAt,
        int overallPercent
    ) {
        JSObject progress = new JSObject();
        progress.put("downloadId", downloadId);
        progress.put("status", status);
        progress.put("processedCount", completedCount + failedCount);
        progress.put("completedCount", completedCount);
        progress.put("failedCount", failedCount);
        progress.put("totalCount", totalCount);
        progress.put("currentIndex", currentIndex);
        progress.put("currentTitle", title);
        progress.put("videoPercent", percent < 0 ? JSONObject.NULL : percent);
        progress.put("elapsedSeconds", (System.currentTimeMillis() - videoStartedAt) / 1000.0);
        progress.put("estimatedRemainingSeconds", estimateRemainingSeconds(
            completedCount + failedCount, totalCount, stageStartedAt
        ));
        if (overallPercent >= 0) progress.put("overallPercent", overallPercent);
        return progress;
    }

    private Integer estimateRemainingSeconds(int completedCount, int totalCount, long startedAt) {
        if (completedCount <= 0 || completedCount >= totalCount) return null;
        double averageSeconds = (System.currentTimeMillis() - startedAt) / 1000.0 / completedCount;
        return (int) Math.ceil(averageSeconds * (totalCount - completedCount));
    }

    private boolean isSupportedMediaUrl(String value) {
        return isHttpsUrl(value);
    }

    private boolean isHttpsUrl(String value) {
        if (TextUtils.isEmpty(value) || value.length() > 4096) return false;
        try {
            URI uri = new URI(value);
            return "https".equalsIgnoreCase(uri.getScheme())
                && !TextUtils.isEmpty(uri.getHost())
                && uri.getUserInfo() == null
                && uri.getPort() == -1;
        } catch (Exception error) {
            return false;
        }
    }

    private String hash(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes("UTF-8"));
            StringBuilder output = new StringBuilder(digest.length * 2);
            for (byte item : digest) output.append(String.format(Locale.ROOT, "%02x", item));
            return output.toString();
        } catch (Exception error) {
            throw new IllegalStateException("Não foi possível identificar o arquivo offline.", error);
        }
    }

    private String sanitizeFilename(String value) {
        String filename = value == null ? "" : value.trim();
        filename = filename.replaceAll("[^A-Za-z0-9._-]+", "_");
        filename = filename.replaceAll("^\\.+", "");
        if (filename.isEmpty()) filename = "download";
        return filename.length() > 120 ? filename.substring(filename.length() - 120) : filename;
    }

    private String extensionOf(String filename) {
        int dot = filename.lastIndexOf('.');
        return dot >= 0 && dot < filename.length() - 1
            ? filename.substring(dot + 1).toLowerCase(Locale.ROOT)
            : "";
    }

    private String readableError(Exception error) {
        String message = error.getMessage();
        return TextUtils.isEmpty(message) ? "O download offline não pôde ser concluído." : message;
    }

    private interface ProgressListener {
        void onProgress(int percent);
    }
}
