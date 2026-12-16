package com.medai.app.ui.screens

import android.app.Activity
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.hilt.navigation.compose.hiltViewModel
import com.medai.app.i18n.MedAiLocalization
import com.medai.app.ui.theme.MedAiBorder
import com.medai.app.ui.theme.MedAiCyan
import com.medai.app.ui.theme.MedAiCyanDeep
import com.medai.app.ui.theme.MedAiCyanSurface
import com.medai.app.ui.theme.MedAiNavy
import com.medai.app.ui.theme.MedAiWhite
import com.medai.app.ui.viewmodel.LanguageAndSubscriptionViewModel

@Composable
fun LanguageSettingsScreen(
    viewModel: LanguageAndSubscriptionViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsState()
    val strings = MedAiLocalization.stringsFor(state.uiLanguage)
    val langs = if (state.supportedLanguages.isNotEmpty()) {
        state.supportedLanguages.filter { it.enabled }.map {
            MedAiLocalization.defaultLanguages.find { d -> d.code == it.code }
                ?: com.medai.app.i18n.MedAiLanguageOption(
                    code = it.code,
                    nativeName = it.nativeName,
                    englishName = it.englishName,
                    isRtl = it.direction == "rtl"
                )
        }
    } else {
        MedAiLocalization.defaultLanguages
    }

    FeatureShell(
        headingAr = strings.navLanguages,
        headingEn = "Independent UI, AI Explanation & Terminology Languages",
        descriptionAr = "اختر لغة الواجهة ولغة الشرح ولغة المصطلحات الطبية بشكل مستقل مع الحفاظ على سياق الحوار."
    ) {
        Text(strings.uiLanguageTitle, color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 14.sp)
        Spacer(Modifier.height(6.dp))
        langs.chunked(3).forEach { row ->
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { lang ->
                    val selected = state.uiLanguage == lang.code
                    OutlinedButton(
                        onClick = { viewModel.setUiLanguage(lang.code) },
                        modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = if (selected) MedAiNavy else MedAiWhite,
                            contentColor = if (selected) MedAiWhite else MedAiNavy
                        )
                    ) {
                        Text(lang.nativeName, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
            Spacer(Modifier.height(6.dp))
        }

        Spacer(Modifier.height(10.dp))
        Text(strings.aiExplanationLanguageTitle, color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 14.sp)
        Spacer(Modifier.height(6.dp))
        langs.chunked(3).forEach { row ->
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { lang ->
                    val selected = state.explanationLanguage == lang.code
                    OutlinedButton(
                        onClick = { viewModel.setExplanationLanguage(lang.code) },
                        modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = if (selected) MedAiCyanDeep else MedAiWhite,
                            contentColor = if (selected) MedAiWhite else MedAiNavy
                        )
                    ) {
                        Text(lang.nativeName, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
            Spacer(Modifier.height(6.dp))
        }

        Spacer(Modifier.height(10.dp))
        Text(strings.termLanguageTitle, color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 14.sp)
        Spacer(Modifier.height(6.dp))
        langs.chunked(3).forEach { row ->
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { lang ->
                    val selected = state.termLanguage == lang.code
                    OutlinedButton(
                        onClick = { viewModel.setTermLanguage(lang.code) },
                        modifier = Modifier.weight(1f),
                        colors = ButtonDefaults.outlinedButtonColors(
                            containerColor = if (selected) MedAiNavy else MedAiWhite,
                            contentColor = if (selected) MedAiWhite else MedAiNavy
                        )
                    ) {
                        Text(lang.englishName, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }
            Spacer(Modifier.height(6.dp))
        }

        Row(
            modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(strings.bilingualTermsLabel, color = MedAiNavy, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
            Switch(
                checked = state.bilingualTerms,
                onCheckedChange = { viewModel.setBilingualTerms(it) }
            )
        }
    }
}

@Composable
fun SubscriptionScreen(
    viewModel: LanguageAndSubscriptionViewModel = hiltViewModel()
) {
    val state by viewModel.uiState.collectAsState()
    val strings = MedAiLocalization.stringsFor(state.uiLanguage)
    val context = LocalContext.current
    val activity = context as? Activity
    var countryInput by remember { mutableStateOf("YE") }
    var yearlyCycle by remember { mutableStateOf(false) }

    FeatureShell(
        headingAr = strings.navSubscriptions,
        headingEn = "Global Plans, Google Play Billing & Yemen Free Access",
        descriptionAr = "خطط مرنة بعملات محلية مع سياسة الوصول المجاني لليمن وحماية تكلفة الذكاء الاصطناعي على الخادم."
    ) {
        val entitlement = state.entitlement
        val quota = state.quota

        if (entitlement?.yemenFreeAccessActive == true) {
            Card(
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color(0xFFECFDF5)),
                border = BorderStroke(1.dp, Color(0xFF10B981))
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                    Text(strings.yemenFreeTitle, color = Color(0xFF065F46), fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    Spacer(Modifier.height(4.dp))
                    Text(strings.yemenFreeDesc, color = Color(0xFF065F46), fontSize = 12.sp)
                    if (entitlement.travelGraceActive) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            "${strings.travelGraceTitle}: ${entitlement.travelGraceDaysRemaining}d",
                            color = MedAiCyanDeep,
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.sp
                        )
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
        }

        Card(
            shape = RoundedCornerShape(14.dp),
            colors = CardDefaults.cardColors(containerColor = MedAiCyanSurface),
            border = BorderStroke(1.dp, MedAiBorder)
        ) {
            Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                Text(strings.dailyQuotaLabel, color = MedAiNavy, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Text(
                    text = "${quota?.requestsToday ?: 0} / ${quota?.dailyLimit ?: entitlement?.dailyAiLimit ?: 10}",
                    color = MedAiCyanDeep,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 16.sp
                )
            }
        }

        Spacer(Modifier.height(10.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = countryInput,
                onValueChange = { countryInput = it.uppercase().take(2) },
                label = { Text("ISO Country (YE/US/SA/CN)") },
                modifier = Modifier.weight(1f)
            )
            Button(
                onClick = { viewModel.checkCountryAvailability(countryInput) },
                colors = ButtonDefaults.buttonColors(containerColor = MedAiNavy, contentColor = MedAiWhite)
            ) {
                Text(strings.checkCountryBtn, fontSize = 12.sp)
            }
        }

        state.countryAvailability?.let { avail ->
            Spacer(Modifier.height(8.dp))
            Text(
                text = "${avail.countryNameEn} (${avail.countryCode}): ${avail.note}",
                color = MedAiNavy,
                fontSize = 12.sp
            )
        }

        Spacer(Modifier.height(10.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { yearlyCycle = false }) {
                Text("Monthly", fontWeight = if (!yearlyCycle) FontWeight.Bold else FontWeight.Normal)
            }
            OutlinedButton(onClick = { yearlyCycle = true }) {
                Text("Yearly (-33%)", fontWeight = if (yearlyCycle) FontWeight.Bold else FontWeight.Normal)
            }
        }

        Spacer(Modifier.height(10.dp))
        state.plans.forEach { plan ->
            val price = plan.currencyOverrides[state.selectedCurrency] ?: plan.currencyOverrides["USD"]
            val amount = if (entitlement?.yemenFreeAccessActive == true) {
                0.0
            } else if (yearlyCycle) {
                price?.yearlyAmount ?: plan.yearlyUsd
            } else {
                price?.monthlyAmount ?: plan.monthlyUsd
            }
            val symbol = price?.symbol ?: "$"
            val productId = if (yearlyCycle) plan.playProductIds.yearly else plan.playProductIds.monthly

            Card(
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = MedAiWhite),
                border = BorderStroke(1.dp, MedAiBorder),
                modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)
            ) {
                Column(modifier = Modifier.fillMaxWidth().padding(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = plan.name[state.uiLanguage] ?: plan.name["en"] ?: plan.id,
                            color = MedAiNavy,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp
                        )
                        Text(
                            text = "$symbol$amount",
                            color = MedAiCyanDeep,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 15.sp
                        )
                    }
                    Text("Daily AI Limit: ${plan.dailyAiLimit}", color = MedAiNavy.copy(alpha = 0.7f), fontSize = 12.sp)
                    if (productId.isNotBlank() && entitlement?.yemenFreeAccessActive != true && activity != null) {
                        Spacer(Modifier.height(8.dp))
                        Button(
                            onClick = { viewModel.startPlaySubscriptionPurchase(activity, productId) },
                            colors = ButtonDefaults.buttonColors(containerColor = MedAiCyan, contentColor = MedAiNavy)
                        ) {
                            Text("Google Play ($productId)", fontWeight = FontWeight.Bold, fontSize = 12.sp)
                        }
                    }
                }
            }
        }

        state.statusMessage?.let { msg ->
            Spacer(Modifier.height(8.dp))
            Text(msg, color = MedAiCyanDeep, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}
