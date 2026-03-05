package com.claude.codeapp.data.model

import com.google.gson.annotations.SerializedName

/**
 * WebSocket events from the server.
 * Parsed dynamically based on "type" field.
 */
data class WsEvent(
    val type: String,
    val sessionId: String? = null,

    // state event
    val state: String? = null,

    // step event
    val action: String? = null,
    val detail: String? = null,
    val ts: Long? = null,

    // confirm event
    val id: String? = null,
    val question: String? = null,
    val files: List<String>? = null,

    // result event
    val summary: String? = null,
    @SerializedName("files")
    val resultFiles: List<WsFileChange>? = null,

    // error / notify
    val message: String? = null,

    // raw
    val data: String? = null,
)

data class WsFileChange(
    val path: String,
    val added: Int,
    val removed: Int,
    val preview: List<String>,
)

// Auth models
data class LoginRequest(val username: String, val password: String)
data class LoginResponse(val token: String, val username: String)
data class AuthStatus(val hasUsers: Boolean, val loggedIn: Boolean, val username: String?)
data class ApiError(val error: String)
