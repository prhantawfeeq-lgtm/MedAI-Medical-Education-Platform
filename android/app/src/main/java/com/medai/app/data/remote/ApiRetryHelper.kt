package com.medai.app.data.remote

import kotlinx.coroutines.delay
import retrofit2.HttpException
import java.io.IOException
import kotlin.math.min
import kotlin.math.pow
import kotlin.random.Random

/**
 * Shared resilient retry utility for MedAI Retrofit endpoints.
 * Handles transient HTTP 429 (rate limit), 502/503/504 (service unavailable), and IOExceptions
 * using exponential backoff with jitter.
 */
object ApiRetryHelper {

    fun isRetryableError(err: Throwable): Boolean {
        return when (err) {
            is HttpException -> err.code() in setOf(429, 502, 503, 504)
            is IOException -> true
            else -> false
        }
    }

    fun computeDelayMs(attemptIndex: Int, baseDelayMs: Long = 900L): Long {
        val exp = (baseDelayMs * 2.0.pow(attemptIndex.toDouble())).toLong()
        val jitter = Random.nextLong(100L, 350L)
        return min(exp + jitter, 8000L)
    }

    suspend fun <T> executeWithRetry(
        maxRetries: Int = 2,
        baseDelayMs: Long = 900L,
        onRetry: ((attempt: Int, maxAttempts: Int, statusCode: Int) -> Unit)? = null,
        block: suspend () -> T
    ): T {
        var lastError: Throwable? = null
        for (attempt in 0..maxRetries) {
            try {
                if (attempt > 0 && lastError != null) {
                    val statusCode = (lastError as? HttpException)?.code() ?: 503
                    onRetry?.invoke(attempt, maxRetries, statusCode)
                    delay(computeDelayMs(attempt - 1, baseDelayMs))
                }
                return block()
            } catch (err: Throwable) {
                lastError = err
                if (!isRetryableError(err) || attempt == maxRetries) {
                    throw err
                }
            }
        }
        throw lastError ?: IllegalStateException("Retry loop terminated unexpectedly")
    }

    fun mapArabicError(err: Throwable): Pair<Int, String> {
        return when (err) {
            is HttpException -> when (err.code()) {
                429 -> 429 to "تم تجاوز حد الطلبات المؤقت (429). تم الاحتفاظ ببياناتك — يمكنك إعادة المحاولة بعد لحظات."
                503 -> 503 to "الخدمة مشغولة أو غير متاحة مؤقتاً (503). تم الاحتفاظ ببياناتك — يمكنك الضغط على \"إعادة المحاولة\"."
                403 -> 403 to "تعذر التحقق من صلاحية الوصول إلى الخادم."
                400 -> 400 to "يرجى مراجعة المدخلات المطلوبة والمحاولة مرة أخرى."
                else -> err.code() to "تعذر إتمام الطلب (${err.code()}). يرجى المحاولة مرة أخرى."
            }
            is IOException -> 503 to "تعذر الاتصال بالخادم. تأكد من اتصال الإنترنت ثم اضغط \"إعادة المحاولة\"."
            else -> 500 to "حدث خطأ غير متوقع. تم الاحتفاظ ببياناتك."
        }
    }
}
