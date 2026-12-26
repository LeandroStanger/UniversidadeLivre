package com.leandrostanger.universidadelivre;

import android.Manifest;
import android.app.DownloadManager;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.database.Cursor;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.Log;
import android.webkit.MimeTypeMap;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.yausername.youtubedl_android.YoutubeDL;
import com.yausername.youtubedl_android.YoutubeDLException;
import com.yausername.youtubedl_android.YoutubeDLRequest;
import com.yausername.ffmpeg.FFmpeg;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.ExecutorCompletionService;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicIntegerArray;

import kotlin.Unit;
import kotlin.jvm.functions.Function3;

@CapacitorPlugin(
    name = "OfflineMedia",
    permissions = {
        @Permission(alias = "storage", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE })
    }
)
public class OfflineMediaPlugin extends Plugin {
    private static final String TAG = "OfflineMediaPlugin";
    private static final String YOUTUBE_FORMAT =
        "bestvideo[height<=1080][ext=mp4][vcodec^=avc1]+bestaudio[ext=m4a]"
            + "/best[height<=1080][ext=mp4][vcodec^=avc1]"
            + "/bestvideo[height<=1080][ext=webm]+bestaudio[ext=webm]"
            + "/best[height<=1080][ext=webm]";
    private static final List<String> MEDIA_EXTENSIONS = Arrays.asList(".mp4", ".webm");
    private static final int MAX_DOWNLOADABLE_VIDEOS = 1500;
    private static final int MAX_DOWNLOAD_ATTEMPTS = 3;
    private static final int MAX_CONCURRENT_VIDEO_DOWNLOADS = 3;
    private static final int BULK_VIDEO_CONCURRENT_FRAGMENTS = 4;
    private static final int SINGLE_VIDEO_CONCURRENT_FRAGMENTS = 8;

    private final ExecutorService downloadExecutor = Executors.newSingleThreadExecutor();
    private final ExecutorService storageExecutor = Executors.newSingleThreadExecutor();
    private final ScheduledExecutorService downloadMonitor = Executors.newSingleThreadScheduledExecutor();
    private volatile boolean downloaderInitialized;

    private static final class VideoDownloadJob {
        private final int index;
        private final JSONObject video;
        private final String error;

        private VideoDownloadJob(int index, JSONObject video, String error) {
            this.index = index;
            this.video = video;
            this.error = error;
        }
    }

    private static final class VideoDownloadResult {
        private final int index;
        private final JSObject failure;

