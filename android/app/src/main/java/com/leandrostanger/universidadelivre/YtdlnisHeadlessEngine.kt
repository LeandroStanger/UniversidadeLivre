package com.leandrostanger.universidadelivre

import android.content.Context
import com.deniscerri.ytdl.core.models.YTDLRequest
import java.io.BufferedReader
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStreamReader
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream

class YtdlnisHeadlessEngine(context: Context) {
    fun interface ProgressListener {
        fun onProgress(percent: Int)
    }

    private val appContext = context.applicationContext
    private val activeProcesses = ConcurrentHashMap.newKeySet<Process>()

    @Volatile
    private var initialized = false

    @Synchronized
    @Throws(IOException::class)
    fun initialize() {
        if (initialized) return

        val nativeDirectory = File(appContext.applicationInfo.nativeLibraryDir)
        val runtimeRoot = File(appContext.noBackupFilesDir, "ytdlnis")
        val pythonRoot = extractPackage(nativeDirectory, "libpython.zip.so", File(runtimeRoot, "packages/python"))
        val ffmpegRoot = extractPackage(nativeDirectory, "libffmpeg.zip.so", File(runtimeRoot, "packages/ffmpeg"))

        val python = requiredNativeFile(nativeDirectory, "libpython.so")
        val ffmpeg = requiredNativeFile(nativeDirectory, "libffmpeg.so")
        val ytdlp = copyBundledFile(
            "ytdlnis/runtime/yt-dlp.pyz",
            File(runtimeRoot, "yt-dlp.pyz"),
            YTDLP_SHA256
        )
        val plugins = File(appContext.filesDir, "yt_dlp_plugins")
        copyAssetDirectory("ytdlnis/runtime/plugins", plugins)

        if (!File(pythonRoot, "usr/lib").isDirectory || !File(ffmpegRoot, "usr/lib").isDirectory) {
            throw IOException("O runtime Android do YTDLnis está incompleto.")
        }
        runtimeEnvironment = createEnvironment(nativeDirectory, pythonRoot, ffmpegRoot, runtimeRoot)
        pythonExecutable = python
        ffmpegExecutable = ffmpeg
        ytdlpExecutable = ytdlp
        pluginDirectory = plugins
        quickJsExecutable = File(nativeDirectory, "libqjs.so").takeIf { it.isFile }
        initialized = true
    }

    @Throws(IOException::class, InterruptedException::class)
    fun download(url: String, outputTemplate: String, listener: ProgressListener) {
        initialize()

        val request = YTDLRequest(url)
            .addOption("--newline")
            .addOption("--no-colors")
            .addOption("--no-playlist")
            .addOption("--no-warnings")
            .addOption("--no-cache-dir")
            .addOption("--extractor-args", "youtube:player_client=web_embedded")
            .addOption("--max-filesize", "5G")
            .addOption("--concurrent-fragments", "4")
            .addOption("--buffer-size", "4M")
            .addOption("--extractor-retries", "5")
            .addOption("--retries", "10")
            .addOption("--fragment-retries", "20")
            .addOption("--retry-sleep", "extractor:exp=2:10")
            .addOption("--retry-sleep", "fragment:exp=1:10")
            .addOption("--retry-sleep", "http:exp=1:30")
            .addOption("--continue")
            .addOption("--socket-timeout", "60")
            .addOption("--ffmpeg-location", ffmpegExecutable.absolutePath)
            .addOption("--plugin-dirs", pluginDirectory.absolutePath)
            .addOption(
                "--format",
                "bestvideo[height<=1080][ext=mp4][vcodec^=avc1]+bestaudio[ext=m4a]"
                    + "/best[height<=1080][ext=mp4][vcodec^=avc1]"
                    + "/bestvideo[height<=1080][ext=webm]+bestaudio[ext=webm]"
                    + "/best[height<=1080][ext=webm]"
            )
            .addOption("--merge-output-format", "mp4/webm")
            .addOption("--no-mtime")
            .addOption("-o", outputTemplate)
        quickJsExecutable?.let {
            request.addOption("--js-runtimes", "quickjs:${it.absolutePath}")
        }

        val command = ArrayList<String>()
        command.add(pythonExecutable.absolutePath)
        command.add(ytdlpExecutable.absolutePath)
        command.addAll(request.buildCommand())

        val process = ProcessBuilder(command)
            .redirectErrorStream(true)
            .apply { environment().putAll(runtimeEnvironment) }
            .start()
        activeProcesses.add(process)

        val outputTail = StringBuilder()
        val progressPattern = Regex("^\\[download\\]\\s+([0-9]+(?:\\.[0-9]+)?)%")
        var lastPercent = -1
        try {
            BufferedReader(InputStreamReader(process.inputStream)).use { reader ->
                var line = reader.readLine()
                while (line != null) {
                    val match = progressPattern.find(line)
                    val percent = match?.groupValues?.getOrNull(1)?.toDoubleOrNull()?.toInt()
                    if (percent != null) {
                        val boundedPercent = percent.coerceIn(0, 100)
                        if (boundedPercent != lastPercent) {
                            listener.onProgress(boundedPercent)
                            lastPercent = boundedPercent
                        }
                    }
                    appendTail(outputTail, line)
                    line = reader.readLine()
                }
            }
            val exitCode = process.waitFor()
            if (exitCode != 0) {
                val detail = outputTail.toString().trim()
                throw IOException(
                    if (detail.isEmpty()) "YTDLnis encerrou o download com código $exitCode."
                    else "YTDLnis não conseguiu baixar o vídeo: $detail"
                )
            }
        } catch (error: InterruptedException) {
            process.destroy()
            Thread.currentThread().interrupt()
            throw error
        } catch (error: IOException) {
            process.destroy()
            throw error
        } finally {
            activeProcesses.remove(process)
        }
    }

