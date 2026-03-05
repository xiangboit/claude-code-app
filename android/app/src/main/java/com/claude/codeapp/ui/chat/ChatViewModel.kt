package com.claude.codeapp.ui.chat

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.claude.codeapp.data.api.WebSocketClient
import com.claude.codeapp.data.model.*
import com.claude.codeapp.data.repository.AuthRepository
import com.claude.codeapp.data.repository.SessionRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.util.UUID
import javax.inject.Inject

data class ChatUiState(
    val projectId: String = "",
    val sessionId: String? = null,
    val sessionState: MessageState = MessageState.IDLE,
    val messages: List<ChatMessage> = emptyList(),
    val inputText: String = "",
    val isConnecting: Boolean = false,
    val error: String? = null,
    val rawOutput: String = "", // for terminal viewer
    val currentSteps: List<Step> = emptyList(),
    val currentConfirm: ConfirmInfo? = null,
)

data class ChatMessage(
    val id: String = UUID.randomUUID().toString(),
    val role: String, // "user" or "assistant"
    val text: String? = null,
    val images: List<String>? = null,
    val state: MessageState = MessageState.DONE,
    val steps: List<Step> = emptyList(),
    val result: ResultInfo? = null,
    val error: String? = null,
    val createdAt: Long = System.currentTimeMillis(),
)

data class ConfirmInfo(
    val id: String,
    val question: String,
    val files: List<String> = emptyList(),
)

data class ResultInfo(
    val summary: String,
    val files: List<FileChange> = emptyList(),
)

