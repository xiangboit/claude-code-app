package com.claude.codeapp.data.repository

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.claude.codeapp.data.api.ApiService
import com.claude.codeapp.data.model.LoginRequest
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import javax.inject.Inject
import javax.inject.Singleton

private val Context.dataStore by preferencesDataStore(name = "auth")

@Singleton
class AuthRepository @Inject constructor(
    @ApplicationContext private val context: Context,
    private val api: ApiService,
) {
    companion object {
        private val KEY_TOKEN = stringPreferencesKey("token")
        private val KEY_USERNAME = stringPreferencesKey("username")
        private val KEY_SERVER_URL = stringPreferencesKey("server_url")
    }

    val token: Flow<String?> = context.dataStore.data.map { it[KEY_TOKEN] }
    val username: Flow<String?> = context.dataStore.data.map { it[KEY_USERNAME] }
    val serverUrl: Flow<String?> = context.dataStore.data.map { it[KEY_SERVER_URL] }

    suspend fun getToken(): String? {
        var result: String? = null
        context.dataStore.data.collect { result = it[KEY_TOKEN]; return@collect }
        return result
    }

    suspend fun login(username: String, password: String): Result<String> {
        return try {
            val response = api.login(LoginRequest(username, password))
            if (response.isSuccessful) {
                val body = response.body()!!
                saveAuth(body.token, body.username)
                Result.success(body.username)
            } else {
                Result.failure(Exception(response.errorBody()?.string() ?: "登录失败"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun register(username: String, password: String): Result<String> {
        return try {
            val response = api.register(LoginRequest(username, password))
            if (response.isSuccessful) {
                val body = response.body()!!
                saveAuth(body.token, body.username)
                Result.success(body.username)
            } else {
                Result.failure(Exception(response.errorBody()?.string() ?: "注册失败"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun saveServerUrl(url: String) {
        context.dataStore.edit { it[KEY_SERVER_URL] = url }
    }

    private suspend fun saveAuth(token: String, username: String) {
        context.dataStore.edit {
            it[KEY_TOKEN] = token
            it[KEY_USERNAME] = username
        }
    }

    suspend fun logout() {
        context.dataStore.edit {
            it.remove(KEY_TOKEN)
            it.remove(KEY_USERNAME)
        }
    }
}
