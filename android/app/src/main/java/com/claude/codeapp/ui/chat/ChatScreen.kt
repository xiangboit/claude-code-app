package com.claude.codeapp.ui.chat

import androidx.compose.animation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.navigation.compose.hiltViewModel
import com.claude.codeapp.data.model.MessageState
import com.claude.codeapp.ui.chat.components.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChatScreen(
    projectId: String,
    onBack: () -> Unit,
    viewModel: ChatViewModel = hiltViewModel(),
) {
    val uiState by viewModel.uiState.collectAsState()
    val listState = rememberLazyListState()

    // Auto-scroll to bottom on new messages
    LaunchedEffect(uiState.messages.size) {
        if (uiState.messages.isNotEmpty()) {
            listState.animateScrollToItem(uiState.messages.lastIndex)
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = projectId,
                            style = MaterialTheme.typography.titleMedium,
                        )
                        Text(
                            text = when (uiState.sessionState) {
                                MessageState.IDLE -> "就绪"
                                MessageState.RUNNING -> "运行中..."
                                MessageState.CONFIRMING -> "等待确认"
                                MessageState.DONE -> "已完成"
                                MessageState.ERROR -> "错误"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, "返回")
                    }
                },
                actions = {
                    // Resume button (when session ended)
                    if (uiState.sessionId == null) {
                        IconButton(onClick = viewModel::resumeSession) {
                            Icon(Icons.Default.Refresh, "恢复会话")
                        }
                    }
                    // Terminal viewer
                    IconButton(onClick = { /* TODO: open terminal viewer */ }) {
                        Icon(Icons.Default.Terminal, "终端")
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                ),
            )
        },
        bottomBar = {
            Column {
                // Confirm card (inline, not popup)
                AnimatedVisibility(
                    visible = uiState.currentConfirm != null,
                    enter = slideInVertically { it } + fadeIn(),
                    exit = slideOutVertically { it } + fadeOut(),
                ) {
                    uiState.currentConfirm?.let { confirm ->
                        ConfirmCard(
                            confirm = confirm,
                            onAccept = { viewModel.confirmAction(accept = true) },
                            onDeny = { viewModel.confirmAction(accept = false) },
                            onAcceptAll = { viewModel.confirmAction(accept = true, acceptAll = true) },
                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                        )
                    }
                }

                // Input bar / Stop button — crossfade between states
                AnimatedContent(
                    targetState = uiState.sessionState == MessageState.RUNNING,
                    transitionSpec = {
                        fadeIn() togetherWith fadeOut()
                    },
                    label = "input-stop-switch",
                ) { isRunning ->
                    if (isRunning) {
                        StopButton(onStop = viewModel::stopExecution)
                    } else {
                        InputBar(
                            text = uiState.inputText,
                            onTextChange = viewModel::updateInput,
                            onSend = viewModel::sendMessage,
                            onCamera = { /* TODO: camera */ },
                            onGallery = { /* TODO: gallery */ },
                        )
                    }
                }
            }
        },
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding),
        ) {
            if (uiState.isConnecting) {
                // Loading state
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center,
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
                        Text(
                            text = "正在连接...",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            } else if (uiState.messages.isEmpty()) {
                // Empty state
                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center,
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Icon(
                            Icons.Default.Chat,
                            contentDescription = null,
                            modifier = Modifier.size(48.dp),
                            tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.3f),
                        )
                        Text(
                            text = "发送消息开始对话",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            } else {
                // Message list
                LazyColumn(
                    state = listState,
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(uiState.messages, key = { it.id }) { message ->
                        MessageBubble(message = message)
                    }
                }
            }

            // Error display
            uiState.error?.let { error ->
                Snackbar(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .padding(16.dp),
                ) {
                    Text(error)
                }
            }
        }
    }
}
