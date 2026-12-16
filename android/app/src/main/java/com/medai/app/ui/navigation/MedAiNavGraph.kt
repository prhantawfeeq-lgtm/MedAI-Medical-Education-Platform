package com.medai.app.ui.navigation

import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.CreditCard
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.Psychology
import androidx.compose.material.icons.filled.School
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.medai.app.i18n.MedAiLocalization
import com.medai.app.ui.screens.AdminCatalogScreen
import com.medai.app.ui.screens.FlashcardsScreen
import com.medai.app.ui.screens.HomeScreen
import com.medai.app.ui.screens.ImageAnalyzerScreen
import com.medai.app.ui.screens.LanguageSettingsScreen
import com.medai.app.ui.screens.McqGeneratorScreen
import com.medai.app.ui.screens.OfflineStudyScreen
import com.medai.app.ui.screens.PdfReaderScreen
import com.medai.app.ui.screens.SmartMemoryScreen
import com.medai.app.ui.screens.SubscriptionScreen
import com.medai.app.ui.screens.SummarizerScreen
import com.medai.app.ui.screens.TutorScreen
import com.medai.app.ui.screens.VoiceLearningScreen
import com.medai.app.ui.theme.MedAiBackground
import com.medai.app.ui.theme.MedAiNavy
import com.medai.app.ui.theme.MedAiWhite
import com.medai.app.ui.viewmodel.LanguageAndSubscriptionViewModel

