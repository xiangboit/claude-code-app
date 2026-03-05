package com.claude.codeapp.data.repository

import com.claude.codeapp.data.api.ApiService
import com.claude.codeapp.data.model.Session
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class SessionRepository @Inject constructor(
    private val api: ApiService,
) {
    suspend fun getSessions(): Result<List<Session>> {
        return try {
            val response = api.getSessions()
            if (response.isSuccessful) {
                Result.success(response.body() ?: emptyList())
            } else {
                Result.failure(Exception("获取会话列表失败"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun createSession(projectId: String, resume: Boolean = false): Result<String> {
        return try {
            val body = mutableMapOf<String, Any>("projectId" to projectId)
            if (resume) body["resume"] = true
            val response = api.createSession(body)
            if (response.isSuccessful) {
                Result.success(response.body()!!.sessionId)
            } else {
                Result.failure(Exception(response.errorBody()?.string() ?: "创建会话失败"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun deleteSession(id: String): Result<Unit> {
        return try {
            api.deleteSession(id)
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun sendMessage(sessionId: String, text: String?, images: List<String>? = null): Result<Unit> {
        return try {
            val body = mutableMapOf<String, Any?>()
            text?.let { body["text"] = it }
            images?.let { body["images"] = it }
            api.sendMessage(sessionId, body)
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun stopSession(sessionId: String): Result<Unit> {
        return try {
            api.stopSession(sessionId)
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun confirmSession(sessionId: String, accept: Boolean, acceptAll: Boolean = false): Result<Unit> {
        return try {
            api.confirmSession(sessionId, mapOf("accept" to accept, "acceptAll" to acceptAll))
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
