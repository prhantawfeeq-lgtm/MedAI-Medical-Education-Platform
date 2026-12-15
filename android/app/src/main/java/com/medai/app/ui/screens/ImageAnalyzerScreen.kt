package com.medai.app.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import coil.compose.AsyncImage
import com.medai.app.ui.theme.MedAiBorder
import com.medai.app.ui.theme.MedAiCyan
import com.medai.app.ui.theme.MedAiCyanDeep
import com.medai.app.ui.theme.MedAiCyanSurface
import com.medai.app.ui.theme.MedAiNavy
import com.medai.app.ui.theme.MedAiWhite
import com.medai.app.ui.viewmodel.ImageAnalyzerViewModel

@Composable
fun ImageAnalyzerScreen(viewModel: ImageAnalyzerViewModel = hiltViewModel()) {
    val context = LocalContext.current
    val state by viewModel.uiState.collectAsState()
    val revealedOspe = remember { mutableStateMapOf<Int, Boolean>() }

    val imagePicker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) viewModel.loadPickedImage(context, uri)
    }

    val disciplines = listOf(
        "anatomy" to "Anatomy التشريح",
        "histology" to "Histology الأنسجة",
        "parasitology" to "Parasitology الطفيليات",
        "pathology" to "Pathology علم الأمراض"
    )

    FeatureShell(
        headingAr = "محلل الصور الطبية التفاعلي",
        headingEn = "Anatomy · Histology · Parasitology · Pathology",
        descriptionAr = "تحليل الصور والعينات الطبية مع مؤشرات رقمية تفاعلية، تكبير الصورة، تصنيف نوع الصورة، وأسئلة OSPE."
    ) {
        if (!state.isOnline) {
            OfflineNoticeBanner("تحليل الصور بالذكاء الاصطناعي يتطلب اتصالاً بالإنترنت.")
            Spacer(Modifier.height(10.dp))
        }

        LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items(disciplines) { (id, label) ->
                OutlinedButton(onClick = { viewModel.selectDiscipline(id) }) {
                    Text(
                        text = label,
                        fontSize = 12.sp,
                        fontWeight = if (state.discipline == id) FontWeight.Bold else FontWeight.Normal,
                        color = if (state.discipline == id) MedAiCyanDeep else MedAiNavy
                    )
                }
            }
        }

        Spacer(Modifier.height(10.dp))

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(
                onClick = {
                    imagePicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                },
                modifier = Modifier.weight(1f)
            ) {
                Text("رفع صورة من الجهاز", fontWeight = FontWeight.Bold, fontSize = 12.sp)
            }
            OutlinedButton(onClick = { viewModel.adjustZoom(0.3f) }) { Text("+ تكبير", fontSize = 12.sp) }
            OutlinedButton(onClick = { viewModel.adjustZoom(-0.3f) }) { Text("- تصغير", fontSize = 12.sp) }
        }

        if (state.analysis?.structures?.isNotEmpty() == true) {
            Spacer(Modifier.height(6.dp))
            OutlinedButton(onClick = { viewModel.togglePins() }) {
                Text(if (state.showPins) "عرض الصورة الأصلية" else "إظهار المؤشرات التفاعلية", fontSize = 12.sp)
            }
        }

        if (state.uploadedImageUri != null) {
            Spacer(Modifier.height(10.dp))
            BoxWithConstraints(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(240.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(Color(0xFFF1F5F9))
            ) {
                val widthDp = maxWidth
                val heightDp = maxHeight
                AsyncImage(
                    model = state.uploadedImageUri,
                    contentDescription = "Medical specimen",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(240.dp)
                        .graphicsLayer(scaleX = state.zoomScale, scaleY = state.zoomScale)
                )
                if (state.showPins) {
                    state.analysis?.structures?.forEach { st ->
                        val xOffset = widthDp * (st.xPercent.coerceIn(8f, 92f) / 100f) - 14.dp
                        val yOffset = heightDp * (st.yPercent.coerceIn(10f, 90f) / 100f) - 14.dp
                        val selected = state.selectedPinNumber == st.pinNumber
                        Box(
                            modifier = Modifier
                                .offset(x = xOffset, y = yOffset)
                                .size(28.dp)
                                .clip(CircleShape)
                                .background(if (selected) MedAiCyan else MedAiNavy)
                                .clickable { viewModel.selectPin(st.pinNumber) },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = st.pinNumber.toString(),
                                color = if (selected) MedAiNavy else MedAiWhite,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }
                }
            }
        } else {
            Spacer(Modifier.height(8.dp))
            Text(
                text = "العينة المرجعية النشطة: ${state.selectedSpecimenId.ifBlank { "عينة مرجعية" }} (يمكنك التبديل حسب التخصص أو رفع صورتك)",
                color = MedAiCyanDeep,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold
            )
        }

        Spacer(Modifier.height(10.dp))
        OutlinedTextField(
            value = state.question,
            onValueChange = { viewModel.onQuestionChanged(it) },
            label = { Text("سؤال اختياري حول الصورة أو الشريحة") },
            modifier = Modifier.fillMaxWidth()
        )
        Spacer(Modifier.height(12.dp))
        PrimaryActionButton(
            label = if (state.isLoading) "جارٍ تحليل التراكيب..." else "تحليل الصورة وشرح التراكيب",
            enabled = !state.isLoading && state.isOnline,
            onClick = { viewModel.analyzeImage() }
        )

        if (state.isLoading) {
            Spacer(Modifier.height(8.dp))
            LoadingProgressRow(state.retryStatusText ?: "جارٍ التعرف على التراكيب الطبية...")
        }

        state.errorMessage?.let { err ->
            Spacer(Modifier.height(8.dp))
            ErrorRetryCard(errorMsg = err, retainedInput = null, onRetry = null, isLoading = false)
        }

        state.analysis?.let { analysis ->
            val categoryLabel = when (analysis.imageCategory) {
                "real_clinical" -> "صورة سريرية حقيقية"
                "real_scientific" -> "صورة علمية حقيقية"
                "educational_diagram" -> "مخطط تعليمي"
                else -> "رسم توضيحي بالذكاء الاصطناعي"
            }

            Spacer(Modifier.height(14.dp))
            Card(
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiNavy)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                    Text("$categoryLabel · ${analysis.modalityOrStain}", color = MedAiCyan, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    Text(analysis.specimenTitleArabic, color = MedAiWhite, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold)
                    Text(analysis.specimenTitleEnglish, color = MedAiWhite.copy(alpha = 0.8f), fontSize = 12.sp)
                    Spacer(Modifier.height(6.dp))
                    Text(analysis.overviewArabic, color = MedAiWhite.copy(alpha = 0.9f), fontSize = 13.sp)
                    Spacer(Modifier.height(10.dp))
                    Button(
                        onClick = { viewModel.saveOffline() },
                        enabled = !state.savedOffline,
                        colors = ButtonDefaults.buttonColors(containerColor = MedAiCyan, contentColor = MedAiNavy)
                    ) {
                        Text(if (state.savedOffline) "محفوظة دون إنترنت" else "حفظ الصورة والتحليل أوفلاين", fontWeight = FontWeight.Bold)
                    }
                }
            }

            Spacer(Modifier.height(10.dp))
            analysis.structures.forEach { st ->
                val isSelected = state.selectedPinNumber == st.pinNumber
                Card(
                    shape = RoundedCornerShape(12.dp),
                    colors = CardDefaults.cardColors(
                        containerColor = if (isSelected) MedAiCyanSurface else MedAiWhite
                    ),
                    border = BorderStroke(if (isSelected) 2.dp else 1.dp, if (isSelected) MedAiCyan else MedAiBorder),
                    modifier = Modifier.padding(bottom = 8.dp).clickable { viewModel.selectPin(st.pinNumber) }
                ) {
                    Column(modifier = Modifier.fillMaxWidth().padding(12.dp)) {
                        Text("${st.pinNumber}. ${st.nameArabic} (${st.nameEnglish})", color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Spacer(Modifier.height(4.dp))
                        Text("الموقع: ${st.visualLocationArabic}", color = MedAiNavy, fontSize = 12.sp)
                        Text("الأهمية: ${st.functionOrSignificanceArabic}", color = MedAiCyanDeep, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            if (analysis.ospeQuestions.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                Text("أسئلة OSPE العملية:", color = MedAiNavy, fontWeight = FontWeight.ExtraBold, fontSize = 14.sp)
                Spacer(Modifier.height(6.dp))
                analysis.ospeQuestions.forEachIndexed { idx, ospe ->
                    val open = revealedOspe[idx] == true
                    Card(
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(containerColor = MedAiCyanSurface),
                        modifier = Modifier.padding(bottom = 8.dp)
                    ) {
                        Column(modifier = Modifier.fillMaxWidth().padding(12.dp)) {
                            Text(ospe.questionArabic, color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Spacer(Modifier.height(6.dp))
                            OutlinedButton(onClick = { revealedOspe[idx] = !open }) {
                                Text(if (open) "إخفاء الإجابة" else "عرض الإجابة النموذجية", fontSize = 11.sp)
                            }
                            if (open) {
                                Spacer(Modifier.height(4.dp))
                                Text("الإجابة: ${ospe.modelAnswerArabic}", color = Color(0xFF065F46), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                Text("العلامة المفتاحية: ${ospe.keyFindingArabic}", color = MedAiCyanDeep, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }
    }
}
