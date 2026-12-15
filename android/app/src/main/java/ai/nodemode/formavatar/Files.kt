package ai.nodemode.formavatar

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.security.KeyStore
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

object Files {
    private const val NAME_MAX = 120
    private const val SIZE_CAP = 1L shl 30
    private val unsafe = Regex("[^A-Za-z0-9 ._()-]")
    val OPENED = setOf("fav", "clm", "fvd", "psd", "wav")
    private val ENDINGS = mapOf(
        "application/x-formavatar" to "fav",
        "audio/wav" to "wav",
        "audio/x-wav" to "wav",
        "audio/vnd.wave" to "wav",
        "image/vnd.adobe.photoshop" to "psd",
    )

    fun home(context: Context): File = File(context.filesDir, "FormAvatar").canonicalFile.apply { mkdirs() }

    fun inside(context: Context, path: String): File? {
        val file = runCatching { File(path).canonicalFile }.getOrNull() ?: return null
        val root = home(context)
        return file.takeIf { (it.isFile || it.isDirectory) && it.path.startsWith(root.path + File.separator) }
    }

    fun displayName(context: Context, uri: Uri): String? = runCatching {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) cursor.getString(0) else null
        }
    }.getOrNull() ?: uri.lastPathSegment?.substringAfterLast('/')

    fun bringIn(context: Context, uri: Uri, mime: String?): File? = runCatching {
        if (uri.scheme != "content") return null
        val given = displayName(context, uri)?.let { unsafe.replace(it, "_").trim('.', ' ') }.orEmpty()
        val typed = given.substringAfterLast('.', "").lowercase()
        val ending = if (typed in OPENED) typed else ENDINGS[mime?.lowercase()] ?: return null
        val stem = given.ifEmpty { "Character.$ending" }.take(NAME_MAX)
        val name = if (stem.lowercase().endsWith(".$ending")) stem else "$stem.$ending"
        val inbox = File(home(context), "Inbox").apply { mkdirs() }
        var target = File(inbox, name)
        var n = 2
        while (target.exists()) target = File(inbox, "${name.removeSuffix(".$ending")} ($n).$ending").also { n++ }
        val copied = context.contentResolver.openInputStream(uri)?.use { input ->
            FileOutputStream(target).use { out ->
                val buffer = ByteArray(1 shl 16)
                var total = 0L
                while (true) {
                    val n = input.read(buffer)
                    if (n < 0) break
                    total += n
                    if (total > SIZE_CAP) return@use false
                    out.write(buffer, 0, n)
                }
                true
            }
        }
        if (copied != true) {
            target.delete()
            return null
        }
        target
    }.getOrNull()

    fun copyOut(context: Context, file: File, uri: Uri): Boolean = runCatching {
        context.contentResolver.openOutputStream(uri, "wt")?.use { out -> FileInputStream(file).use { it.copyTo(out) } } != null
    }.getOrDefault(false)
}

object Secrets {
    private const val STORE = "AndroidKeyStore"
    private const val ALIAS = "formavatar-provider-keys"
    private const val WRAPPED = "provider-keys.wrapped"
    private const val TAG_BITS = 128

    private fun wrapping(): SecretKey {
        val store = KeyStore.getInstance(STORE).apply { load(null) }
        (store.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        val maker = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE)
        maker.init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build())
        return maker.generateKey()
    }

    fun key(context: Context): String {
        val file = File(Files.home(context), WRAPPED)
        if (file.exists()) {
            val held = file.readBytes()
            val store = KeyStore.getInstance(STORE).apply { load(null) }
            val wrap = (store.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry)?.secretKey
                ?: error("the Android Keystore no longer holds the key that opens the provider keys; the saved provider keys were left as they are")
            val opened = runCatching {
                require(held.size > 12)
                Cipher.getInstance("AES/GCM/NoPadding").run {
                    init(Cipher.DECRYPT_MODE, wrap, GCMParameterSpec(TAG_BITS, held, 0, 12))
                    doFinal(held, 12, held.size - 12)
                }
            }.getOrNull()
            check(opened != null && opened.size == 32) { "the key that opens the provider keys could not be unwrapped; the saved provider keys were left as they are" }
            return opened.joinToString("") { "%02x".format(it) }
        }
        val wrap = wrapping()
        val fresh = ByteArray(32).also { SecureRandom().nextBytes(it) }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, wrap) }
        val sealed = cipher.iv + cipher.doFinal(fresh)
        val part = File(file.path + ".part")
        part.writeBytes(sealed)
        part.setReadable(false, false)
        part.setReadable(true, true)
        part.renameTo(file)
        return fresh.joinToString("") { "%02x".format(it) }
    }
}