        private VideoDownloadResult(int index, JSObject failure) {
            this.index = index;
            this.failure = failure;
        }
    }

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
                    call.reject("O APK ainda não foi baixado com sucesso.");
                    return;
                }
                String title = cursor.getString(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TITLE));
                if (title == null || !title.toLowerCase(Locale.ROOT).endsWith(".apk")) {
                    call.reject("O arquivo baixado não é um APK.");
                    return;
                }
            }

            Uri apkUri = manager.getUriForDownloadedFile(platformDownloadId);
            if (apkUri == null) {
                throw new IllegalStateException("O Android não disponibilizou o APK para instalação.");
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !getContext().getPackageManager().canRequestPackageInstalls()) {
                Intent settingsIntent = new Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + getContext().getPackageName())
                );
                getActivity().startActivity(settingsIntent);
                call.resolve(new JSObject().put("status", "permission-required"));
                return;
            }

            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.setClipData(ClipData.newRawUri("APK", apkUri));
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getActivity().startActivity(installIntent);
            call.resolve(new JSObject().put("status", "installer-opened"));
        } catch (Exception error) {
            Log.e(TAG, "Não foi possível abrir o instalador de APK do Android.", error);
            call.reject(
                error.getMessage() == null
                    ? "Não foi possível abrir o instalador de APK do Android."
                    : error.getMessage(),
                error
            );
        }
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

        String downloadId = call.getString("downloadId", UUID.randomUUID().toString());
        call.setKeepAlive(true);
        downloadExecutor.execute(() -> downloadVideos(call, videos, downloadId));
    }

    @PermissionCallback
    private void stageStoragePermissionCallback(PluginCall call) {
        if (getPermissionState("storage") != PermissionState.GRANTED) {
            call.reject("É necessária permissão de armazenamento para salvar os vídeos.");
            return;
        }
        JSArray videos = call.getArray("videos");
        if (videos == null || videos.length() == 0 || videos.length() > MAX_DOWNLOADABLE_VIDEOS) {
            call.reject("A lista de videoaulas para download é inválida.");
            return;
        }
        String downloadId = call.getString("downloadId", UUID.randomUUID().toString());
        call.setKeepAlive(true);
        downloadExecutor.execute(() -> downloadVideos(call, videos, downloadId));
    }

    private void downloadVideos(PluginCall call, JSArray videos, String downloadId) {
        JSArray failed = new JSArray();
        AtomicInteger downloadedCount = new AtomicInteger(0);
        AtomicInteger failedCount = new AtomicInteger(0);
        AtomicInteger aggregateProgress = new AtomicInteger(0);
        AtomicIntegerArray videoProgress = new AtomicIntegerArray(videos.length());
        ConcurrentHashMap<String, Object> outputLocks = new ConcurrentHashMap<>();
        long stageStartedAt = System.currentTimeMillis();
        ExecutorService videoExecutor = null;

        try {
            notifyProgress(downloadId, "starting", 0, 0, 0, videos.length(),
                "Preparando os downloads...", -1, stageStartedAt, stageStartedAt);
            ensureDownloaderInitialized();
            String language = call.getString("language", "pt");
            List<VideoDownloadJob> jobs = new ArrayList<>(videos.length());
            for (int index = 0; index < videos.length(); index++) {
                try {
                    jobs.add(new VideoDownloadJob(index, videos.getJSONObject(index), null));
                } catch (JSONException error) {
                    jobs.add(new VideoDownloadJob(index, null, "Dados da videoaula inválidos."));
                }
            }

            videoExecutor = Executors.newFixedThreadPool(
                Math.min(MAX_CONCURRENT_VIDEO_DOWNLOADS, jobs.size())
            );
            ExecutorCompletionService<VideoDownloadResult> completion =
                new ExecutorCompletionService<>(videoExecutor);
            JSObject[] failuresByIndex = new JSObject[jobs.size()];
            int nextJobIndex = 0;
            int completedJobs = 0;
            while (nextJobIndex < jobs.size() && nextJobIndex < MAX_CONCURRENT_VIDEO_DOWNLOADS) {
                submitVideoJob(completion, jobs.get(nextJobIndex++), language, downloadId,
                    videos.length(), stageStartedAt, downloadedCount, failedCount,
                    aggregateProgress, videoProgress, outputLocks);
            }
            while (completedJobs < jobs.size()) {
                VideoDownloadResult outcome = completion.take().get();
                failuresByIndex[outcome.index] = outcome.failure;
                completedJobs++;
                if (nextJobIndex < jobs.size()) {
                    submitVideoJob(completion, jobs.get(nextJobIndex++), language, downloadId,
                        videos.length(), stageStartedAt, downloadedCount, failedCount,
                        aggregateProgress, videoProgress, outputLocks);
                }
            }
            for (JSObject failure : failuresByIndex) {
                if (failure != null) failed.put(failure);
            }

            JSObject result = new JSObject();
            result.put("downloaded", downloadedCount.get());
            result.put("failed", failed);
            call.setKeepAlive(false);
            call.resolve(result);
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            Log.e(TAG, "O download das videoaulas foi interrompido.", error);
            call.setKeepAlive(false);
            call.reject("O download das videoaulas foi interrompido.", error);
        } catch (Exception error) {
            Log.e(TAG, "Não foi possível preparar downloads offline.", error);
            call.setKeepAlive(false);
            call.reject(readableError(error), error);
        } finally {
            if (videoExecutor != null) videoExecutor.shutdownNow();
        }
    }

    private void submitVideoJob(
        ExecutorCompletionService<VideoDownloadResult> completion,
        VideoDownloadJob job,
        String language,
        String downloadId,
        int totalCount,
        long stageStartedAt,
        AtomicInteger downloadedCount,
        AtomicInteger failedCount,
        AtomicInteger aggregateProgress,
        AtomicIntegerArray videoProgress,
        ConcurrentHashMap<String, Object> outputLocks
    ) {
        completion.submit(() -> new VideoDownloadResult(job.index, downloadVideoJob(
            job,
            language,
            downloadId,
            totalCount,
            stageStartedAt,
            downloadedCount,
            failedCount,
            aggregateProgress,
            videoProgress,
            outputLocks
        )));
    }

    private JSObject downloadVideoJob(
        VideoDownloadJob job,
        String language,
        String downloadId,
        int totalCount,
        long stageStartedAt,
        AtomicInteger downloadedCount,
        AtomicInteger failedCount,
        AtomicInteger aggregateProgress,
        AtomicIntegerArray videoProgress,
        ConcurrentHashMap<String, Object> outputLocks
    ) {
        JSONObject video = job.video;
        String url = video == null ? "" : video.optString("url", "");
        String title = video == null ? "Videoaula" : video.optString("title", "Videoaula");
        long videoStartedAt = System.currentTimeMillis();
        if (job.error != null) {
            return recordVideoFailure(job, title, url, job.error, downloadId, totalCount, stageStartedAt,
                videoStartedAt, downloadedCount, failedCount, aggregateProgress, videoProgress);
        }
        if (!isSupportedMediaUrl(url)) {
            return recordVideoFailure(job, title, url, "Endereço de mídia não compatível.", downloadId,
                totalCount, stageStartedAt, videoStartedAt, downloadedCount, failedCount,
                aggregateProgress, videoProgress);
        }

        String relativeDirectory;
        File directory;
        try {
            relativeDirectory = getStorageRelativeDirectory(video.optJSONObject("location"), language);
            directory = getOfflineDirectory(relativeDirectory);
        } catch (Exception error) {
            return recordVideoFailure(job, title, url, readableError(error), downloadId, totalCount,
                stageStartedAt, videoStartedAt, downloadedCount, failedCount, aggregateProgress, videoProgress);
        }

        String outputPath = new File(directory, getVideoKey(url)).getAbsolutePath();
        Object outputLock;
        synchronized (outputLocks) {
            outputLock = outputLocks.get(outputPath);
            if (outputLock == null) {
                outputLock = new Object();
                outputLocks.put(outputPath, outputLock);
            }
        }
        synchronized (outputLock) {
            try {
                File existing = findOrMigrateOfflineVideo(directory, url);
                if (existing != null) {
                    reportVideoProgress(job.index, "saving", 90, 90, title, downloadId, totalCount,
                        stageStartedAt, videoStartedAt, downloadedCount, failedCount, aggregateProgress, videoProgress);
                    ensurePublicOfflineVideo(existing, relativeDirectory, url, percent ->
                        reportVideoProgress(job.index, "saving", 90 + percent / 10, 90 + percent / 10,
                            title, downloadId, totalCount, stageStartedAt, videoStartedAt, downloadedCount,
                            failedCount, aggregateProgress, videoProgress));
                    recordVideoComplete(job.index, title, downloadId, totalCount, stageStartedAt,
                        videoStartedAt, downloadedCount, failedCount, aggregateProgress, videoProgress);
                    return null;
                }

                reportVideoProgress(job.index, "downloading", 0, 0, title, downloadId, totalCount,
                    stageStartedAt, videoStartedAt, downloadedCount, failedCount, aggregateProgress, videoProgress);
                Exception downloadError = null;
                for (int attempt = 1; attempt <= MAX_DOWNLOAD_ATTEMPTS; attempt++) {
                    try {
                        int concurrentFragments = totalCount > 1
                            ? BULK_VIDEO_CONCURRENT_FRAGMENTS
                            : SINGLE_VIDEO_CONCURRENT_FRAGMENTS;
                        downloadVideo(directory, url, downloadId + "-" + job.index + "-" + attempt,
                            concurrentFragments, progress ->
                                reportVideoProgress(job.index, "downloading", progress * 9 / 10,
                                    progress * 9 / 10, title, downloadId, totalCount, stageStartedAt,
                                    videoStartedAt, downloadedCount, failedCount, aggregateProgress, videoProgress));
                        File savedVideo = findOfflineVideo(directory, url);
                        if (savedVideo == null) {
                            throw new IllegalStateException("O downloader terminou sem salvar um arquivo reproduzível.");
                        }
                        ensurePublicOfflineVideo(savedVideo, relativeDirectory, url, percent ->
                            reportVideoProgress(job.index, "saving", 90 + percent / 10,
                                90 + percent / 10, title, downloadId, totalCount, stageStartedAt,
                                videoStartedAt, downloadedCount, failedCount, aggregateProgress, videoProgress));
                        downloadError = null;
                        break;
                    } catch (Exception error) {
                        downloadError = error;
                        if (attempt < MAX_DOWNLOAD_ATTEMPTS) {
                            Log.w(TAG, "Tentativa " + attempt + " falhou para videoaula: " + title, error);
                        }
                    }
                }

                if (downloadError != null) {
                    Log.e(TAG, "Falha ao baixar videoaula: " + title, downloadError);
                    deleteOfflineVideoFiles(directory, url);
                    return recordVideoFailure(job, title, url, readableError(downloadError), downloadId,
                        totalCount, stageStartedAt, videoStartedAt, downloadedCount, failedCount,
                        aggregateProgress, videoProgress);
                }

                recordVideoComplete(job.index, title, downloadId, totalCount, stageStartedAt,
                    videoStartedAt, downloadedCount, failedCount, aggregateProgress, videoProgress);
                return null;
            } catch (Exception error) {
                Log.e(TAG, "Falha ao preparar videoaula: " + title, error);
                return recordVideoFailure(job, title, url, readableError(error), downloadId, totalCount,
                    stageStartedAt, videoStartedAt, downloadedCount, failedCount, aggregateProgress, videoProgress);
            }
        }
    }

    private JSObject recordVideoFailure(
        VideoDownloadJob job,
        String title,
        String url,
        String message,
        String downloadId,
        int totalCount,
        long stageStartedAt,
        long videoStartedAt,
        AtomicInteger downloadedCount,
        AtomicInteger failedCount,
        AtomicInteger aggregateProgress,
        AtomicIntegerArray videoProgress
    ) {
        failedCount.incrementAndGet();
        reportVideoProgress(job.index, "video-failed", 0, 100, title, downloadId, totalCount,
            stageStartedAt, videoStartedAt, downloadedCount, failedCount, aggregateProgress, videoProgress);
        return failedVideo(job.index, title, url, message);
    }

    private void recordVideoComplete(
        int index,
        String title,
        String downloadId,
        int totalCount,
        long stageStartedAt,
        long videoStartedAt,
        AtomicInteger downloadedCount,
        AtomicInteger failedCount,
        AtomicInteger aggregateProgress,
        AtomicIntegerArray videoProgress
    ) {
        downloadedCount.incrementAndGet();
        reportVideoProgress(index, "video-complete", 100, 100, title, downloadId, totalCount,
            stageStartedAt, videoStartedAt, downloadedCount, failedCount, aggregateProgress, videoProgress);
    }

    private void reportVideoProgress(
        int index,
        String status,
        int percent,
        int stagePercent,
        String title,
        String downloadId,
        int totalCount,
        long stageStartedAt,
        long videoStartedAt,
        AtomicInteger downloadedCount,
        AtomicInteger failedCount,
        AtomicInteger aggregateProgress,
        AtomicIntegerArray videoProgress
    ) {
        int boundedStagePercent = Math.max(0, Math.min(100, stagePercent));
        int previousPercent = videoProgress.getAndSet(index, boundedStagePercent);
        int totalProgress = aggregateProgress.addAndGet(boundedStagePercent - previousPercent);
        int overallPercent = Math.min(100, totalProgress / totalCount);
        notifyProgress(downloadId, status, index + 1, downloadedCount.get(), failedCount.get(),
            totalCount, title, percent, videoStartedAt, stageStartedAt, overallPercent);
    }

    private void downloadVideo(
        File directory,
        String url,
        String processId,
        int concurrentFragments,
        ProgressListener progressListener
    ) throws Exception {
        String outputPrefix = new File(directory, getVideoKey(url)).getAbsolutePath();
        YoutubeDLRequest request = new YoutubeDLRequest(url);
        request.addOption("--no-warnings");
        request.addOption("--no-playlist");
        request.addOption("--newline");
        request.addOption("--max-filesize", "5G");
        request.addOption("--concurrent-fragments", String.valueOf(concurrentFragments));
        request.addOption("--buffer-size", "2M");
        request.addOption("--socket-timeout", "30");
        request.addOption("--retries", "10");
        request.addOption("--fragment-retries", "20");
        request.addOption("--continue");
        request.addOption("--format", YOUTUBE_FORMAT);
        request.addOption("--merge-output-format", "mp4/webm");
        request.addOption("--output", outputPrefix + ".%(ext)s");
        request.addOption("--no-mtime");

        Function3<Float, Long, String, Unit> callback = new Function3<Float, Long, String, Unit>() {
            @Override
            public Unit invoke(Float percent, Long etaSeconds, String line) {
                if (percent != null && !Float.isNaN(percent)) {
                    progressListener.onProgress(Math.max(0, Math.min(100, Math.round(percent))));
                }
                return Unit.INSTANCE;
            }
        };
        YoutubeDL.getInstance().execute(request, processId, callback);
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
                String language = call.getString("language", "pt");
                for (int index = 0; index < videos.length(); index++) {
                    JSONObject video = videos.getJSONObject(index);
                    String url = video.optString("url", "");
                    String relativeDirectory = getStorageRelativeDirectory(video.optJSONObject("location"), language);
                    File directory = getOfflineDirectory(relativeDirectory);
                    File file = findOrMigrateOfflineVideo(directory, url);
                    if (file != null) {
                        ensurePublicOfflineVideo(file, relativeDirectory, url);
                        downloadedIndexes.put(index);
                    }
                }
                call.setKeepAlive(false);
                call.resolve(new JSObject().put("downloadedIndexes", downloadedIndexes));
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
                File file = findOrMigrateOfflineVideo(directory, url);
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

    private synchronized void ensureDownloaderInitialized() throws YoutubeDLException {
        if (downloaderInitialized) return;
        YoutubeDL.getInstance().init(getContext());
        FFmpeg.getInstance().init(getContext());
        downloaderInitialized = true;
    }

    private File getOfflineDirectory(String relativeDirectory) throws Exception {
        File root = getLegacyOfflineDirectory();
        File directory = new File(root, relativeDirectory);
        String rootPath = root.getCanonicalPath() + File.separator;
        if (!directory.getCanonicalPath().startsWith(rootPath)) {
            throw new IllegalArgumentException("O caminho do download está fora da biblioteca offline.");
        }
        if (!directory.isDirectory() && !directory.mkdirs()) {
            throw new IllegalStateException("Não foi possível criar o armazenamento offline.");
        }
        return directory;
    }

    private File getLegacyOfflineDirectory() throws Exception {
        File directory = new File(getContext().getFilesDir(), "offline-media");
        if (!directory.isDirectory() && !directory.mkdirs()) {
            throw new IllegalStateException("Não foi possível criar o armazenamento offline.");
        }
        return directory;
    }

    private File findOfflineVideo(File directory, String url) {
        if (!isSupportedMediaUrl(url)) return null;
        String prefix = getVideoKey(url);
        for (String extension : MEDIA_EXTENSIONS) {
            File file = new File(directory, prefix + extension);
            if (file.isFile() && file.length() > 0) return file;
        }
        return null;
    }

    private File findOrMigrateOfflineVideo(File directory, String url) throws Exception {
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
        return null;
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
        if (publicOfflineVideoExists(relativeDirectory, url)) return;
        publishOfflineVideo(source, relativeDirectory, progressListener);
    }

    private boolean publicOfflineVideoExists(String relativeDirectory, String url) throws Exception {
        String relativePath = getPublicRelativePath(relativeDirectory);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            for (String extension : MEDIA_EXTENSIONS) {
                File file = new File(getLegacyPublicDirectory(relativeDirectory), getVideoKey(url) + extension);
                if (file.isFile() && file.length() > 0) return true;
            }
            return false;
        }

        Uri collection = MediaStore.Files.getContentUri("external");
        String selection = MediaStore.MediaColumns.DISPLAY_NAME + "=? AND "
            + MediaStore.MediaColumns.RELATIVE_PATH + "=?";
        for (String extension : MEDIA_EXTENSIONS) {
            String[] selectionArgs = { getVideoKey(url) + extension, relativePath };
            try (Cursor cursor = getContext().getContentResolver().query(
                collection,
                new String[] { MediaStore.MediaColumns.SIZE },
                selection,
                selectionArgs,
                null
            )) {
                if (cursor != null && cursor.moveToFirst()
                    && cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE)) > 0) {
                    return true;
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
            for (String extension : MEDIA_EXTENSIONS) {
                String selection = MediaStore.MediaColumns.DISPLAY_NAME + "=? AND "
                    + MediaStore.MediaColumns.RELATIVE_PATH + "=?";
                String[] selectionArgs = { getVideoKey(url) + extension, publicRelativePath };
                try (Cursor cursor = getContext().getContentResolver().query(
                    collection, new String[] { MediaStore.MediaColumns._ID }, selection, selectionArgs, null
                )) {
                    if (cursor == null) continue;
                    while (cursor.moveToNext()) {
                        Uri item = Uri.withAppendedPath(collection,
                            String.valueOf(cursor.getLong(cursor.getColumnIndexOrThrow(MediaStore.MediaColumns._ID))));
                        deleted += getContext().getContentResolver().delete(item, null, null);
                    }
                }
            }
            return deleted;
        }

        for (String extension : MEDIA_EXTENSIONS) {
            File publicFile = new File(getLegacyPublicDirectory(relativeDirectory), getVideoKey(url) + extension);
            if (publicFile.isFile() && publicFile.delete()) deleted++;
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
        File documents = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS);
        File root = new File(documents, "Universidade Livre").getCanonicalFile();
        File directory = new File(root, sanitizeRelativeDirectory(relativeDirectory)).getCanonicalFile();
        if (!directory.getPath().startsWith(root.getPath() + File.separator)) {
            throw new IllegalArgumentException("O caminho do download está fora da biblioteca.");
        }
        if (!directory.isDirectory() && !directory.mkdirs()) {
            throw new IllegalStateException("Não foi possível criar a pasta pública dos downloads.");
        }
        return directory;
    }

    private void publishOfflineVideo(
        File source,
        String relativeDirectory,
        ProgressListener progressListener
    ) throws Exception {
        String filename = source.getName();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            File target = new File(getLegacyPublicDirectory(relativeDirectory), filename);
            copyFile(source, target, progressListener);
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
        try (InputStream input = new FileInputStream(source);
             OutputStream output = getContext().getContentResolver().openOutputStream(item, "w")) {
            if (output == null) throw new IllegalStateException("Não foi possível gravar o vídeo na pasta pública.");
            copyStream(input, output, source.length(), progressListener);
            ContentValues completed = new ContentValues();
            completed.put(MediaStore.MediaColumns.IS_PENDING, 0);
            getContext().getContentResolver().update(item, completed, null, null);
        } catch (Exception error) {
            getContext().getContentResolver().delete(item, null, null);
            throw error;
        }
    }

    private void copyFile(File source, File target) throws Exception {
        copyFile(source, target, null);
    }

    private void copyFile(File source, File target, ProgressListener progressListener) throws Exception {
        if (source.getCanonicalPath().equals(target.getCanonicalPath())) return;
        File parent = target.getParentFile();
        if (parent != null && !parent.isDirectory() && !parent.mkdirs()) {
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
        notifyListeners("downloadProgress", progress);
    }

    private Integer estimateRemainingSeconds(int completedCount, int totalCount, long startedAt) {
        if (completedCount <= 0 || completedCount >= totalCount) return null;
        double averageSeconds = (System.currentTimeMillis() - startedAt) / 1000.0 / completedCount;
        return (int) Math.ceil(averageSeconds * (totalCount - completedCount));
    }

    private JSObject failedVideo(int index, String title, String url, String message) {
        return new JSObject()
            .put("index", index)
            .put("title", title)
            .put("url", url)
            .put("error", message);
    }

    private boolean isSupportedMediaUrl(String value) {
        if (!isHttpsUrl(value)) return false;
        Uri uri = Uri.parse(value);
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        if (host.startsWith("www.")) host = host.substring(4);
        if (Arrays.asList("youtu.be", "youtube.com", "m.youtube.com", "youtube-nocookie.com").contains(host)) {
            return true;
        }

        String path = uri.getPath();
        if (path == null) return false;
        String lowerPath = path.toLowerCase(Locale.ROOT);
        return MEDIA_EXTENSIONS.stream().anyMatch(lowerPath::endsWith);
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
