package com.claude.codeapp.ui.chat.components

import androidx.compose.animation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.claude.codeapp.data.model.Step

@Composable
fun StepFlow(
    steps: List<Step>,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier,
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        steps.forEachIndexed { index, step ->
            AnimatedVisibility(
                visible = true,
                enter = fadeIn() + slideInVertically { it / 2 },
            ) {
                StepItem(step = step, isLatest = index == steps.lastIndex)
            }
        }
    }
}

@Composable
private fun StepItem(step: Step, isLatest: Boolean) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = Modifier.padding(vertical = 2.dp),
    ) {
        Icon(
            imageVector = getStepIcon(step.action),
            contentDescription = null,
            modifier = Modifier.size(14.dp),
            tint = if (isLatest) {
                MaterialTheme.colorScheme.primary
            } else {
                MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f)
            },
        )
        Spacer(Modifier.width(8.dp))
        Text(
            text = "${step.action}(${step.detail})",
            style = MaterialTheme.typography.bodySmall,
            color = if (isLatest) {
                MaterialTheme.colorScheme.onSurface
            } else {
                MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f)
            },
            maxLines = 1,
        )
    }
}

private fun getStepIcon(action: String): ImageVector {
    return when (action.lowercase()) {
        "read" -> Icons.Default.Description
        "edit" -> Icons.Default.Edit
        "write" -> Icons.Default.NoteAdd
        "bash" -> Icons.Default.Terminal
        "search", "grep", "glob" -> Icons.Default.Search
        "think" -> Icons.Default.Psychology
        else -> Icons.Default.PlayArrow
    }
}
