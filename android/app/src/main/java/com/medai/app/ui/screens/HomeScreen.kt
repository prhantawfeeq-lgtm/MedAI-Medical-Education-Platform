package com.medai.app.ui.screens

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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.medai.app.ui.navigation.MedAiRoute
import com.medai.app.ui.theme.MedAiBorder
import com.medai.app.ui.theme.MedAiCyan
import com.medai.app.ui.theme.MedAiCyanDeep
import com.medai.app.ui.theme.MedAiCyanSurface
import com.medai.app.ui.theme.MedAiNavy
import com.medai.app.ui.theme.MedAiWhite

private data class FeatureTile(
    val route: String,
    val titleAr: String,
    val titleEn: String,
    val subtitleAr: String
)

private val featureTiles = listOf(
    FeatureTile(MedAiRoute.Tutor.route, "المعلم الطبي الذكي", "AI Medical Tutor", "شرح الأسئلة الطبية بالعربية مع المصطلحات الإنجليزية"),
    FeatureTile(MedAiRoute.PdfReader.route, "قارئ محاضرات PDF", "PDF Lecture Reader", "رفع المحاضرات وشرحها قسماً تلو الآخر"),
    FeatureTile(MedAiRoute.ImageAnalyzer.route, "محلل الصور الطبية", "Medical Image Analyzer", "تحليل صور التشريح والأنسجة والطفيليات"),
    FeatureTile(MedAiRoute.McqGenerator.route, "مولّد أسئلة MCQ", "MCQ Generator", "أسئلة اختيار من متعدد مع تفسير كل خيار"),
    FeatureTile(MedAiRoute.Summarizer.route, "ملخّص المحاضرات", "Lecture Summarizer", "ملخصات منظمة ونقاط امتحانية مركزة"),
    FeatureTile(MedAiRoute.Flashcards.route, "البطاقات التعليمية", "Flashcards", "توليد وحفظ بطاقات المراجعة الطبية"),
    FeatureTile(MedAiRoute.VoiceLearning.route, "التعلّم الصوتي", "Voice Learning", "طرح الأسئلة صوتياً وسماع الإجابات"),
    FeatureTile(MedAiRoute.SmartMemory.route, "الذاكرة الذكية والربط السريري", "Smart Memory", "التكرار المتباعد والتذكيرات وسيناريوهات الربط السريري"),
    FeatureTile(MedAiRoute.OfflineVault.route, "الدراسة دون إنترنت", "Offline Vault", "تصفح PDF والشروحات والصور والبطاقات المحفوظة في Room"),
    FeatureTile(MedAiRoute.Subscription.route, "الاشتراكات والوصول المجاني لليمن", "Plans & Google Play", "باقات Free/Pro/Premium وسياسة اليمن المجانية والرصيد اليومي"),
    FeatureTile(MedAiRoute.LanguageSettings.route, "اللغات العالمية (6+ لغات)", "Multilingual Settings", "تغيير لغة الواجهة ولغة الشرح ولغة المصطلحات بشكل مستقل"),
    FeatureTile(MedAiRoute.AdminCatalog.route, "الإدارة المركزية للمحتوى", "Admin & Feature Flags", "تفعيل الميزات وتحديث الأسئلة والبطاقات عن بُعد")
)

@Composable
fun HomeScreen(onNavigate: (String) -> Unit) {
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
                    Text(
                        text = "MedAI — التعليم الطبي الذكي",
                        color = MedAiCyan,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "ادرس الطب بالعربية مع المصطلحات الإنجليزية المعتمدة",
                        color = MedAiWhite,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Spacer(Modifier.height(14.dp))
                    Button(
                        onClick = { onNavigate(MedAiRoute.Tutor.route) },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MedAiCyan,
                            contentColor = MedAiNavy
                        ),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Text("ابدأ مع المعلم الطبي", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        item {
            EducationalDisclaimerCard()
        }

        items(featureTiles) { tile ->
            Card(
                onClick = { onNavigate(tile.route) },
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiWhite),
                border = BorderStroke(1.dp, MedAiBorder)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = tile.titleAr,
                            color = MedAiNavy,
                            fontWeight = FontWeight.Bold,
                            fontSize = 16.sp
                        )
                        Text(
                            text = tile.titleEn,
                            color = MedAiCyanDeep,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 12.sp
                        )
                    }
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = tile.subtitleAr,
                        color = MedAiNavy.copy(alpha = 0.72f),
                        fontSize = 13.sp
                    )
                }
            }
        }
    }
}

@Composable
fun EducationalDisclaimerCard() {
    Card(
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MedAiCyanSurface),
        border = BorderStroke(1.dp, MedAiCyan.copy(alpha = 0.4f))
    ) {
        Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
            Text(
                text = "تنبيه تعليمي — Medical Education Only",
                color = MedAiNavy,
                fontWeight = FontWeight.Bold,
                fontSize = 13.sp
            )
            Spacer(Modifier.height(4.dp))
            Text(
                text = "هذا التطبيق مخصص للتعليم الطبي الأكاديمي والمراجعة فقط، ولا يُستخدم للتشخيص السريري أو وصف العلاج.",
                color = MedAiNavy.copy(alpha = 0.85f),
                fontSize = 12.sp
            )
        }
    }
}