@HiltViewModel
class ChatViewModel @Inject constructor(
    savedStateHandle: SavedStateHandle,
    private val wsClient: WebSocketClient,
    private val sessionRepo: SessionRepository,
    private val authRepo: AuthRepository,
) : ViewModel() {

    private val projectId: String = savedStateHandle["projectId"] ?: ""

    private val _uiState = MutableStateFlow(ChatUiState(projectId = projectId))
    val uiState: StateFlow<ChatUiState> = _uiState.asStateFlow()

    private var currentAssistantMessageId: String? = null

    init {
        observeWebSocket()
        connectAndStart()
    }

    private fun connectAndStart() {
        viewModelScope.launch {
            _uiState.update { it.copy(isConnecting = true) }

            // Connect WebSocket
            authRepo.serverUrl.first()?.let { url ->
                authRepo.token.first()?.let { token ->
                    wsClient.connect(url, token)
                }
            }

            // Create session via REST
            sessionRepo.createSession(projectId).fold(
                onSuccess = { sessionId ->
                    _uiState.update { it.copy(sessionId = sessionId, isConnecting = false) }
                    // Attach via WebSocket
                    wsClient.attachSession(sessionId)
                },
                onFailure = { e ->
                    _uiState.update { it.copy(error = e.message, isConnecting = false) }
                }
            )
        }
    }

    private fun observeWebSocket() {
        viewModelScope.launch {
            wsClient.events.collect { event ->
                handleWsEvent(event)
            }
        }
    }

    private fun handleWsEvent(event: WsEvent) {
        val sid = _uiState.value.sessionId ?: return
        if (event.sessionId != null && event.sessionId != sid) return

        when (event.type) {
            "state" -> {
                val state = when (event.state) {
                    "idle" -> MessageState.IDLE
                    "running" -> MessageState.RUNNING
                    "confirming" -> MessageState.CONFIRMING
                    "done" -> MessageState.DONE
                    "error" -> MessageState.ERROR
                    else -> return
                }
                _uiState.update { it.copy(sessionState = state) }
            }

            "step" -> {
                val step = Step(
                    action = event.action ?: "",
                    detail = event.detail ?: "",
                    ts = event.ts ?: System.currentTimeMillis(),
                )
                _uiState.update { it.copy(currentSteps = it.currentSteps + step) }
                updateCurrentAssistantMessage { msg ->
                    msg.copy(steps = msg.steps + step, state = MessageState.RUNNING)
                }
            }

            "confirm" -> {
                val confirm = ConfirmInfo(
                    id = event.id ?: "",
                    question = event.question ?: "",
                    files = event.files ?: emptyList(),
                )
                _uiState.update { it.copy(currentConfirm = confirm, sessionState = MessageState.CONFIRMING) }
            }

            "result" -> {
                val result = ResultInfo(
                    summary = event.summary ?: "",
                    files = event.resultFiles?.map {
                        FileChange(it.path, it.added, it.removed, it.preview)
                    } ?: emptyList(),
                )
                updateCurrentAssistantMessage { msg ->
                    msg.copy(result = result, state = MessageState.DONE)
                }
                _uiState.update {
                    it.copy(
                        currentSteps = emptyList(),
                        currentConfirm = null,
                        sessionState = MessageState.IDLE,
                    )
                }
                currentAssistantMessageId = null
            }

            "error" -> {
                updateCurrentAssistantMessage { msg ->
                    msg.copy(error = event.message, state = MessageState.ERROR)
                }
                _uiState.update {
                    it.copy(
                        sessionState = MessageState.ERROR,
                        currentSteps = emptyList(),
                        currentConfirm = null,
                    )
                }
                currentAssistantMessageId = null
            }

            "raw" -> {
                event.data?.let { data ->
                    _uiState.update { state ->
                        val raw = state.rawOutput + data
                        state.copy(rawOutput = if (raw.length > 500_000) raw.takeLast(500_000) else raw)
                    }
                }
            }

            "exit" -> {
                _uiState.update { it.copy(sessionState = MessageState.DONE, sessionId = null) }
            }

            "notify" -> {
                // TODO: show notification
            }
        }
    }

    fun updateInput(text: String) {
        _uiState.update { it.copy(inputText = text) }
    }

    fun sendMessage() {
        val text = _uiState.value.inputText.trim()
        if (text.isEmpty()) return
        val sid = _uiState.value.sessionId ?: return

        // Add user message to UI
        val userMsg = ChatMessage(role = "user", text = text)
        _uiState.update { it.copy(
            messages = it.messages + userMsg,
            inputText = "",
            currentSteps = emptyList(),
        ) }

        // Create assistant placeholder
        val assistantMsg = ChatMessage(role = "assistant", state = MessageState.RUNNING)
        currentAssistantMessageId = assistantMsg.id
        _uiState.update { it.copy(messages = it.messages + assistantMsg) }

        // Send to server
        viewModelScope.launch {
            sessionRepo.sendMessage(sid, text)
        }
    }

    fun sendImage(base64: String) {
        val sid = _uiState.value.sessionId ?: return

        val userMsg = ChatMessage(role = "user", images = listOf(base64))
        _uiState.update { it.copy(messages = it.messages + userMsg) }

        viewModelScope.launch {
            sessionRepo.sendMessage(sid, null, listOf(base64))
        }
    }

    fun stopExecution() {
        val sid = _uiState.value.sessionId ?: return
        viewModelScope.launch {
            sessionRepo.stopSession(sid)
        }
    }

    fun confirmAction(accept: Boolean, acceptAll: Boolean = false) {
        val sid = _uiState.value.sessionId ?: return
        _uiState.update { it.copy(currentConfirm = null) }
        viewModelScope.launch {
            sessionRepo.confirmSession(sid, accept, acceptAll)
        }
    }

    fun resumeSession() {
        viewModelScope.launch {
            _uiState.update { it.copy(isConnecting = true) }
            sessionRepo.createSession(projectId, resume = true).fold(
                onSuccess = { sessionId ->
                    _uiState.update { it.copy(sessionId = sessionId, isConnecting = false) }
                    wsClient.attachSession(sessionId)
                },
                onFailure = { e ->
                    _uiState.update { it.copy(error = e.message, isConnecting = false) }
                }
            )
        }
    }

    private fun updateCurrentAssistantMessage(transform: (ChatMessage) -> ChatMessage) {
        val msgId = currentAssistantMessageId ?: return
        _uiState.update { state ->
            state.copy(
                messages = state.messages.map { msg ->
                    if (msg.id == msgId) transform(msg) else msg
                }
            )
        }
    }

    override fun onCleared() {
        super.onCleared()
        // Don't disconnect WebSocket — session continues in background
    }
}
