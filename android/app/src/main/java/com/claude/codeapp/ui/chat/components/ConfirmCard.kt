package com.claude.codeapp.ui.chat.components

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.claude.codeapp.ui.chat.ConfirmInfo
import com.claude.codeapp.ui.theme.Error
import com.claude.codeapp.ui.theme.Success

@Composable
fun ConfirmCard(
    confirm: ConfirmInfo,
    onAccept: () -> Unit,
    onDeny: () -> Unit,
    onAcceptAll: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Card(
        modifier = modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surface,
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = confirm.question,
                style = MaterialTheme.typography.bodyLarge,
            )

            // File list
            if (confirm.files.isNotEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    confirm.files.forEach { file ->
                        Text(
                            text = file,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }

            // Action buttons
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                // Accept (primary, large)
                Button(
                    onClick = onAccept,
                    modifier = Modifier.weight(2f),
                    colors = ButtonDefaults.buttonColors(containerColor = Success),
                ) {
                    Text("允许")
                }

                // Deny
                OutlinedButton(
                    onClick = onDeny,
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Error),
                ) {
                    Text("拒绝")
                }
            }

            // Accept all
            TextButton(
                onClick = onAcceptAll,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("本次全部允许", style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}
