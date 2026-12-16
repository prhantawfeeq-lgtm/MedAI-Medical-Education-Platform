package com.medai.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection

val MedAiNavy = Color(0xFF0A1F44)
val MedAiNavySoft = Color(0xFF132F63)
val MedAiCyan = Color(0xFF06B6D4)
val MedAiCyanDeep = Color(0xFF0E7490)
val MedAiCyanSurface = Color(0xFFECFEFF)
val MedAiBackground = Color(0xFFF8FAFC)
val MedAiWhite = Color(0xFFFFFFFF)
val MedAiBorder = Color(0xFFE2E8F0)

private val MedAiColorScheme = lightColorScheme(
    primary = MedAiNavy,
    onPrimary = MedAiWhite,
    secondary = MedAiCyanDeep,
    onSecondary = MedAiWhite,
    tertiary = MedAiCyan,
    background = MedAiBackground,
    onBackground = MedAiNavy,
    surface = MedAiWhite,
    onSurface = MedAiNavy,
    surfaceVariant = MedAiCyanSurface,
    outline = MedAiBorder
)

@Composable
fun MedAiTheme(content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
        MaterialTheme(
            colorScheme = MedAiColorScheme,
            content = content
        )
    }
}
