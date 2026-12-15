package com.medai.app.ui.screens

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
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
import com.medai.app.ui.viewmodel.AdminCatalogViewModel
import com.medai.app.ui.viewmodel.OfflineStudyViewModel

@Composable
fun OfflineStudyScreen(viewModel: OfflineStudyViewModel = hiltViewModel()) {
    val state by viewModel.uiState.collectAsState()

    FeatureShell(
        headingAr = "خزنة الدراسة دون إنترنت",
        headingEn = "Offline Study Vault & Room Sync",
        descriptionAr = "استعرض محاضرات PDF والشروحات والملخصات والصور المحفوظة في قاعدة بيانات Room مع مزامنة تلقائية عند عودة الاتصال."
    ) {
        Card(
            shape = RoundedCornerShape(14.dp),
            colors = CardDefaults.cardColors(containerColor = MedAiNavy)
        ) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                Text(
                    text = if (state.isOnline) "الحالة: متصل بالإنترنت" else "الحالة: وضع عدم الاتصال (Offline)",
                    color = MedAiCyan,
                    fontWeight = FontWeight.Bold,
                    fontSize = 13.sp
                )
                Text(
                    text = "PDF: ${state.pdfs.size} · شروحات: ${state.explanations.size} · ملخصات: ${state.summaries.size} · صور: ${state.images.size}",
                    color = MedAiWhite,
                    fontSize = 12.sp
                )
                if (state.pendingSyncTasks.isNotEmpty()) {
                    Spacer(Modifier.height(6.dp))
                    Text("مهام معلقة للمزامنة: ${state.pendingSyncTasks.size}", color = MedAiCyan, fontSize = 12.sp)
                    Spacer(Modifier.height(6.dp))
                    Button(
                        onClick = { viewModel.triggerManualSync() },
                        enabled = state.isOnline,
                        colors = ButtonDefaults.buttonColors(containerColor = MedAiCyan, contentColor = MedAiNavy)
                    ) {
                        Text("مزامنة الآن", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        if (state.explanations.isNotEmpty()) {
            Spacer(Modifier.height(12.dp))
            Text("الشروحات المحفوظة:", color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            state.explanations.forEach { exp ->
                Card(
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(containerColor = MedAiCyanSurface),
                    modifier = Modifier.padding(top = 6.dp)
                ) {
                    Column(modifier = Modifier.fillMaxWidth().padding(12.dp)) {
                        Text(exp.topicTitleArabic, color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Text(exp.explanationArabic.take(220), color = MedAiNavy.copy(alpha = 0.85f), fontSize = 12.sp)
                        OutlinedButton(onClick = { viewModel.deleteExplanation(exp.id) }) {
                            Text("حذف", fontSize = 11.sp, color = Color(0xFF991B1B))
                        }
                    }
                }
            }
        }

        if (state.pdfs.isNotEmpty()) {
            Spacer(Modifier.height(12.dp))
            Text("ملفات PDF المحفوظة:", color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            state.pdfs.forEach { pdf ->
                Card(
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(containerColor = MedAiWhite),
                    border = BorderStroke(1.dp, MedAiBorder),
                    modifier = Modifier.padding(top = 6.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(pdf.lectureTitleArabic, color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text(pdf.fileName, color = MedAiCyanDeep, fontSize = 11.sp)
                        }
                        OutlinedButton(onClick = { viewModel.deletePdf(pdf.id) }) {
                            Text("حذف", fontSize = 11.sp, color = Color(0xFF991B1B))
                        }
                    }
                }
            }
        }

        if (state.images.isNotEmpty()) {
            Spacer(Modifier.height(12.dp))
            Text("الصور الطبية المحفوظة:", color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 14.sp)
            state.images.forEach { img ->
                Card(
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(containerColor = MedAiWhite),
                    border = BorderStroke(1.dp, MedAiBorder),
                    modifier = Modifier.padding(top = 6.dp)
                ) {
                    Column(modifier = Modifier.fillMaxWidth().padding(12.dp)) {
                        Text("${img.titleArabic} (${img.discipline})", color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        OutlinedButton(onClick = { viewModel.deleteImage(img.id) }) {
                            Text("حذف", fontSize = 11.sp, color = Color(0xFF991B1B))
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun AdminCatalogScreen(viewModel: AdminCatalogViewModel = hiltViewModel()) {
    val state by viewModel.uiState.collectAsState()
    var fcFrontAr by remember { mutableStateOf("") }
    var fcFrontEn by remember { mutableStateOf("") }
    var fcBackAr by remember { mutableStateOf("") }
    var fcDisc by remember { mutableStateOf("Pathology") }

    FeatureShell(
        headingAr = "الإدارة المركزية والمحتوى البعيد",
        headingEn = "Future-Ready Feature Flags & Remote Catalog",
        descriptionAr = "تفعيل وتعطيل ميزات التطبيق وتحديث البطاقات والأسئلة عن بُعد دون الحاجة لإصدار تحديث جديد على المتجر."
    ) {
        val flags = state.config.featureFlags
        Text("نسخة الإعدادات: v${state.config.version} · بطاقات بعيدة: ${state.catalog.flashcardPacks.size}", color = MedAiCyanDeep, fontWeight = FontWeight.Bold, fontSize = 12.sp)
        Spacer(Modifier.height(8.dp))

        val toggles = listOf(
            Triple("المعلم الطبي الذكي", flags.aiTutor) { on: Boolean ->
                viewModel.toggleFeatureFlag { c -> c.copy(featureFlags = c.featureFlags.copy(aiTutor = on)) }
            },
            Triple("قارئ PDF", flags.pdfReader) { on: Boolean ->
                viewModel.toggleFeatureFlag { c -> c.copy(featureFlags = c.featureFlags.copy(pdfReader = on)) }
            },
            Triple("تحليل الصور التفاعلي", flags.imageAnalyzer) { on: Boolean ->
                viewModel.toggleFeatureFlag { c -> c.copy(featureFlags = c.featureFlags.copy(imageAnalyzer = on)) }
            },
            Triple("أسئلة MCQ", flags.mcqGenerator) { on: Boolean ->
                viewModel.toggleFeatureFlag { c -> c.copy(featureFlags = c.featureFlags.copy(mcqGenerator = on)) }
            },
            Triple("البطاقات (SM-2)", flags.flashcardsSm2) { on: Boolean ->
                viewModel.toggleFeatureFlag { c -> c.copy(featureFlags = c.featureFlags.copy(flashcardsSm2 = on)) }
            }
        )

        toggles.forEach { (label, checked, onChanged) ->
            Row(
                modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(label, color = MedAiNavy, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                Switch(checked = checked, onCheckedChange = onChanged)
            }
        }

        Spacer(Modifier.height(12.dp))
        Text("نشر بطاقة جديدة عن بُعد:", color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 14.sp)
        Spacer(Modifier.height(6.dp))
        OutlinedTextField(value = fcFrontAr, onValueChange = { fcFrontAr = it }, label = { Text("السؤال بالعربية") }, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(6.dp))
        OutlinedTextField(value = fcFrontEn, onValueChange = { fcFrontEn = it }, label = { Text("English Term") }, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(6.dp))
        OutlinedTextField(value = fcBackAr, onValueChange = { fcBackAr = it }, label = { Text("الإجابة") }, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(6.dp))
        OutlinedTextField(value = fcDisc, onValueChange = { fcDisc = it }, label = { Text("التخصص") }, modifier = Modifier.fillMaxWidth())
        Spacer(Modifier.height(10.dp))
        PrimaryActionButton(
            label = "نشر في الكتالوج البعيد",
            onClick = {
                viewModel.publishRemoteFlashcard(fcDisc, fcFrontAr, fcFrontEn, fcBackAr)
                fcFrontAr = ""
                fcFrontEn = ""
                fcBackAr = ""
            }
        )

        state.statusMessage?.let { msg ->
            Spacer(Modifier.height(8.dp))
            Text(msg, color = Color(0xFF065F46), fontSize = 12.sp, fontWeight = FontWeight.Bold)
        }
    }
}
