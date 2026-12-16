package com.medai.app.data.local

import androidx.room.ColumnInfo
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "saved_pdfs")
data class SavedPdfEntity(
    @PrimaryKey val id: String,
    val userId: String,
    val fileName: String,
    val localFilePath: String,
    val lectureTitleArabic: String,
    val lectureTitleEnglish: String,
    val subjectArea: String,
    val analysisJson: String,
    val savedAt: Long
)

@Entity(tableName = "saved_explanations")
data class SavedExplanationEntity(
    @PrimaryKey val id: String,
    val userId: String,
    val question: String,
    val topicTitleArabic: String,
    val topicTitleEnglish: String,
    val subject: String,
    val explanationArabic: String,
    val clinicalPearl: String,
    val keyTermsJson: String,
    val savedAt: Long
)

@Entity(tableName = "saved_summaries")
data class SavedSummaryEntity(
    @PrimaryKey val id: String,
    val userId: String,
    val titleArabic: String,
    val titleEnglish: String,
    val summaryJson: String,
    val savedAt: Long
)

@Entity(tableName = "saved_images")
data class SavedImageEntity(
    @PrimaryKey val id: String,
    val userId: String,
    val titleArabic: String,
    val titleEnglish: String,
    val discipline: String,
    val imageCategory: String,
    val localImagePath: String,
    val analysisJson: String,
    val savedAt: Long
)

@Entity(tableName = "quiz_history")
data class QuizHistoryEntity(
    @PrimaryKey val id: String,
    val userId: String,
    val topic: String,
    val difficulty: String,
    val questionsJson: String,
    val answersJson: String,
    val correctCount: Int,
    val totalCount: Int,
    val savedAt: Long
)

@Entity(tableName = "local_flashcards")
data class LocalFlashcardEntity(
    @PrimaryKey val id: String,
    val userId: String,
    val frontArabic: String,
    val frontEnglishTerm: String,
    val backArabic: String,
    val hintArabic: String,
    val category: String,
    val mastered: Boolean,
    val reviewCount: Int,
    @ColumnInfo(defaultValue = "2.5") val easeFactor: Double = 2.5,
    @ColumnInfo(defaultValue = "1") val intervalDays: Int = 1,
    @ColumnInfo(defaultValue = "0") val repetitions: Int = 0,
    @ColumnInfo(defaultValue = "0") val nextReviewAt: Long = 0L,
    @ColumnInfo(defaultValue = "0") val lastReviewedAt: Long = 0L,
    val createdAt: Long
)

@Entity(tableName = "sync_queue")
data class SyncQueueEntity(
    @PrimaryKey val id: String,
    val userId: String,
    val kind: String,
    val targetId: String,
    val payloadJson: String,
    val status: String, // "pending" | "failed"
    val errorMessage: String? = null,
    val createdAt: Long
)

@Entity(tableName = "remote_catalog_cache")
data class RemoteCatalogCacheEntity(
    @PrimaryKey val cacheKey: String,
    val payloadJson: String,
    val updatedAt: Long
)

@Dao
interface MedAiOfflineDao {
    @Query("SELECT * FROM saved_pdfs WHERE userId = :userId ORDER BY savedAt DESC")
    fun observePdfs(userId: String): Flow<List<SavedPdfEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertPdf(item: SavedPdfEntity)

    @Query("DELETE FROM saved_pdfs WHERE id = :id")
    suspend fun deletePdf(id: String)

    @Query("SELECT * FROM saved_explanations WHERE userId = :userId ORDER BY savedAt DESC")
    fun observeExplanations(userId: String): Flow<List<SavedExplanationEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertExplanation(item: SavedExplanationEntity)

    @Query("DELETE FROM saved_explanations WHERE id = :id")
    suspend fun deleteExplanation(id: String)

    @Query("SELECT * FROM saved_summaries WHERE userId = :userId ORDER BY savedAt DESC")
    fun observeSummaries(userId: String): Flow<List<SavedSummaryEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSummary(item: SavedSummaryEntity)

    @Query("DELETE FROM saved_summaries WHERE id = :id")
    suspend fun deleteSummary(id: String)

    @Query("SELECT * FROM saved_images WHERE userId = :userId ORDER BY savedAt DESC")
    fun observeImages(userId: String): Flow<List<SavedImageEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertImage(item: SavedImageEntity)

    @Query("DELETE FROM saved_images WHERE id = :id")
    suspend fun deleteImage(id: String)

    @Query("SELECT * FROM quiz_history WHERE userId = :userId ORDER BY savedAt DESC")
    fun observeQuizHistory(userId: String): Flow<List<QuizHistoryEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertQuizHistory(item: QuizHistoryEntity)

    @Query("DELETE FROM quiz_history WHERE id = :id")
    suspend fun deleteQuizHistory(id: String)

    @Query("SELECT * FROM local_flashcards WHERE userId = :userId ORDER BY createdAt DESC")
    fun observeFlashcards(userId: String): Flow<List<LocalFlashcardEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertFlashcards(items: List<LocalFlashcardEntity>)

    @Query("DELETE FROM local_flashcards WHERE id = :id")
    suspend fun deleteFlashcard(id: String)

    @Query("SELECT * FROM sync_queue WHERE userId = :userId ORDER BY createdAt ASC")
    fun observeSyncQueue(userId: String): Flow<List<SyncQueueEntity>>

    @Query("SELECT * FROM sync_queue ORDER BY createdAt ASC")
    suspend fun getAllPendingSync(): List<SyncQueueEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSyncTask(task: SyncQueueEntity)

    @Query("DELETE FROM sync_queue WHERE id = :id")
    suspend fun deleteSyncTask(id: String)

    @Query("SELECT * FROM remote_catalog_cache WHERE cacheKey = :key LIMIT 1")
    suspend fun getCache(key: String): RemoteCatalogCacheEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun putCache(cache: RemoteCatalogCacheEntity)
}

@Database(
    entities = [
        SavedPdfEntity::class,
        SavedExplanationEntity::class,
        SavedSummaryEntity::class,
        SavedImageEntity::class,
        QuizHistoryEntity::class,
        LocalFlashcardEntity::class,
        SyncQueueEntity::class,
        RemoteCatalogCacheEntity::class
    ],
    version = 2,
    exportSchema = false
)
abstract class MedAiDatabase : RoomDatabase() {
    abstract fun offlineDao(): MedAiOfflineDao

    companion object {
        /**
         * Versioned SQLite migration preserving existing v1 tables while adding SM-2 fields
         * and remote_catalog_cache in v2.
         */
        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    "ALTER TABLE local_flashcards ADD COLUMN easeFactor REAL NOT NULL DEFAULT 2.5"
                )
                db.execSQL(
                    "ALTER TABLE local_flashcards ADD COLUMN intervalDays INTEGER NOT NULL DEFAULT 1"
                )
                db.execSQL(
                    "ALTER TABLE local_flashcards ADD COLUMN repetitions INTEGER NOT NULL DEFAULT 0"
                )
                db.execSQL(
                    "ALTER TABLE local_flashcards ADD COLUMN nextReviewAt INTEGER NOT NULL DEFAULT 0"
                )
                db.execSQL(
                    "ALTER TABLE local_flashcards ADD COLUMN lastReviewedAt INTEGER NOT NULL DEFAULT 0"
                )
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS remote_catalog_cache (
                        cacheKey TEXT NOT NULL PRIMARY KEY,
                        payloadJson TEXT NOT NULL,
                        updatedAt INTEGER NOT NULL
                    )
                    """.trimIndent()
                )
            }
        }
    }
}