    @Throws(IOException::class, InterruptedException::class)
    fun downloadSubtitle(url: String, outputTemplate: String, language: String) {
        initialize()

        val request = YTDLRequest(url)
            .addOption("--newline")
            .addOption("--no-colors")
            .addOption("--no-playlist")
            .addOption("--no-warnings")
            .addOption("--no-cache-dir")
            .addOption("--extractor-args", "youtube:player_client=web_embedded")
            .addOption("--extractor-retries", "5")
            .addOption("--retry-sleep", "extractor:exp=2:10")
            .addOption("--skip-download")
            .addOption("--write-subs")
            .addOption("--write-auto-subs")
            .addOption("--sub-langs", "$language,$language-.*")
            .addOption("--sub-format", "vtt/best")
            .addOption("--convert-subs", "vtt")
            .addOption("--socket-timeout", "60")
            .addOption("--plugin-dirs", pluginDirectory.absolutePath)
            .addOption("-o", outputTemplate)
        quickJsExecutable?.let {
            request.addOption("--js-runtimes", "quickjs:${it.absolutePath}")
        }

        val command = ArrayList<String>()
        command.add(pythonExecutable.absolutePath)
        command.add(ytdlpExecutable.absolutePath)
        command.addAll(request.buildCommand())

        val process = ProcessBuilder(command)
            .redirectErrorStream(true)
            .apply { environment().putAll(runtimeEnvironment) }
            .start()
        activeProcesses.add(process)

        val outputTail = StringBuilder()
        try {
            BufferedReader(InputStreamReader(process.inputStream)).use { reader ->
                var line = reader.readLine()
                while (line != null) {
                    appendTail(outputTail, line)
                    line = reader.readLine()
                }
            }
            val exitCode = process.waitFor()
            if (exitCode != 0) {
                val detail = outputTail.toString().trim()
                throw IOException(
                    if (detail.isEmpty()) "YTDLnis encerrou o download da legenda com código $exitCode."
                    else "YTDLnis não conseguiu baixar a legenda: $detail"
                )
            }
        } catch (error: InterruptedException) {
            process.destroy()
            Thread.currentThread().interrupt()
            throw error
        } catch (error: IOException) {
            process.destroy()
            throw error
        } finally {
            activeProcesses.remove(process)
        }
    }

    fun cancel() {
        activeProcesses.forEach(Process::destroy)
    }

    private lateinit var pythonExecutable: File
    private lateinit var ffmpegExecutable: File
    private lateinit var ytdlpExecutable: File
    private lateinit var pluginDirectory: File
    private var quickJsExecutable: File? = null
    private var runtimeEnvironment: Map<String, String> = emptyMap()

    @Throws(IOException::class)
    private fun extractPackage(nativeDirectory: File, archiveName: String, target: File): File {
        val archive = requiredNativeFile(nativeDirectory, archiveName)
        val marker = File(target, ".runtime-version")
        val markerValue = "$RUNTIME_VERSION:${archive.length()}"
        if (marker.isFile && marker.readText() == markerValue) return target

        if (target.exists() && !target.deleteRecursively()) {
            throw IOException("Não foi possível substituir o pacote Android do YTDLnis.")
        }
        if (!target.mkdirs() && !target.isDirectory) {
            throw IOException("Não foi possível preparar o runtime Android do YTDLnis.")
        }

        val root = target.canonicalFile
        ZipInputStream(FileInputStream(archive)).use { zip ->
            var entry: ZipEntry? = zip.nextEntry
            while (entry != null) {
                val output = File(target, entry.name)
                if (output.canonicalPath != root.path
                    && !output.canonicalPath.startsWith(root.path + File.separator)) {
                    throw IOException("O pacote YTDLnis contém um caminho inválido.")
                }
                if (entry.isDirectory) {
                    if (!output.isDirectory && !output.mkdirs()) {
                        throw IOException("Não foi possível criar um diretório do runtime YTDLnis.")
                    }
                } else {
                    val parent = output.parentFile
                    if (parent != null && !parent.isDirectory && !parent.mkdirs()) {
                        throw IOException("Não foi possível criar um diretório do runtime YTDLnis.")
                    }
                    FileOutputStream(output).use { destination ->
                        zip.copyTo(destination)
                    }
                }
                zip.closeEntry()
                entry = zip.nextEntry
            }
        }

        marker.writeText(markerValue)
        return target
    }

