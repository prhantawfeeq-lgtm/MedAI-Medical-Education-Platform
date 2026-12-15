package com.medai.app.di

import android.content.Context
import androidx.room.Room
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.jakewharton.retrofit2.converter.kotlinx.serialization.asConverterFactory
import com.medai.app.BuildConfig
import com.medai.app.data.local.EncryptedSecureStorage
import com.medai.app.data.local.MedAiDatabase
import com.medai.app.data.local.MedAiOfflineDao
import com.medai.app.data.remote.FirebaseAuthInterceptor
import com.medai.app.data.remote.MedAiApiService
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.tasks.await
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import java.util.concurrent.TimeUnit
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AppModules {

    @Provides
    @Singleton
    fun provideJson(): Json = Json {
        ignoreUnknownKeys = true
        encodeDefaults = true
        isLenient = true
    }

    @Provides
    @Singleton
    fun provideFirebaseAuth(): FirebaseAuth = FirebaseAuth.getInstance()

    @Provides
    @Singleton
    fun provideFirebaseFirestore(): FirebaseFirestore = FirebaseFirestore.getInstance()

    @Provides
    @Singleton
    fun provideOkHttpClient(
        auth: FirebaseAuth,
        secureStorage: EncryptedSecureStorage
    ): OkHttpClient {
        val interceptor = FirebaseAuthInterceptor(
            tokenProvider = {
                runBlocking {
                    runCatching { auth.currentUser?.getIdToken(false)?.await()?.token }.getOrNull()
                }
            },
            userIdProvider = {
                auth.currentUser?.uid ?: secureStorage.getOrCreateGuestClientId()
            }
        )

        return OkHttpClient.Builder()
            .addInterceptor(interceptor)
            .connectTimeout(25, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .writeTimeout(60, TimeUnit.SECONDS)
            .build()
    }

    @Provides
    @Singleton
    fun provideRetrofit(client: OkHttpClient, json: Json): Retrofit {
        return Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL)
            .client(client)
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
            .build()
    }

    @Provides
    @Singleton
    fun provideMedAiApiService(retrofit: Retrofit): MedAiApiService {
        return retrofit.create(MedAiApiService::class.java)
    }

    @Provides
    @Singleton
    fun provideMedAiDatabase(@ApplicationContext context: Context): MedAiDatabase {
        return Room.databaseBuilder(
            context,
            MedAiDatabase::class.java,
            "medai_offline_v2.db"
        )
            .addMigrations(MedAiDatabase.MIGRATION_1_2)
            .build()
    }

    @Provides
    @Singleton
    fun provideOfflineDao(db: MedAiDatabase): MedAiOfflineDao = db.offlineDao()
}
