package com.medai.app.ui.screens

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.hilt.navigation.compose.hiltViewModel
import com.medai.app.ui.theme.MedAiBorder
import com.medai.app.ui.theme.MedAiCyanDeep
import com.medai.app.ui.theme.MedAiCyanSurface
import com.medai.app.ui.theme.MedAiNavy
import com.medai.app.ui.theme.MedAiWhite
import com.medai.app.ui.viewmodel.PdfReaderViewModel
import com.medai.app.ui.viewmodel.SummarizerViewModel
import com.medai.app.ui.viewmodel.TutorViewModel
import com.medai.app.ui.viewmodel.VoiceLearningViewModel

@Composable
fun TutorScreen(viewModel: TutorViewModel = hiltViewModel()) {
    val context = LocalContext.current
    val clipboard = LocalClipboardManager.current
    val state by viewModel.uiState.collectAsState()

    FeatureShell(
        headingAr = "المعلم الطبي الذكي",
        headingEn = "AI Medical Tutor",
        descriptionAr = "شرح طبي تفاعلي متدرج من الأساسيات إلى المستوى السريري مع النسخ والمشاركة وتصدير PDF."
    ) {
        if (!state.isOnline) {
            OfflineNoticeBanner("وضع عدم الاتصال: يتطلب توليد شروحات جديدة اتصالاً بالإنترنت. راجع الشروحات المحفوظة من تبويب الأوفلاين.")
            Spacer(Modifier.height(10.dp))
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("basic" to "العلوم الأساسية", "clinical" to "المستوى السريري").forEach { (key, label) ->
                OutlinedButton(
                    onClick = { viewModel.onLevelSelected(key) },
                    enabled = !state.isLoading
                ) {
                    Text(
                        text = label,
                        color = if (state.level == key) MedAiCyanDeep else MedAiNavy,
                        fontWeight = if (state.level == key) FontWeight.Bold else FontWeight.Normal
                    )
                }
            }
        }

        Spacer(Modifier.height(8.dp))

        OutlinedButton(
            onClick = { viewModel.toggleMemoryContext(!state.useMemoryContext) },
            enabled = !state.isLoading
        ) {
            Text(
                text = if (state.useMemoryContext) {
                    "الربط بالذاكرة الذكية مفعّل (${state.availableMemoryCount} موضوع)"
                } else {
                    "الربط بالذاكرة الذكية متوقف"
                },
                color = if (state.useMemoryContext) MedAiCyanDeep else MedAiNavy,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold
            )
        }

        state.statusNotice?.let { notice ->
            Spacer(Modifier.height(8.dp))
            Text(text = notice, color = Color(0xFF065F46), fontSize = 12.sp, fontWeight = FontWeight.Bold)
        }

        Spacer(Modifier.height(12.dp))

        if (state.messages.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                state.messages.forEach { msg ->
                    Card(
                        shape = RoundedCornerShape(14.dp),
                        colors = CardDefaults.cardColors(
                            containerColor = if (msg.isUser) MedAiNavy else MedAiCyanSurface
                        )
                    ) {
                        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                            Text(
                                text = if (msg.isUser) "سؤال الطالب" else "الشرح الأكاديمي · ${msg.subject}",
                                color = if (msg.isUser) MedAiWhite.copy(alpha = 0.8f) else MedAiCyanDeep,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold
                            )
                            if (!msg.isUser && msg.referencedMemoryTopics.isNotEmpty()) {
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    text = "تم الربط بمواضيعك السابقة: ${msg.referencedMemoryTopics.joinToString(" · ")}",
                                    color = MedAiNavy,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = msg.content,
                                color = if (msg.isUser) MedAiWhite else MedAiNavy,
                                fontSize = 14.sp
                            )
                            if (msg.keyTerms.isNotEmpty()) {
                                Spacer(Modifier.height(8.dp))
                                msg.keyTerms.forEach { term ->
                                    Text(
                                        text = "${term.arabic} — ${term.english}",
                                        color = MedAiCyanDeep,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                            }
                            if (msg.clinicalPearl.isNotBlank()) {
                                Spacer(Modifier.height(8.dp))
                                Text(
                                    text = "نقطة سريرية: ${msg.clinicalPearl}",
                                    color = MedAiNavy,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            if (!msg.isUser) {
                                Spacer(Modifier.height(10.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    OutlinedButton(onClick = { viewModel.speakMessage(context, msg.id) }) {
                                        Text(
                                            text = if (state.playingMessageId == msg.id) "إيقاف" else "استماع",
                                            fontSize = 11.sp
                                        )
                                    }
                                    OutlinedButton(onClick = {
                                        clipboard.setText(AnnotatedString("${msg.topicTitleArabic}\n\n${msg.content}"))
                                    }) {
                                        Text("نسخ", fontSize = 11.sp)
                                    }
                                    OutlinedButton(onClick = {
                                        val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                            type = "text/plain"
                                            putExtra(Intent.EXTRA_TEXT, "${msg.topicTitleArabic}\n\n${msg.content}")
                                        }
                                        context.startActivity(Intent.createChooser(shareIntent, "مشاركة الشرح"))
                                    }) {
                                        Text("مشاركة", fontSize = 11.sp)
                                    }
                                }
                                Spacer(Modifier.height(6.dp))
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    OutlinedButton(onClick = { viewModel.exportMessageToPdf(context, msg.id) }) {
                                        Text("تصدير PDF", fontSize = 11.sp)
                                    }
                                    OutlinedButton(
                                        onClick = { viewModel.saveMessageToMemory(msg.id) },
                                        enabled = !msg.savedToMemory
                                    ) {
                                        Text(if (msg.savedToMemory) "في الذاكرة" else "حفظ بالذاكرة", fontSize = 11.sp)
                                    }
                                    OutlinedButton(
                                        onClick = { viewModel.saveMessageOffline(msg.id) },
                                        enabled = !msg.savedOffline
                                    ) {
                                        Text(if (msg.savedOffline) "أوفلاين" else "حفظ أوفلاين", fontSize = 11.sp)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            Spacer(Modifier.height(12.dp))
        }

        if (state.isLoading) {
            LoadingProgressRow(state.retryStatusText ?: "جارٍ إعداد الشرح الطبي المفصل...")
        }

        state.errorMessage?.let { errorMsg ->
            ErrorRetryCard(
                errorMsg = errorMsg,
                retainedInput = state.failedRequest?.question,
                onRetry = if (state.failedRequest != null) ({ viewModel.retryLastQuestion() }) else null,
                isLoading = state.isLoading
            )
            Spacer(Modifier.height(12.dp))
        }

        OutlinedTextField(
            value = state.questionInput,
            onValueChange = { viewModel.onQuestionChanged(it) },
            enabled = !state.isLoading,
            label = { Text("السؤال الطبي (مثال: Pathophysiology of DKA)") },
            modifier = Modifier.fillMaxWidth(),
            minLines = 3
        )
        Spacer(Modifier.height(12.dp))
        PrimaryActionButton(
            label = if (state.isLoading) "جارٍ الإرسال..." else "اشرح بالتفصيل",
            enabled = !state.isLoading && state.questionInput.trim().isNotEmpty(),
            onClick = { viewModel.submitQuestion() }
        )
    }
}

@Composable
fun PdfReaderScreen(viewModel: PdfReaderViewModel = hiltViewModel()) {
    val context = LocalContext.current
    val state by viewModel.uiState.collectAsState()

    val pdfPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) viewModel.loadPdfUri(context, uri)
    }

    FeatureShell(
        headingAr = "قارئ محاضرات PDF",
        headingEn = "PDF Lecture Reader",
        descriptionAr = "افتح ملف PDF طبي من جهازك عبر Storage Access Framework ليتم شرحه قسماً تلو الآخر مع إمكانية حفظه للدراسة دون إنترنت."
    ) {
        if (!state.isOnline) {
            OfflineNoticeBanner("أنت غير متصل: يمكنك فتح المحاضرات المحفوظة دون إنترنت بالأسفل.")
            Spacer(Modifier.height(10.dp))
        }

        OutlinedButton(
            onClick = { pdfPicker.launch(arrayOf("application/pdf")) },
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(
                text = if (state.selectedFileName.isBlank()) "اختيار ملف PDF من الجهاز" else "الملف: ${state.selectedFileName}",
                fontWeight = FontWeight.Bold
            )
        }
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(
            value = state.textNotes,
            onValueChange = { viewModel.onTextNotesChanged(it) },
            label = { Text("أو الصق نص المحاضرة هنا") },
            modifier = Modifier.fillMaxWidth(),
            minLines = 3
        )
        Spacer(Modifier.height(12.dp))
        PrimaryActionButton(
            label = if (state.isLoading) "جارٍ تحليل المحاضرة..." else "تحليل وشرح المحاضرة",
            enabled = !state.isLoading && state.isOnline,
            onClick = { viewModel.analyzePdfOrNotes() }
        )

        if (state.isLoading) {
            Spacer(Modifier.height(10.dp))
            LoadingProgressRow(state.retryStatusText ?: "جارٍ قراءة وتقسيم المحاضرة...")
        }

        state.errorMessage?.let { err ->
            Spacer(Modifier.height(10.dp))
            ErrorRetryCard(errorMsg = err, retainedInput = null, onRetry = null, isLoading = false)
        }

        state.analysis?.let { analysis ->
            Spacer(Modifier.height(14.dp))
            Card(
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiNavy)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                    Text(analysis.subjectArea, color = Color(0xFF22D3EE), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    Text(analysis.lectureTitleArabic, color = MedAiWhite, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold)
                    Spacer(Modifier.height(6.dp))
                    Text(analysis.overviewArabic, color = MedAiWhite.copy(alpha = 0.9f), fontSize = 13.sp)
                    Spacer(Modifier.height(10.dp))
                    Button(
                        onClick = { viewModel.saveCurrentOffline() },
                        enabled = !state.savedOffline,
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF06B6D4), contentColor = MedAiNavy)
                    ) {
                        Text(if (state.savedOffline) "محفوظة دون إنترنت" else "حفظ المحاضرة دون إنترنت", fontWeight = FontWeight.Bold)
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            analysis.sections.forEach { sec ->
                Card(
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(containerColor = MedAiCyanSurface),
                    modifier = Modifier.padding(bottom = 8.dp)
                ) {
                    Column(modifier = Modifier.fillMaxWidth().padding(12.dp)) {
                        Text("${sec.sectionNumber}. ${sec.sectionTitleArabic}", color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text(sec.sectionTitleEnglish, color = MedAiCyanDeep, fontSize = 11.sp)
                        Spacer(Modifier.height(4.dp))
                        Text(sec.detailedExplanationArabic, color = MedAiNavy, fontSize = 13.sp)
                        Spacer(Modifier.height(4.dp))
                        Text("نقطة امتحانية: ${sec.clinicalPearlArabic}", color = MedAiCyanDeep, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }

        if (state.offlinePdfs.isNotEmpty()) {
            Spacer(Modifier.height(12.dp))
            Text("محاضرات PDF المحفوظة دون إنترنت:", color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            Spacer(Modifier.height(6.dp))
            state.offlinePdfs.forEach { saved ->
                OutlinedButton(
                    onClick = { viewModel.openOfflinePdf(saved) },
                    modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp)
                ) {
                    Text("${saved.lectureTitleArabic} (${saved.fileName})", fontSize = 12.sp)
                }
            }
        }
    }
}

@Composable
fun SummarizerScreen(viewModel: SummarizerViewModel = hiltViewModel()) {
    val context = LocalContext.current
    val state by viewModel.uiState.collectAsState()

    val pdfPicker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) viewModel.attachPdf(context, uri)
    }

    FeatureShell(
        headingAr = "ملخّص المحاضرات",
        headingEn = "Structured Lecture Summarizer",
        descriptionAr = "حوّل المحاضرات الطويلة أو ملفات PDF إلى أهداف تعليمية ونقاط منظمة ومقارنات عالية الأهمية."
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("structured" to "منظم", "exam" to "مراجعة امتحان").forEach { (id, label) ->
                OutlinedButton(onClick = { viewModel.onStyleChanged(id) }) {
                    Text(label, color = if (state.style == id) MedAiCyanDeep else MedAiNavy)
                }
            }
            OutlinedButton(onClick = { pdfPicker.launch(arrayOf("application/pdf")) }) {
                Text(if (state.pdfFileName.isBlank()) "إرفاق PDF" else state.pdfFileName)
            }
        }
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(
            value = state.notesInput,
            onValueChange = { viewModel.onNotesChanged(it) },
            label = { Text("الصق نص المحاضرة هنا") },
            modifier = Modifier.fillMaxWidth(),
            minLines = 4
        )
        Spacer(Modifier.height(12.dp))
        PrimaryActionButton(
            label = if (state.isLoading) "جارٍ إنشاء الملخص..." else "إنشاء ملخص منظم",
            enabled = !state.isLoading && state.isOnline,
            onClick = { viewModel.summarize() }
        )

        state.errorMessage?.let { err ->
            Spacer(Modifier.height(10.dp))
            ErrorRetryCard(errorMsg = err, retainedInput = null, onRetry = null, isLoading = false)
        }

        state.summary?.let { summary ->
            Spacer(Modifier.height(14.dp))
            Card(
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiNavy)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                    Text(summary.titleArabic, color = MedAiWhite, fontWeight = FontWeight.ExtraBold, fontSize = 16.sp)
                    Text(summary.titleEnglish, color = Color(0xFF22D3EE), fontSize = 12.sp)
                    Spacer(Modifier.height(8.dp))
                    Button(
                        onClick = { viewModel.saveOffline() },
                        enabled = !state.savedOffline,
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF06B6D4), contentColor = MedAiNavy)
                    ) {
                        Text(if (state.savedOffline) "تم الحفظ دون إنترنت" else "حفظ الملخص دون إنترنت", fontWeight = FontWeight.Bold)
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            summary.sections.forEach { sec ->
                Card(
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(containerColor = MedAiCyanSurface),
                    modifier = Modifier.padding(bottom = 8.dp)
                ) {
                    Column(modifier = Modifier.fillMaxWidth().padding(12.dp)) {
                        Text(sec.headingArabic, color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        sec.bulletPointsArabic.forEach { pt ->
                            Text("• $pt", color = MedAiNavy, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun VoiceLearningScreen(viewModel: VoiceLearningViewModel = hiltViewModel()) {
    val context = LocalContext.current
    val state by viewModel.uiState.collectAsState()

    val micPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) viewModel.startRecording(context)
    }

    FeatureShell(
        headingAr = "التعلّم الصوتي الطبي",
        headingEn = "Voice Questions & Spoken Answers",
        descriptionAr = "سجّل سؤالك الطبي صوتياً أو اكتبه لسماع إجابة طبية منطوقة مع إمكانية الإيقاف المؤقت والاستئناف وعرض النص المتزامن."
    ) {
        if (!state.isOnline) {
            OfflineNoticeBanner("التعلّم الصوتي يتطلب اتصالاً بالإنترنت لمعالجة الصوت وتوليد الإجابة المنطوقة.")
            Spacer(Modifier.height(10.dp))
        }

        PrimaryActionButton(
            label = when {
                state.isProcessing -> "جارٍ تفريغ الصوت وتحضير الإجابة..."
                state.isRecording -> "إيقاف التسجيل وإرسال السؤال"
                else -> "بدء التسجيل الصوتي"
            },
            enabled = !state.isProcessing && state.isOnline,
            onClick = {
                if (state.isRecording) {
                    viewModel.stopAndSubmitRecording(context)
                } else {
                    val granted = ContextCompat.checkSelfPermission(
                        context,
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                    if (granted) {
                        viewModel.startRecording(context)
                    } else {
                        micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    }
                }
            }
        )

        Spacer(Modifier.height(10.dp))
        OutlinedTextField(
            value = state.textQuestionInput,
            onValueChange = { viewModel.onTextQuestionChanged(it) },
            label = { Text("أو اكتب سؤالك للحصول على إجابة صوتية ونصية") },
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(8.dp))
        OutlinedButton(
            onClick = { viewModel.submitTextQuestion(context) },
            enabled = !state.isProcessing && state.textQuestionInput.isNotBlank() && state.isOnline,
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("أجب بالصوت والنص", fontWeight = FontWeight.Bold)
        }

        state.errorMessage?.let { err ->
            Spacer(Modifier.height(10.dp))
            ErrorRetryCard(errorMsg = err, retainedInput = null, onRetry = null, isLoading = false)
        }

        state.turns.forEach { turn ->
            Spacer(Modifier.height(12.dp))
            Card(
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiCyanSurface)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                    Text("السؤال المفرّغ: ${turn.response.transcript}", color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    if (!turn.response.audioBase64.isNullOrBlank()) {
                        Spacer(Modifier.height(8.dp))
                        val isPlayingThis = state.playingTurnId == turn.id && state.isAudioPlaying
                        Button(
                            onClick = { viewModel.togglePlayTurn(context, turn) },
                            colors = ButtonDefaults.buttonColors(containerColor = MedAiNavy, contentColor = MedAiWhite)
                        ) {
                            Text(if (isPlayingThis) "إيقاف مؤقت" else "تشغيل / استئناف الصوت", fontWeight = FontWeight.Bold)
                        }
                    }
                    if (turn.response.spokenSummaryArabic.isNotBlank()) {
                        Spacer(Modifier.height(8.dp))
                        Text(
                            text = "النص المنطوق: ${turn.response.spokenSummaryArabic}",
                            color = MedAiCyanDeep,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(turn.response.answerArabic, color = MedAiNavy, fontSize = 13.sp)
                }
            }
        }
    }
}

@Composable
fun FeatureShell(
    headingAr: String,
    headingEn: String,
    descriptionAr: String,
    content: @Composable () -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Card(
                shape = RoundedCornerShape(18.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiWhite),
                border = BorderStroke(1.dp, MedAiBorder)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(18.dp)) {
                    Text(text = headingEn, color = MedAiCyanDeep, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(4.dp))
                    Text(text = headingAr, color = MedAiNavy, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold)
                    Spacer(Modifier.height(6.dp))
                    Text(text = descriptionAr, color = MedAiNavy.copy(alpha = 0.75f), fontSize = 14.sp)
                    Spacer(Modifier.height(16.dp))
                    content()
                }
            }
        }
        item {
            EducationalDisclaimerCard()
        }
    }
}

@Composable
fun PrimaryActionButton(label: String, enabled: Boolean = true, onClick: () -> Unit) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = Modifier.fillMaxWidth().height(48.dp),
        shape = RoundedCornerShape(12.dp),
        colors = ButtonDefaults.buttonColors(containerColor = MedAiNavy, contentColor = MedAiWhite)
    ) {
        Text(text = label, fontWeight = FontWeight.Bold)
    }
}

@Composable
fun OfflineNoticeBanner(message: String) {
    Card(
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = MedAiNavy)
    ) {
        Text(
            text = message,
            color = Color(0xFF22D3EE),
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.fillMaxWidth().padding(12.dp)
        )
    }
}

@Composable
fun LoadingProgressRow(text: String) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        CircularProgressIndicator(
            modifier = Modifier.size(18.dp),
            strokeWidth = 2.dp,
            color = MedAiCyanDeep
        )
        Spacer(Modifier.width(10.dp))
        Text(text = text, color = MedAiNavy, fontSize = 13.sp)
    }
}

@Composable
fun ErrorRetryCard(
    errorMsg: String,
    retainedInput: String?,
    onRetry: (() -> Unit)?,
    isLoading: Boolean
) {
    Card(
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFFFEF2F2)),
        border = BorderStroke(1.dp, Color(0xFFFECACA))
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(12.dp)) {
            Text(text = errorMsg, color = Color(0xFF991B1B), fontSize = 13.sp, fontWeight = FontWeight.Bold)
            if (!retainedInput.isNullOrBlank()) {
                Spacer(Modifier.height(4.dp))
                Text(text = "المدخل المحفوظ: $retainedInput", color = Color(0xFFB91C1C), fontSize = 12.sp)
            }
            if (onRetry != null) {
                Spacer(Modifier.height(8.dp))
                Button(
                    onClick = onRetry,
                    enabled = !isLoading,
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFB91C1C), contentColor = MedAiWhite),
                    shape = RoundedCornerShape(10.dp)
                ) {
                    Text("إعادة المحاولة", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}