    private fun createEnvironment(
        nativeDirectory: File,
        pythonRoot: File,
        ffmpegRoot: File,
        runtimeRoot: File
    ): Map<String, String> {
        val pythonHome = File(pythonRoot, "usr").absolutePath
        val ldPaths = listOf(
            File(pythonRoot, "usr/lib"),
            File(ffmpegRoot, "usr/lib"),
            nativeDirectory
        ).filter { it.isDirectory || it == nativeDirectory }
            .map { it.absolutePath }

        val environment = HashMap<String, String>()
        environment["LD_LIBRARY_PATH"] = ldPaths.joinToString(File.pathSeparator)
        environment["PATH"] = listOf(nativeDirectory.absolutePath, "/system/bin", "/system/xbin")
            .joinToString(File.pathSeparator)
        environment["PYTHONHOME"] = pythonHome
        environment["HOME"] = pythonHome
        environment["TMPDIR"] = appContext.cacheDir.absolutePath
        environment["TERM"] = "xterm-256color"

        listOf(
            File(pythonRoot, "usr/etc/tls/cert.pem"),
            File(ffmpegRoot, "usr/etc/tls/cert.pem")
        ).firstOrNull { it.isFile }?.let {
            environment["SSL_CERT_FILE"] = it.absolutePath
        }
        File(runtimeRoot, "tmp").apply {
            if (!isDirectory && !mkdirs()) throw IOException("Não foi possível preparar os arquivos temporários do YTDLnis.")
        }.let {
            environment["TMPDIR"] = it.absolutePath
        }
        return environment
    }

    @Throws(IOException::class)
    private fun copyBundledFile(assetPath: String, destination: File, expectedSha256: String): File {
        if (!destination.isFile || sha256(destination) != expectedSha256) {
            val parent = destination.parentFile
            if (parent != null && !parent.isDirectory && !parent.mkdirs()) {
                throw IOException("Não foi possível preparar o motor YTDLnis.")
            }
            appContext.assets.open(assetPath).use { input ->
                FileOutputStream(destination).use { output -> input.copyTo(output) }
            }
        }
        if (sha256(destination) != expectedSha256) {
            throw IOException("O payload do motor YTDLnis está corrompido.")
        }
        return destination
    }

    @Throws(IOException::class)
    private fun copyAssetDirectory(assetPath: String, destination: File) {
        val entries = appContext.assets.list(assetPath)
            ?: throw IOException("Não foi possível ler os plugins do YTDLnis.")
        if (entries.isEmpty()) {
            if (!destination.parentFile?.isDirectory.orFalse() && !destination.parentFile?.mkdirs().orFalse()) {
                throw IOException("Não foi possível preparar os plugins do YTDLnis.")
            }
            appContext.assets.open(assetPath).use { input ->
                FileOutputStream(destination).use { output -> input.copyTo(output) }
            }
            return
        }

        if (!destination.isDirectory && !destination.mkdirs()) {
            throw IOException("Não foi possível preparar os plugins do YTDLnis.")
        }
        entries.forEach { entry ->
            copyAssetDirectory("$assetPath/$entry", File(destination, entry))
        }
    }

    private fun Boolean?.orFalse(): Boolean = this ?: false

    @Throws(IOException::class)
    private fun requiredNativeFile(directory: File, name: String): File {
        val file = File(directory, name)
        if (!file.isFile) throw IOException("O arquivo interno do YTDLnis não está disponível: $name")
        return file
    }

    private fun sha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        file.inputStream().use { input ->
            val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
            var count = input.read(buffer)
            while (count != -1) {
                digest.update(buffer, 0, count)
                count = input.read(buffer)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    private fun appendTail(output: StringBuilder, line: String) {
        if (output.isNotEmpty()) output.append('\n')
        output.append(line)
        if (output.length > MAX_ERROR_OUTPUT) {
            output.delete(0, output.length - MAX_ERROR_OUTPUT)
        }
    }

    private companion object {
        const val RUNTIME_VERSION = "1.9.2"
        const val MAX_ERROR_OUTPUT = 12000
        const val YTDLP_SHA256 = "72dc239eb5d7706361f166198753981d5353ef2d44672d0a5034a57ce595b26d"
    }
}
