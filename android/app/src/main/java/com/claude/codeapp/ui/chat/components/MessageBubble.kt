package com.claude.codeapp.ui.chat.components

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.claude.codeapp.data.model.MessageState
import com.claude.codeapp.ui.chat.ChatMessage
import com.claude.codeapp.ui.theme.*

@Composable
fun MessageBubble(
    message: ChatMessage,
    modifier: Modifier = Modifier,
) {
    val isUser = message.role == "user"
    val alignment = if (isUser) Alignment.CenterEnd else Alignment.CenterStart

    Box(
        modifier = modifier.fillMaxWidth(),
        contentAlignment = alignment,
    ) {
        Surface(
            modifier = Modifier
                .widthIn(max = 320.dp)
                .animateContentSize(),
            shape = RoundedCornerShape(
                topStart = 16.dp,
                topEnd = 16.dp,
                bottomStart = if (isUser) 16.dp else 4.dp,
                bottomEnd = if (isUser) 4.dp else 16.dp,
            ),
            color = if (isUser) {
                MaterialTheme.colorScheme.primary.copy(alpha = 0.15f)
            } else {
                MaterialTheme.colorScheme.surface
            },
        ) {
            Column(modifier = Modifier.padding(12.dp)) {
                when {
                    // User message
                    isUser -> {
                        message.text?.let {
                            Text(
                                text = it,
                                style = MaterialTheme.typography.bodyLarge,
                            )
                        }
                        message.images?.forEach { _ ->
                            Text(
                                text = "[图片]",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }

                    // Running: show steps
                    message.state == MessageState.RUNNING -> {
                        if (message.steps.isNotEmpty()) {
                            StepFlow(steps = message.steps)
                        } else {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(14.dp),
                                    strokeWidth = 2.dp,
                                    color = MaterialTheme.colorScheme.primary,
                                )
                                Text(
                                    text = "思考中...",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }

                    // Done with result
                    message.result != null -> {
                        ResultCard(result = message.result)
                    }

                    // Error
                    message.state == MessageState.ERROR -> {
                        Text(
                            text = message.error ?: "发生错误",
                            color = Error,
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }

                    // Plain text response
                    message.text != null -> {
                        Text(
                            text = message.text,
                            style = MaterialTheme.typography.bodyLarge,
                        )
                    }
                }
            }
        }
    }
}
