package com.medai.app

import androidx.compose.ui.unit.LayoutDirection
import com.medai.app.i18n.MedAiLocalization
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class EntitlementAndLocaleUnitTest {

    @Test
    fun `layout direction switches cleanly between RTL for Arabic and LTR for global languages`() {
        assertEquals(LayoutDirection.Rtl, MedAiLocalization.layoutDirectionFor("ar"))
        assertEquals(LayoutDirection.Ltr, MedAiLocalization.layoutDirectionFor("en"))
        assertEquals(LayoutDirection.Ltr, MedAiLocalization.layoutDirectionFor("fr"))
        assertEquals(LayoutDirection.Ltr, MedAiLocalization.layoutDirectionFor("de"))
        assertEquals(LayoutDirection.Ltr, MedAiLocalization.layoutDirectionFor("es"))
        assertEquals(LayoutDirection.Ltr, MedAiLocalization.layoutDirectionFor("zh"))
    }

    @Test
    fun `localized string bundles exist and stay non-empty across all 6 core languages`() {
        val codes = listOf("ar", "en", "fr", "de", "es", "zh")
        assertEquals(codes.toSet(), MedAiLocalization.defaultLanguages.map { it.code }.toSet())

        for (code in codes) {
            val bundle = MedAiLocalization.stringsFor(code)
            assertTrue("Missing navHome for $code", bundle.navHome.isNotBlank())
            assertTrue("Missing heroTitle for $code", bundle.heroTitle.isNotBlank())
            assertTrue("Missing yemenFreeTitle for $code", bundle.yemenFreeTitle.isNotBlank())
            assertTrue("Missing dailyQuotaLabel for $code", bundle.dailyQuotaLabel.isNotBlank())
        }
    }
}
