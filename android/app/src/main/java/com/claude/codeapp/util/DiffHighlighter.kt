package com.claude.codeapp.util

import androidx.compose.ui.graphics.Color
import com.claude.codeapp.ui.theme.DiffAdd
import com.claude.codeapp.ui.theme.DiffRemove

object DiffHighlighter {
    fun getLineColor(line: String): Color? {
        return when {
            line.startsWith("+") && !line.startsWith("+++") -> DiffAdd
            line.startsWith("-") && !line.startsWith("---") -> DiffRemove
            else -> null
        }
    }
}
