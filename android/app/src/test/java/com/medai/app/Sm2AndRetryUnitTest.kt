package com.medai.app

import com.medai.app.data.remote.ApiRetryHelper
import com.medai.app.util.Sm2Scheduler
import com.medai.app.util.Sm2State
import kotlinx.coroutines.runBlocking
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import java.io.IOException

class Sm2AndRetryUnitTest {

    private fun httpError(code: Int): HttpException {
        val body = """{"error":"transient"}""".toResponseBody("application/json".toMediaType())
        return HttpException(Response.error<Any>(code, body))
    }

    @Test
    fun `sm2 scheduler increases intervals on good and easy and resets on hard`() {
        val now = 1_700_000_000_000L

        val step1 = Sm2Scheduler.calculateNext(Sm2State(), quality = "good", nowMs = now)
        assertEquals(1, step1.repetitions)
        assertEquals(1, step1.intervalDays)
        assertFalse(step1.mastered)

        val step2 = Sm2Scheduler.calculateNext(
            Sm2State(step1.easeFactor, step1.intervalDays, step1.repetitions),
            quality = "good",
            nowMs = now
        )
        assertEquals(2, step2.repetitions)
        assertTrue(step2.intervalDays >= 2)

        val step3 = Sm2Scheduler.calculateNext(
            Sm2State(step2.easeFactor, step2.intervalDays, step2.repetitions),
            quality = "easy",
            nowMs = now
        )
        assertEquals(3, step3.repetitions)
        assertTrue(step3.intervalDays >= 7)
        assertTrue(step3.mastered)

        val reset = Sm2Scheduler.calculateNext(
            Sm2State(step3.easeFactor, step3.intervalDays, step3.repetitions),
            quality = "hard",
            nowMs = now
        )
        assertEquals(0, reset.repetitions)
        assertEquals(1, reset.intervalDays)
        assertFalse(reset.mastered)
    }

    @Test
    fun `retry helper classifies 429 503 and IO errors as retryable`() {
        assertTrue(ApiRetryHelper.isRetryableError(httpError(429)))
        assertTrue(ApiRetryHelper.isRetryableError(httpError(503)))
        assertTrue(ApiRetryHelper.isRetryableError(IOException("timeout")))
        assertFalse(ApiRetryHelper.isRetryableError(httpError(400)))
    }

    @Test
    fun `retry helper retries transient failures and maps Arabic error messages`() = runBlocking {
        var calls = 0
        val retryCodes = mutableListOf<Int>()

        val result = ApiRetryHelper.executeWithRetry(
            maxRetries = 2,
            baseDelayMs = 1L,
            onRetry = { _, _, code -> retryCodes.add(code) }
        ) {
            calls += 1
            if (calls == 1) throw httpError(429)
            if (calls == 2) throw httpError(503)
            "success"
        }

        assertEquals("success", result)
        assertEquals(3, calls)
        assertEquals(listOf(429, 503), retryCodes)

        val (code429, msg429) = ApiRetryHelper.mapArabicError(httpError(429))
        assertEquals(429, code429)
        assertTrue(msg429.contains("429"))

        val (code503, msg503) = ApiRetryHelper.mapArabicError(httpError(503))
        assertEquals(503, code503)
        assertTrue(msg503.contains("503"))
    }
}
