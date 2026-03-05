package com.claude.codeapp.data.model

import androidx.room.Entity
import androidx.room.PrimaryKey

/**
 * Message in a chat session. Maps to the five states:
 * idle, running, confirming, done, error
 */
@Entity(tableName = "messages")
data class Message(
    @PrimaryKey val id: String,
    val sessionId: String,
    val role: String, // "user" or "assistant"
    val text: String? = null,
    val images: List<String>? = null,
    val state: MessageState = MessageState.DONE,
    val steps: List<Step>? = null,
    val confirmId: String? = null,
    val confirmQuestion: String? = null,
    val confirmFiles: List<String>? = null,
    val resultSummary: String? = null,
    val resultFiles: List<FileChange>? = null,
    val errorMessage: String? = null,
    val createdAt: Long = System.currentTimeMillis(),
)

enum class MessageState {
    IDLE,
    RUNNING,
    CONFIRMING,
    DONE,
    ERROR,
}

data class Step(
    val action: String,
    val detail: String,
    val ts: Long,
)

data class FileChange(
    val path: String,
    val added: Int,
    val removed: Int,
    val preview: List<String>,
)

data class MessagePage(
    val messages: List<Message>,
    val total: Int,
    val page: Int,
    val pages: Int,
)
