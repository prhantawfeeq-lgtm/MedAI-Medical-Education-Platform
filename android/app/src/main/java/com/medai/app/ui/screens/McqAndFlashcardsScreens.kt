package com.medai.app.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import com.medai.app.ui.theme.MedAiBorder
import com.medai.app.ui.theme.MedAiCyan
import com.medai.app.ui.theme.MedAiCyanDeep
import com.medai.app.ui.theme.MedAiCyanSurface
import com.medai.app.ui.theme.MedAiNavy
import com.medai.app.ui.theme.MedAiWhite
import com.medai.app.ui.viewmodel.FlashcardsViewModel
import com.medai.app.ui.viewmodel.McqGeneratorViewModel

@Composable
fun McqGeneratorScreen(viewModel: McqGeneratorViewModel = hiltViewModel()) {
    val context = LocalContext.current
    val state by viewModel.uiState.collectAsState()

    val pdfPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) viewModel.attachPdf(context, uri)
    }

    FeatureShell(
        headingAr = "مولّد أسئلة الاختيار (MCQ)",
        headingEn = "Topic · Notes · PDF · Per-Option Explanations",
        descriptionAr = "ولّد أسئلة طبية من أي موضوع أو نص أو ملف PDF مع شرح تفصيلي لكل خيار وسجل للدرجات."
    ) {
        if (!state.isOnline) {
            OfflineNoticeBanner("التوليد يتطلب إنترنت، ويمكنك حل الاختبارات المحفوظة بالأسفل.")
            Spacer(Modifier.height(8.dp))
        }

        OutlinedTextField(
            value = state.topic,
            onValueChange = { viewModel.onTopicChanged(it) },
            label = { Text("الموضوع الطبي") },
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(8.dp))
        OutlinedTextField(
            value = state.sourceText,
            onValueChange = { viewModel.onSourceTextChanged(it) },
            label = { Text("نص محاضرة اختياري") },
            modifier = Modifier.fillMaxWidth(),
            minLines = 3
        )
        Spacer(Modifier.height(8.dp))

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { pdfPicker.launch(arrayOf("application/pdf")) }) {
                Text(if (state.pdfFileName.isBlank()) "رفع PDF" else state.pdfFileName, fontSize = 12.sp)
            }
            if (state.pdfFileName.isNotBlank()) {
                OutlinedButton(onClick = { viewModel.clearPdf() }) { Text("إزالة PDF", fontSize = 12.sp) }
            }
            listOf("basic" to "مباشر", "clinical" to "سريري").forEach { (id, label) ->
                OutlinedButton(onClick = { viewModel.onDifficultyChanged(id) }) {
                    Text(label, color = if (state.difficulty == id) MedAiCyanDeep else MedAiNavy, fontSize = 12.sp)
                }
            }
        }

        Spacer(Modifier.height(10.dp))
        PrimaryActionButton(
            label = if (state.isLoading) "جارٍ بناء الأسئلة..." else "توليد الأسئلة",
            enabled = !state.isLoading && state.isOnline,
            onClick = { viewModel.generateMcqs() }
        )

        if (state.isLoading) {
            Spacer(Modifier.height(8.dp))
            LoadingProgressRow(state.retryStatusText ?: "جارٍ إعداد الأسئلة وشرح الخيارات...")
        }

        state.errorMessage?.let { err ->
            Spacer(Modifier.height(8.dp))
            ErrorRetryCard(
                errorMsg = err,
                retainedInput = state.topic,
                onRetry = if (state.canRetry) ({ viewModel.generateMcqs() }) else null,
                isLoading = state.isLoading
            )
        }

        if (state.questions.isNotEmpty()) {
            Spacer(Modifier.height(12.dp))
            Card(
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiNavy)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                    Text(
                        text = "الإجابات: ${state.answeredCount}/${state.questions.size} · الصحيحة: ${state.correctCount}",
                        color = MedAiCyan,
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = { viewModel.saveQuizAttemptOffline() },
                            colors = ButtonDefaults.buttonColors(containerColor = MedAiCyan, contentColor = MedAiNavy)
                        ) {
                            Text(if (state.savedOffline) "محفوظة أوفلاين" else "حفظ الاختبار", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                        OutlinedButton(onClick = { viewModel.resetQuizAnswers() }) {
                            Text("إعادة المحاولة", color = MedAiWhite, fontSize = 12.sp)
                        }
                    }
                }
            }

            Spacer(Modifier.height(10.dp))
            state.questions.forEachIndexed { idx, q ->
                val selected = state.selectedAnswers[q.id]
                val revealed = selected != null
                Card(
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = MedAiWhite),
                    border = BorderStroke(1.dp, MedAiBorder),
                    modifier = Modifier.padding(bottom = 10.dp)
                ) {
                    Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                        Text("السؤال ${idx + 1} · ${q.systemTag}", color = MedAiCyanDeep, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(4.dp))
                        Text(q.stemArabic, color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Spacer(Modifier.height(8.dp))

                        q.options.forEach { opt ->
                            val isPicked = selected == opt.label
                            val bgColor = when {
                                !revealed -> Color(0xFFF8FAFC)
                                opt.isCorrect -> Color(0xFFECFDF5)
                                isPicked -> Color(0xFFFEF2F2)
                                else -> MedAiWhite
                            }
                            Card(
                                shape = RoundedCornerShape(10.dp),
                                colors = CardDefaults.cardColors(containerColor = bgColor),
                                border = BorderStroke(1.dp, MedAiBorder),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(bottom = 6.dp)
                                    .clickable(enabled = !revealed) { viewModel.selectAnswer(q.id, opt.label) }
                            ) {
                                Column(modifier = Modifier.fillMaxWidth().padding(10.dp)) {
                                    Text("${opt.label}. ${opt.textArabic}", color = MedAiNavy, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                                    if (opt.englishHighlight.isNotBlank()) {
                                        Text(opt.englishHighlight, color = MedAiCyanDeep, fontSize = 11.sp)
                                    }
                                    if (revealed) {
                                        Spacer(Modifier.height(4.dp))
                                        Text(
                                            text = "التفسير: ${opt.explanationArabic}",
                                            color = if (opt.isCorrect) Color(0xFF065F46) else Color(0xFF475569),
                                            fontSize = 12.sp
                                        )
                                    }
                                }
                            }
                        }

                        if (revealed && q.takeawayArabic.isNotBlank()) {
                            Spacer(Modifier.height(6.dp))
                            Text("القاعدة الذهبية: ${q.takeawayArabic}", color = MedAiCyanDeep, fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        if (state.quizHistory.isNotEmpty()) {
            Spacer(Modifier.height(10.dp))
            Text("سجل الاختبارات المحفوظة:", color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Spacer(Modifier.height(6.dp))
            state.quizHistory.take(5).forEach { hist ->
                OutlinedButton(
                    onClick = { viewModel.loadSavedQuiz(hist) },
                    modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp)
                ) {
                    Text("${hist.topic} (${hist.correctCount}/${hist.totalCount})", fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
fun FlashcardsScreen(viewModel: FlashcardsViewModel = hiltViewModel()) {
    val context = LocalContext.current
    val state by viewModel.uiState.collectAsState()
    val flipped = remember { mutableStateMapOf<String, Boolean>() }
    var showManual by remember { mutableStateOf(false) }
    var manualFrontAr by remember { mutableStateOf("") }
    var manualFrontEn by remember { mutableStateOf("") }
    var manualBackAr by remember { mutableStateOf("") }
    var manualCategory by remember { mutableStateOf("Pharmacology") }

    val pdfPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) viewModel.attachPdf(context, uri)
    }

    FeatureShell(
        headingAr = "البطاقات التعليمية ونظام SM-2",
        headingEn = "Active Recall & Spaced Repetition",
        descriptionAr = "أنشئ بطاقات يدوياً أو من موضوع أو ملف PDF مع مراجعة SM-2 وإحصائيات الإتقان ومزامنة Firestore."
    ) {
        OutlinedTextField(
            value = state.topicInput,
            onValueChange = { viewModel.onTopicChanged(it) },
            label = { Text("موضوع البطاقات أو استيراد PDF") },
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { pdfPicker.launch(arrayOf("application/pdf")) }) {
                Text(if (state.pdfFileName.isBlank()) "استيراد PDF" else state.pdfFileName, fontSize = 12.sp)
            }
            OutlinedButton(onClick = { showManual = !showManual }) {
                Text("إضافة يدوية", fontSize = 12.sp)
            }
            if (state.cards.isNotEmpty()) {
                OutlinedButton(onClick = { viewModel.toggleReviewMode() }) {
                    Text(if (state.reviewMode) "عرض الكل" else "مراجعة SM-2 (${state.dueCards.size})", fontSize = 12.sp)
                }
            }
        }
        Spacer(Modifier.height(10.dp))
        PrimaryActionButton(
            label = if (state.isLoading) "جارٍ التوليد..." else "توليد وحفظ البطاقات",
            enabled = !state.isLoading && (state.topicInput.isNotBlank() || state.pdfFileName.isNotBlank()),
            onClick = { viewModel.generateFromTopicOrPdf() }
        )

        if (showManual) {
            Spacer(Modifier.height(10.dp))
            Card(
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiCyanSurface)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = manualFrontAr, onValueChange = { manualFrontAr = it }, label = { Text("السؤال بالعربية") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = manualFrontEn, onValueChange = { manualFrontEn = it }, label = { Text("English Term") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = manualBackAr, onValueChange = { manualBackAr = it }, label = { Text("الإجابة") }, modifier = Modifier.fillMaxWidth())
                    OutlinedTextField(value = manualCategory, onValueChange = { manualCategory = it }, label = { Text("التصنيف") }, modifier = Modifier.fillMaxWidth())
                    Button(
                        onClick = {
                            viewModel.addManualCard(manualFrontAr, manualFrontEn, manualBackAr, manualCategory)
                            manualFrontAr = ""
                            manualFrontEn = ""
                            manualBackAr = ""
                            showManual = false
                        }
                    ) { Text("حفظ البطاقة") }
                }
            }
        }

        state.errorMessage?.let { err ->
            Spacer(Modifier.height(8.dp))
            ErrorRetryCard(errorMsg = err, retainedInput = null, onRetry = null, isLoading = false)
        }

        Spacer(Modifier.height(10.dp))
        val masteryPct = if (state.cards.isEmpty()) 0 else (state.masteredCount * 100) / state.cards.size
        Text(
            text = "الإجمالي: ${state.cards.size} · مستحقة: ${state.dueCards.size} · نسبة الإتقان: $masteryPct%",
            color = MedAiCyanDeep,
            fontWeight = FontWeight.Bold,
            fontSize = 12.sp
        )

        val queue = if (state.dueCards.isNotEmpty()) state.dueCards else state.cards
        if (state.reviewMode && queue.isNotEmpty()) {
            val activeCard = queue[state.reviewIndex % queue.size]
            val isFlipped = flipped[activeCard.id] == true
            Spacer(Modifier.height(12.dp))
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiNavy),
                modifier = Modifier.fillMaxWidth().clickable { flipped[activeCard.id] = !isFlipped }
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(18.dp)) {
                    Text("${activeCard.category} · فاصل ${activeCard.intervalDays} يوم", color = MedAiCyan, fontSize = 11.sp)
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = if (!isFlipped) activeCard.frontArabic else activeCard.backArabic,
                        color = MedAiWhite,
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp
                    )
                    Spacer(Modifier.height(12.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { viewModel.reviewWithSm2(activeCard, "hard") }) { Text("صعب", fontSize = 12.sp) }
                        Button(onClick = { viewModel.reviewWithSm2(activeCard, "good") }) { Text("جيد", fontSize = 12.sp) }
                        Button(onClick = { viewModel.reviewWithSm2(activeCard, "easy") }) { Text("سهل", fontSize = 12.sp) }
                    }
                }
            }
        } else {
            Spacer(Modifier.height(10.dp))
            state.cards.forEach { card ->
                val isFlipped = flipped[card.id] == true
                Card(
                    shape = RoundedCornerShape(14.dp),
                    colors = CardDefaults.cardColors(containerColor = if (isFlipped) MedAiNavy else MedAiWhite),
                    border = BorderStroke(1.dp, MedAiBorder),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 8.dp)
                        .clickable { flipped[card.id] = !isFlipped }
                ) {
                    Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                        Text("${card.category} · مراجعة ${card.reviewCount}", color = if (isFlipped) MedAiCyan else MedAiCyanDeep, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = if (!isFlipped) card.frontArabic else card.backArabic,
                            color = if (isFlipped) MedAiWhite else MedAiNavy,
                            fontWeight = FontWeight.Bold,
                            fontSize = 14.sp
                        )
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(onClick = { viewModel.reviewWithSm2(card, "good") }) { Text("مراجعة", fontSize = 11.sp) }
                            OutlinedButton(onClick = { viewModel.deleteCard(card.id) }) { Text("حذف", fontSize = 11.sp, color = Color(0xFF991B1B)) }
                        }
                    }
                }
            }
        }
    }
}
