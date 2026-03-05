package com.claude.codeapp.data.model

data class Session(
    val id: String,
    val projectId: String,
    val createdAt: Long,
    val lastActivity: Long,
    val attached: Boolean,
    val state: String, // idle, running, confirming, done, error
    val stale: Boolean = false,
)

data class CreateSessionResponse(
    val sessionId: String,
)
