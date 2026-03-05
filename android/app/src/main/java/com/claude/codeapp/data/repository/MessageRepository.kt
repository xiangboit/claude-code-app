package com.claude.codeapp.data.repository

import com.claude.codeapp.data.api.ApiService
import com.claude.codeapp.data.db.MessageDao
import com.claude.codeapp.data.db.MessageEntity
import com.claude.codeapp.data.model.MessagePage
import kotlinx.coroutines.flow.Flow
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class MessageRepository @Inject constructor(
    private val api: ApiService,
    private val messageDao: MessageDao,
) {
    fun getLocalMessages(sessionId: String): Flow<List<MessageEntity>> {
        return messageDao.getBySession(sessionId)
    }

    suspend fun fetchHistory(sessionId: String, page: Int = 1): Result<MessagePage> {
        return try {
            val response = api.getHistory(sessionId, page)
            if (response.isSuccessful) {
                Result.success(response.body()!!)
            } else {
                Result.failure(Exception("获取历史失败"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun cacheMessage(entity: MessageEntity) {
        messageDao.insert(entity)
    }
}
