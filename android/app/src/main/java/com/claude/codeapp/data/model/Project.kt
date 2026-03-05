package com.claude.codeapp.data.model

data class Project(
    val id: String,
    val name: String,
    val path: String,
    val use_count: Int = 0,
    val last_used_at: Long = 0,
    val active_sessions: Int = 0,
)
