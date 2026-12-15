package com.medai.app.ui.screens

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.hilt.navigation.compose.hiltViewModel
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.medai.app.BuildConfig
import com.medai.app.notifications.SmartMemoryWorker
import com.medai.app.ui.theme.MedAiBorder
import com.medai.app.ui.theme.MedAiCyan
import com.medai.app.ui.theme.MedAiCyanDeep
import com.medai.app.ui.theme.MedAiCyanSurface
import com.medai.app.ui.theme.MedAiNavy
import com.medai.app.ui.theme.MedAiWhite
import com.medai.app.ui.viewmodel.SmartMemoryViewModel
import kotlinx.coroutines.launch

private val ANDROID_MEDICAL_SUBJECTS = listOf(
    "ALL",
    "Anatomy",
    "Physiology",
    "Histology",
    "Biochemistry",
    "Parasitology",
    "Pathology",
    "Pharmacology",
    "Microbiology",
    "Internal Medicine"
)

@Composable
fun SmartMemoryScreen(
    openedNotificationId: String? = null,
    viewModel: SmartMemoryViewModel = hiltViewModel()
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val state by viewModel.uiState.collectAsState()
    val profile = state.profile

    val notificationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted && !profile.notificationsPaused && profile.consentToLearningHistory) {
            SmartMemoryWorker.schedulePeriodicReview(context, profile.notificationFrequencyHours)
        }
    }

    LaunchedEffect(openedNotificationId) {
        if (!openedNotificationId.isNullOrBlank()) {
            viewModel.markNotificationRead(openedNotificationId)
        }
    }

    val query = state.searchQuery.trim().lowercase()
    val filteredHistory = state.history.filter { item ->
        val matchesSubject = state.subjectFilter == "ALL" || item.subject == state.subjectFilter
        val matchesQuery = query.isEmpty() || listOf(
            item.topicTitleArabic,
            item.topicTitleEnglish,
            item.subject,
            item.questionText,
            item.summaryFactArabic,
            item.fullExplanationArabic
        ).any { it.lowercase().contains(query) }
        matchesSubject && matchesQuery
    }

    val openedTopicOrNotif = state.history.firstOrNull { it.id == openedNotificationId }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiNavy)
            ) {
                Column(modifier = Modifier.padding(20.dp)) {
                    Text("MedAI Smart Memory & Google Sync", color = MedAiCyan, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(6.dp))
                    Text("الذاكرة الطبية الذكية والتكرار المتباعد", color = MedAiWhite, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = if (state.isSignedIn) {
                            "متصل بالحساب: ${state.signedInName ?: state.signedInEmail ?: "مستخدم Google"}"
                        } else {
                            "سجّل الدخول بحساب Google لمزامنة ذاكرتك وتفضيلاتك بين الأجهزة"
                        },
                        color = MedAiWhite.copy(alpha = 0.85f),
                        fontSize = 13.sp
                    )
                    Spacer(Modifier.height(10.dp))
                    if (state.isSignedIn) {
                        OutlinedButton(onClick = { viewModel.signOut() }) {
                            Text("تسجيل الخروج", color = MedAiWhite, fontWeight = FontWeight.Bold)
                        }
                    } else {
                        Button(
                            onClick = {
                                scope.launch {
                                    runCatching {
                                        val cm = CredentialManager.create(context)
                                        val option = GetGoogleIdOption.Builder()
                                            .setFilterByAuthorizedAccounts(false)
                                            .setServerClientId(BuildConfig.GOOGLE_WEB_CLIENT_ID)
                                            .build()
                                        val req = GetCredentialRequest.Builder().addCredentialOption(option).build()
                                        val res = cm.getCredential(context, req)
                                        val googleCred = GoogleIdTokenCredential.createFrom(res.credential.data)
                                        viewModel.completeGoogleSignInWithToken(googleCred.idToken)
                                    }.onFailure { err ->
                                        viewModel.reportAuthError(
                                            "تعذر تسجيل الدخول عبر Google: ${err.localizedMessage ?: "تأكد من تهيئة google-services.json و SHA-1"}"
                                        )
                                    }
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = MedAiCyan, contentColor = MedAiNavy)
                        ) {
                            Text("تسجيل الدخول بحساب Google", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        state.errorMessage?.let { err ->
            item {
                ErrorRetryCard(errorMsg = err, retainedInput = null, onRetry = null, isLoading = false)
            }
        }

        if (!openedNotificationId.isNullOrBlank()) {
            item {
                Card(
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = MedAiCyanSurface),
                    border = BorderStroke(1.dp, MedAiCyan)
                ) {
                    Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                        Text(openedTopicOrNotif?.topicTitleArabic ?: "مراجعة الإشعار المفتوح", color = MedAiNavy, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = openedTopicOrNotif?.fullExplanationArabic ?: "معرّف المراجعة: $openedNotificationId",
                            color = MedAiNavy.copy(alpha = 0.85f),
                            fontSize = 13.sp
                        )
                    }
                }
            }
        }

        item {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiWhite),
                border = BorderStroke(1.dp, MedAiBorder)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("موافقة حفظ سجل التعلم في Firestore", color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                            Text("يحفظ المواضيع لتخصيص المراجعة المتباعدة", color = MedAiNavy.copy(alpha = 0.7f), fontSize = 12.sp)
                        }
                        Switch(
                            checked = profile.consentToLearningHistory,
                            onCheckedChange = { enabled ->
                                viewModel.updateProfilePatch { it.copy(consentToLearningHistory = enabled) }
                                if (enabled && !profile.notificationsPaused) {
                                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                        notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                                    } else {
                                        SmartMemoryWorker.schedulePeriodicReview(context, profile.notificationFrequencyHours)
                                    }
                                } else if (!enabled) {
                                    SmartMemoryWorker.cancelScheduledReviews(context)
                                }
                            }
                        )
                    }

                    Spacer(Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("إيقاف الإشعارات مؤقتاً", color = MedAiNavy, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                        Switch(
                            checked = profile.notificationsPaused,
                            onCheckedChange = { paused ->
                                viewModel.updateProfilePatch { it.copy(notificationsPaused = paused) }
                                if (paused) {
                                    SmartMemoryWorker.cancelScheduledReviews(context)
                                } else if (profile.consentToLearningHistory) {
                                    SmartMemoryWorker.schedulePeriodicReview(context, profile.notificationFrequencyHours)
                                }
                            }
                        )
                    }

                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = "التكرار: كل ${profile.notificationFrequencyHours}س · الهدوء: ${profile.quietHoursStart}:00 - ${profile.quietHoursEnd}:00 · الحد اليومي: ${state.maxNotificationsPerDay}",
                        color = MedAiCyanDeep,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(6, 12, 24, 48).forEach { hours ->
                            OutlinedButton(onClick = {
                                viewModel.updateProfilePatch { it.copy(notificationFrequencyHours = hours) }
                                if (profile.consentToLearningHistory && !profile.notificationsPaused) {
                                    SmartMemoryWorker.schedulePeriodicReview(context, hours)
                                }
                            }) {
                                Text("${hours}س", color = if (profile.notificationFrequencyHours == hours) MedAiCyanDeep else MedAiNavy)
                            }
                        }
                    }

                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(1, 3, 5).forEach { maxDay ->
                            OutlinedButton(onClick = { viewModel.updateMaxNotificationsPerDay(maxDay) }) {
                                Text("حد $maxDay/يوم", fontSize = 11.sp, color = if (state.maxNotificationsPerDay == maxDay) MedAiCyanDeep else MedAiNavy)
                            }
                        }
                    }

                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { viewModel.updateProfilePatch { it.copy(quietHoursStart = 22, quietHoursEnd = 7) } }) {
                            Text("هدوء 22-07", fontSize = 11.sp)
                        }
                        OutlinedButton(onClick = { viewModel.updateProfilePatch { it.copy(quietHoursStart = 0, quietHoursEnd = 8) } }) {
                            Text("هدوء 00-08", fontSize = 11.sp)
                        }
                    }

                    Spacer(Modifier.height(10.dp))
                    OutlinedButton(onClick = { viewModel.deleteAllHistory() }, modifier = Modifier.fillMaxWidth()) {
                        Text("حذف سجل التعلم بالكامل", color = Color(0xFF991B1B), fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        item {
            OutlinedTextField(
                value = state.searchQuery,
                onValueChange = { viewModel.onSearchChanged(it) },
                label = { Text("ابحث عن موضوع أو سؤال سابق (Anatomy, DKA...)") },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(8.dp))
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(ANDROID_MEDICAL_SUBJECTS) { subj ->
                    OutlinedButton(onClick = { viewModel.onSubjectFilterChanged(subj) }) {
                        Text(
                            text = if (subj == "ALL") "الكل" else subj,
                            color = if (state.subjectFilter == subj) MedAiCyanDeep else MedAiNavy,
                            fontWeight = if (state.subjectFilter == subj) FontWeight.Bold else FontWeight.Normal
                        )
                    }
                }
            }
        }

        items(filteredHistory, key = { it.id }) { item ->
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiWhite),
                border = BorderStroke(1.dp, MedAiBorder)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(item.subject, color = MedAiCyanDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Checkbox(
                                checked = item.reviewEnabled,
                                onCheckedChange = { checked -> viewModel.toggleTopicReviewEnabled(item.id, checked) }
                            )
                            Text("مراجعة", fontSize = 12.sp, color = MedAiNavy)
                        }
                    }
                    Text(item.topicTitleArabic, color = MedAiNavy, fontSize = 15.sp, fontWeight = FontWeight.ExtraBold)
                    Text(item.topicTitleEnglish, color = MedAiCyanDeep, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    Spacer(Modifier.height(6.dp))
                    Text(item.summaryFactArabic, color = MedAiNavy.copy(alpha = 0.8f), fontSize = 13.sp)
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { viewModel.completeReview(item, "good") }) { Text("مراجعة (جيد)", fontSize = 12.sp) }
                        OutlinedButton(onClick = { viewModel.generateClinicalConnection(item) }) { Text("ربط سريري", fontSize = 12.sp) }
                        OutlinedButton(onClick = { viewModel.deleteTopic(item.id) }) { Text("حذف", fontSize = 12.sp, color = Color(0xFF991B1B)) }
                    }
                }
            }
        }

        item {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiWhite),
                border = BorderStroke(1.dp, MedAiBorder)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                    Text("الربط السريري التعليمي (Clinical Connection)", color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "يعرض سيناريوهات تعليمية مرتبطة بمواضيعك السابقة لتعزيز الفهم الأكاديمي فقط.",
                        color = MedAiNavy.copy(alpha = 0.75f),
                        fontSize = 13.sp
                    )
                    state.clinicalScenario?.let { scenario ->
                        Spacer(Modifier.height(10.dp))
                        Text(scenario.scenarioTitleArabic, color = MedAiCyanDeep, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Spacer(Modifier.height(4.dp))
                        Text(scenario.patientVignetteArabic, color = MedAiNavy, fontSize = 13.sp)
                    }
                    Spacer(Modifier.height(12.dp))
                    Button(
                        onClick = { viewModel.generateClinicalConnection() },
                        enabled = !state.isGeneratingClinical,
                        modifier = Modifier.fillMaxWidth().height(48.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = MedAiNavy, contentColor = MedAiWhite)
                    ) {
                        Text(if (state.isGeneratingClinical) "جارٍ إعداد السيناريو..." else "عرض سيناريو سريري تعليمي", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        item { EducationalDisclaimerCard() }
    }
}
