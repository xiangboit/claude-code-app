package com.claude.codeapp.data.repository

import com.claude.codeapp.data.api.ApiService
import com.claude.codeapp.data.model.Project
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class ProjectRepository @Inject constructor(
    private val api: ApiService,
) {
    suspend fun getProjects(): Result<List<Project>> {
        return try {
            val response = api.getProjects()
            if (response.isSuccessful) {
                Result.success(response.body() ?: emptyList())
            } else {
                Result.failure(Exception("获取项目列表失败"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun cloneRepo(url: String): Result<String> {
        return try {
            val response = api.cloneRepo(mapOf("url" to url))
            if (response.isSuccessful) {
                Result.success("克隆成功")
            } else {
                Result.failure(Exception(response.errorBody()?.string() ?: "克隆失败"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
