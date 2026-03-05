package com.claude.codeapp.ui.chat.components

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.claude.codeapp.data.model.FileChange
import com.claude.codeapp.ui.chat.ResultInfo
import com.claude.codeapp.ui.theme.DiffAdd
import com.claude.codeapp.ui.theme.DiffRemove
import com.claude.codeapp.ui.theme.Success
import com.claude.codeapp.ui.theme.Error

@Composable
fun ResultCard(
    result: ResultInfo,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        // Summary
        if (result.summary.isNotEmpty()) {
            Text(
                text = result.summary,
                style = MaterialTheme.typography.bodyLarge,
            )
        }

        // File changes
        if (result.files.isNotEmpty()) {
            Text(
                text = "修改了 ${result.files.size} 个文件",
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )

            result.files.forEach { file ->
                FileChangeCard(file)
            }
        }
    }
}

@Composable
private fun FileChangeCard(file: FileChange) {
    var expanded by remember { mutableStateOf(false) }

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(8.dp))
            .clickable { expanded = !expanded }
            .animateContentSize(),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surface.copy(alpha = 0.5f),
        ),
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Icon(
                    Icons.Default.InsertDriveFile,
                    contentDescription = null,
                    modifier = Modifier.size(16.dp),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = file.path,
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.weight(1f),
                )
                if (file.added > 0) {
                    Text(
                        text = "+${file.added}",
                        color = Success,
                        style = MaterialTheme.typography.labelMedium,
                    )
                    Spacer(Modifier.width(4.dp))
                }
                if (file.removed > 0) {
                    Text(
                        text = "-${file.removed}",
                        color = Error,
                        style = MaterialTheme.typography.labelMedium,
                    )
                }
                Spacer(Modifier.width(4.dp))
                Icon(
                    if (expanded) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                    contentDescription = null,
                    modifier = Modifier.size(16.dp),
                )
            }

            // Diff preview
            if (expanded && file.preview.isNotEmpty()) {
                Spacer(Modifier.height(8.dp))
                Surface(
                    color = MaterialTheme.colorScheme.background,
                    shape = RoundedCornerShape(4.dp),
                ) {
                    Column(modifier = Modifier.padding(8.dp)) {
                        file.preview.forEach { line ->
                            val bgColor = when {
                                line.startsWith("+") -> DiffAdd
                                line.startsWith("-") -> DiffRemove
                                else -> MaterialTheme.colorScheme.background
                            }
                            Surface(color = bgColor) {
                                Text(
                                    text = line,
                                    style = MaterialTheme.typography.bodyMedium.copy(
                                        fontFamily = FontFamily.Monospace,
                                        fontSize = 12.sp,
                                    ),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 4.dp, vertical = 1.dp),
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