sealed class MedAiRoute(val route: String, val titleAr: String) {
    data object Home : MedAiRoute("home", "MedAI")
    data object Tutor : MedAiRoute("tutor", "المعلم الطبي الذكي")
    data object PdfReader : MedAiRoute("pdf", "قارئ محاضرات PDF")
    data object ImageAnalyzer : MedAiRoute("image", "محلل الصور الطبية")
    data object McqGenerator : MedAiRoute("mcq", "مولّد أسئلة MCQ")
    data object Summarizer : MedAiRoute("summarizer", "ملخّص المحاضرات")
    data object Flashcards : MedAiRoute("flashcards", "البطاقات التعليمية")
    data object VoiceLearning : MedAiRoute("voice", "التعلّم الصوتي")
    data object SmartMemory : MedAiRoute("smart_memory", "الذاكرة الذكية")
    data object OfflineVault : MedAiRoute("offline", "الدراسة دون إنترنت")
    data object Subscription : MedAiRoute("subscription", "الباقات والوصول المجاني")
    data object LanguageSettings : MedAiRoute("languages", "اللغات العالمية")
    data object AdminCatalog : MedAiRoute("admin", "الإدارة المركزية")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MedAiNavGraph(
    initialRoute: String? = null,
    openedNotificationId: String? = null,
    expansionViewModel: LanguageAndSubscriptionViewModel = hiltViewModel()
) {
    val navController = rememberNavController()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: MedAiRoute.Home.route
    val expansionState by expansionViewModel.uiState.collectAsState()
    val strings = MedAiLocalization.stringsFor(expansionState.uiLanguage)
    val layoutDirection = MedAiLocalization.layoutDirectionFor(expansionState.uiLanguage)

    val screenTitle = when (currentRoute) {
        MedAiRoute.Tutor.route -> strings.navTutor
        MedAiRoute.PdfReader.route -> MedAiRoute.PdfReader.titleAr
        MedAiRoute.ImageAnalyzer.route -> MedAiRoute.ImageAnalyzer.titleAr
        MedAiRoute.McqGenerator.route -> MedAiRoute.McqGenerator.titleAr
        MedAiRoute.Summarizer.route -> MedAiRoute.Summarizer.titleAr
        MedAiRoute.Flashcards.route -> strings.navFlashcards
        MedAiRoute.VoiceLearning.route -> MedAiRoute.VoiceLearning.titleAr
        MedAiRoute.SmartMemory.route -> strings.navMemory
        MedAiRoute.OfflineVault.route -> strings.navOffline
        MedAiRoute.Subscription.route -> strings.navSubscriptions
        MedAiRoute.LanguageSettings.route -> strings.navLanguages
        MedAiRoute.AdminCatalog.route -> MedAiRoute.AdminCatalog.titleAr
        else -> MedAiRoute.Home.titleAr
    }

    CompositionLocalProvider(LocalLayoutDirection provides layoutDirection) {
        Scaffold(
            containerColor = MedAiBackground,
            topBar = {
                TopAppBar(
                    title = { Text(text = screenTitle, fontWeight = FontWeight.Bold) },
                    navigationIcon = {
                        if (currentRoute != MedAiRoute.Home.route) {
                            IconButton(onClick = { navController.popBackStack() }) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                                    contentDescription = "Back"
                                )
                            }
                        }
                    },
                    actions = {
                        IconButton(onClick = { navController.navigate(MedAiRoute.LanguageSettings.route) }) {
                            Icon(
                                imageVector = Icons.Filled.Language,
                                contentDescription = strings.navLanguages,
                                tint = MedAiWhite
                            )
                        }
                        IconButton(onClick = { navController.navigate(MedAiRoute.Subscription.route) }) {
                            Icon(
                                imageVector = Icons.Filled.CreditCard,
                                contentDescription = strings.navSubscriptions,
                                tint = MedAiWhite
                            )
                        }
                    },
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = MedAiNavy,
                        titleContentColor = MedAiWhite,
                        navigationIconContentColor = MedAiWhite
                    )
                )
            },
            bottomBar = {
                NavigationBar(containerColor = MedAiWhite) {
                    NavigationBarItem(
                        selected = currentRoute == MedAiRoute.Home.route,
                        onClick = { navController.navigate(MedAiRoute.Home.route) },
                        icon = { Icon(Icons.Filled.Home, contentDescription = strings.navHome) },
                        label = { Text(strings.navHome) }
                    )
                    NavigationBarItem(
                        selected = currentRoute == MedAiRoute.Tutor.route,
                        onClick = { navController.navigate(MedAiRoute.Tutor.route) },
                        icon = { Icon(Icons.Filled.Psychology, contentDescription = strings.navTutor) },
                        label = { Text(strings.navTutor) }
                    )
                    NavigationBarItem(
                        selected = currentRoute == MedAiRoute.Flashcards.route,
                        onClick = { navController.navigate(MedAiRoute.Flashcards.route) },
                        icon = { Icon(Icons.Filled.Layers, contentDescription = strings.navFlashcards) },
                        label = { Text(strings.navFlashcards) }
                    )
                    NavigationBarItem(
                        selected = currentRoute == MedAiRoute.SmartMemory.route,
                        onClick = { navController.navigate(MedAiRoute.SmartMemory.route) },
                        icon = { Icon(Icons.Filled.School, contentDescription = strings.navMemory) },
                        label = { Text(strings.navMemory) }
                    )
                    NavigationBarItem(
                        selected = currentRoute == MedAiRoute.OfflineVault.route,
                        onClick = { navController.navigate(MedAiRoute.OfflineVault.route) },
                        icon = { Icon(Icons.Filled.CloudOff, contentDescription = strings.navOffline) },
                        label = { Text(strings.navOffline) }
                    )
                }
            }
        ) { innerPadding ->
            NavHost(
                navController = navController,
                startDestination = initialRoute ?: MedAiRoute.Home.route,
                modifier = Modifier.padding(innerPadding)
            ) {
                composable(MedAiRoute.Home.route) {
                    HomeScreen(onNavigate = { route -> navController.navigate(route) })
                }
                composable(MedAiRoute.Tutor.route) { TutorScreen() }
                composable(MedAiRoute.PdfReader.route) { PdfReaderScreen() }
                composable(MedAiRoute.ImageAnalyzer.route) { ImageAnalyzerScreen() }
                composable(MedAiRoute.McqGenerator.route) { McqGeneratorScreen() }
                composable(MedAiRoute.Summarizer.route) { SummarizerScreen() }
                composable(MedAiRoute.Flashcards.route) { FlashcardsScreen() }
                composable(MedAiRoute.VoiceLearning.route) { VoiceLearningScreen() }
                composable(MedAiRoute.SmartMemory.route) {
                    SmartMemoryScreen(openedNotificationId = openedNotificationId)
                }
                composable(MedAiRoute.OfflineVault.route) { OfflineStudyScreen() }
                composable(MedAiRoute.Subscription.route) { SubscriptionScreen() }
                composable(MedAiRoute.LanguageSettings.route) { LanguageSettingsScreen() }
                composable(MedAiRoute.AdminCatalog.route) { AdminCatalogScreen() }
            }
        }
    }
}
