package com.medai.app.data.repository

import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.medai.app.data.local.EncryptedSecureStorage
import com.medai.app.data.local.SettingsDataStore
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import javax.inject.Inject
import javax.inject.Singleton

data class FlashcardEntity(
    val id: String = "",
    val uid: String = "",
    val frontArabic: String = "",
    val frontEnglishTerm: String = "",
    val backArabic: String = "",
    val hintArabic: String = "",
    val category: String = "",
    val mastered: Boolean = false,
    val reviewCount: Int = 0,
    val easeFactor: Double = 2.5,
    val intervalDays: Int = 1,
    val repetitions: Int = 0,
    val nextReviewAt: Long = System.currentTimeMillis(),
    val lastReviewedAt: Long = System.currentTimeMillis(),
    val createdAt: Long = System.currentTimeMillis()
)

@Singleton
class FirebaseAuthRepository @Inject constructor(
    private val auth: FirebaseAuth,
    private val settingsDataStore: SettingsDataStore,
    private val secureStorage: EncryptedSecureStorage
) {
    val currentUser: FirebaseUser?
        get() = auth.currentUser

    val currentUserId: String
        get() = auth.currentUser?.uid ?: secureStorage.getOrCreateGuestClientId()

    val isSignedIn: Boolean
        get() = auth.currentUser != null

    fun observeAuthState(): Flow<FirebaseUser?> = callbackFlow {
        val listener = FirebaseAuth.AuthStateListener { firebaseAuth ->
            trySend(firebaseAuth.currentUser)
        }
        auth.addAuthStateListener(listener)
        trySend(auth.currentUser)
        awaitClose { auth.removeAuthStateListener(listener) }
    }

    suspend fun signInWithGoogleIdToken(idToken: String): FirebaseUser? {
        val credential = GoogleAuthProvider.getCredential(idToken, null)
        val result = auth.signInWithCredential(credential).await()
        val user = result.user
        if (user != null) {
            settingsDataStore.setActiveUserId(user.uid)
            secureStorage.saveLastSignedInUid(user.uid)
        }
        return user
    }

    suspend fun getIdToken(): String? {
        return auth.currentUser?.getIdToken(false)?.await()?.token
    }

    suspend fun signOut() {
        auth.signOut()
        val guestId = secureStorage.getOrCreateGuestClientId()
        settingsDataStore.setActiveUserId(guestId)
        secureStorage.saveLastSignedInUid(null)
    }
}

@Singleton
class FirestoreStudyRepository @Inject constructor(
    private val firestore: FirebaseFirestore,
    private val auth: FirebaseAuth
) {
    private fun userFlashcardsCollection() = auth.currentUser?.uid?.let { uid ->
        firestore.collection("users").document(uid).collection("flashcards")
    }

    fun observeFlashcards(): Flow<List<FlashcardEntity>> = callbackFlow {
        val col = userFlashcardsCollection()
        val uid = auth.currentUser?.uid
        if (col == null || uid == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }

        val registration = col
            .whereEqualTo("uid", uid)
            .orderBy("createdAt", Query.Direction.DESCENDING)
            .addSnapshotListener { snapshot, error ->
                if (error != null) {
                    close(error)
                    return@addSnapshotListener
                }
                val list = snapshot?.documents?.mapNotNull { doc ->
                    doc.toObject(FlashcardEntity::class.java)?.copy(id = doc.id)
                }.orEmpty()
                trySend(list)
            }

        awaitClose { registration.remove() }
    }

    suspend fun saveFlashcard(card: FlashcardEntity) {
        val uid = auth.currentUser?.uid ?: return
        val col = userFlashcardsCollection() ?: return
        val payload = hashMapOf(
            "uid" to uid,
            "frontArabic" to card.frontArabic.take(600),
            "frontEnglishTerm" to card.frontEnglishTerm.take(200),
            "backArabic" to card.backArabic.take(4000),
            "hintArabic" to card.hintArabic.take(500),
            "category" to card.category.take(100),
            "mastered" to card.mastered,
            "reviewCount" to card.reviewCount,
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
        col.add(payload).await()
    }

    suspend fun updateMastery(cardId: String, mastered: Boolean, nextReviewCount: Int) {
        val col = userFlashcardsCollection() ?: return
        col.document(cardId)
            .update(
                mapOf(
                    "mastered" to mastered,
                    "reviewCount" to nextReviewCount,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            .await()
    }

    suspend fun deleteFlashcard(cardId: String) {
        val col = userFlashcardsCollection() ?: return
        col.document(cardId).delete().await()
    }
}
