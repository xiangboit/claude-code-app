package com.claude.codeapp.data.api

import com.claude.codeapp.data.model.*
import retrofit2.Response
import retrofit2.http.*

interface ApiService {

    // Auth
    @POST("api/auth/login")
    suspend fun login(@Body request: LoginRequest): Response<LoginResponse>

    @POST("api/auth/register")
    suspend fun register(@Body request: LoginRequest): Response<LoginResponse>

    @GET("api/auth/status")
    suspend fun authStatus(): Response<AuthStatus>

    // Projects
    @GET("api/projects")
    suspend fun getProjects(): Response<List<Project>>

    @POST("api/clone")
    suspend fun cloneRepo(@Body body: Map<String, String>): Response<Map<String, Any>>

    // Sessions
    @GET("api/sessions")
    suspend fun getSessions(): Response<List<Session>>

    @POST("api/sessions")
    suspend fun createSession(@Body body: Map<String, Any>): Response<CreateSessionResponse>

    @DELETE("api/sessions/{id}")
    suspend fun deleteSession(@Path("id") id: String): Response<Map<String, Any>>

    // Session interaction
    @POST("api/sessions/{id}/message")
    suspend fun sendMessage(
        @Path("id") id: String,
        @Body body: Map<String, Any?>
    ): Response<Map<String, Any>>

    @POST("api/sessions/{id}/stop")
    suspend fun stopSession(@Path("id") id: String): Response<Map<String, Any>>

    @POST("api/sessions/{id}/confirm")
    suspend fun confirmSession(
        @Path("id") id: String,
        @Body body: Map<String, Any>
    ): Response<Map<String, Any>>

    // History
    @GET("api/sessions/{id}/history")
    suspend fun getHistory(
        @Path("id") id: String,
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 20
    ): Response<MessagePage>

    // Devices
    @POST("api/devices/register")
    suspend fun registerDevice(@Body body: Map<String, String>): Response<Map<String, Any>>

    // Health
    @GET("api/health")
    suspend fun health(): Response<Map<String, Any>>
}
