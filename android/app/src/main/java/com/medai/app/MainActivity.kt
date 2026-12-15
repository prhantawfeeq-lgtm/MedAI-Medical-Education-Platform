package com.medai.app

import android.app.Application
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.hilt.work.HiltWorkerFactory
import androidx.work.Configuration
import com.medai.app.ui.navigation.MedAiNavGraph
import com.medai.app.ui.theme.MedAiTheme
import dagger.hilt.android.AndroidEntryPoint
import dagger.hilt.android.HiltAndroidApp
import javax.inject.Inject

@HiltAndroidApp
class MedAiApplication : Application(), Configuration.Provider {
    @Inject
    lateinit var workerFactory: HiltWorkerFactory

    override val workManagerConfiguration: Configuration
        get() = Configuration.Builder()
            .setWorkerFactory(workerFactory)
            .build()
}

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val initialRoute = intent?.getStringExtra("medai_target_route")
        val openedNotifId = intent?.getStringExtra("medai_notification_id")
        setContent {
            MedAiTheme {
                MedAiNavGraph(
                    initialRoute = initialRoute,
                    openedNotificationId = openedNotifId
                )
            }
        }
    }
}
