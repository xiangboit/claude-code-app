package com.claude.codeapp.data.api

import com.claude.codeapp.data.model.WsEvent
import com.google.gson.Gson
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.receiveAsFlow
import okhttp3.*
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class WebSocketClient @Inject constructor(
    private val gson: Gson,
) {
    private var webSocket: WebSocket? = null
    private val _events = Channel<WsEvent>(Channel.BUFFERED)
    val events: Flow<WsEvent> = _events.receiveAsFlow()

    private var serverUrl: String = ""
    private var token: String = ""
    private var reconnectAttempts = 0
    private val maxReconnectAttempts = 10

    private val client = OkHttpClient.Builder()
        .readTimeout(0, TimeUnit.MILLISECONDS) // no timeout for WebSocket
        .pingInterval(30, TimeUnit.SECONDS)
        .build()

    fun connect(baseUrl: String, authToken: String) {
        serverUrl = baseUrl
        token = authToken
        reconnectAttempts = 0
        doConnect()
    }

    private fun doConnect() {
        val wsUrl = serverUrl
            .replace("http://", "ws://")
            .replace("https://", "wss://")
            .trimEnd('/') + "?token=$token"

        val request = Request.Builder().url(wsUrl).build()

        webSocket = client.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                reconnectAttempts = 0
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                try {
                    val event = gson.fromJson(text, WsEvent::class.java)
                    _events.trySend(event)
                } catch (e: Exception) {
                    // Ignore malformed messages
                }
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                scheduleReconnect()
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                if (code != 1000) scheduleReconnect()
            }
        })
    }

    private fun scheduleReconnect() {
        if (reconnectAttempts >= maxReconnectAttempts) return
        reconnectAttempts++
        val delay = minOf(reconnectAttempts * 2000L, 30000L)
        Thread {
            Thread.sleep(delay)
            doConnect()
        }.start()
    }

    fun send(message: Any) {
        val json = gson.toJson(message)
        webSocket?.send(json)
    }

    fun startSession(projectId: String, resume: Boolean = false) {
        send(mapOf("type" to "start", "projectId" to projectId, "resume" to resume))
    }

    fun attachSession(sessionId: String) {
        send(mapOf("type" to "attach", "sessionId" to sessionId))
    }

    fun sendInput(data: String) {
        send(mapOf("type" to "input", "data" to data))
    }

    fun disconnect() {
        webSocket?.close(1000, "bye")
        webSocket = null
    }
}
