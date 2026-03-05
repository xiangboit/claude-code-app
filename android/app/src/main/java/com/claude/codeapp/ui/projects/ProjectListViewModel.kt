package com.claude.codeapp.ui.projects

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.claude.codeapp.data.model.Project
import com.claude.codeapp.data.model.Session
import com.claude.codeapp.data.repository.ProjectRepository
import com.claude.codeapp.data.repository.SessionRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import javax.inject.Inject

data class ProjectListUiState(
    val projects: List<Project> = emptyList(),
    val sessions: List<Session> = emptyList(),
    val searchQuery: String = "",
    val isLoading: Boolean = false,
    val isCloning: Boolean = false,
    val error: String? = null,
)

@HiltViewModel
class ProjectListViewModel @Inject constructor(
    private val projectRepo: ProjectRepository,
    private val sessionRepo: SessionRepository,
) : ViewModel() {

    private val _uiState = MutableStateFlow(ProjectListUiState())
    val uiState: StateFlow<ProjectListUiState> = _uiState.asStateFlow()

    private val gitUrlRe = Regex("^(https?://|git@|ssh://).+")

    val filteredProjects: StateFlow<List<Project>> = _uiState.map { state ->
        val q = state.searchQuery.trim().lowercase()
        if (q.isEmpty()) {
            state.projects
        } else if (gitUrlRe.matches(q)) {
            // Git URL: show matching project by repo name
            val repoName = extractRepoName(q).lowercase()
            state.projects.filter { it.name.lowercase() == repoName }
        } else {
            state.projects.filter { it.name.lowercase().contains(q) }
        }
    }.stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val isGitUrl: StateFlow<Boolean> = _uiState.map { gitUrlRe.matches(it.searchQuery.trim()) }
        .stateIn(viewModelScope, SharingStarted.Eagerly, false)

    init {
        refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true) }
            val projectsResult = projectRepo.getProjects()
            val sessionsResult = sessionRepo.getSessions()

            projectsResult.fold(
                onSuccess = { projects ->
                    _uiState.update { it.copy(projects = projects, isLoading = false) }
                },
                onFailure = { e ->
                    _uiState.update { it.copy(error = e.message, isLoading = false) }
                }
            )
            sessionsResult.fold(
                onSuccess = { sessions ->
                    _uiState.update { it.copy(sessions = sessions) }
                },
                onFailure = {}
            )
        }
    }

    fun updateSearch(query: String) {
        _uiState.update { it.copy(searchQuery = query) }
    }

    fun onSearchSubmit() {
        val query = _uiState.value.searchQuery.trim()
        if (!gitUrlRe.matches(query)) return

        viewModelScope.launch {
            _uiState.update { it.copy(isCloning = true) }
            projectRepo.cloneRepo(query).fold(
                onSuccess = {
                    _uiState.update { it.copy(isCloning = false, searchQuery = "") }
                    refresh()
                },
                onFailure = { e ->
                    _uiState.update { it.copy(isCloning = false, error = e.message) }
                }
            )
        }
    }

    fun clearError() {
        _uiState.update { it.copy(error = null) }
    }

    fun getActiveSessionsForProject(projectId: String): List<Session> {
        return _uiState.value.sessions.filter { it.projectId == projectId && !it.stale }
    }

    private fun extractRepoName(url: String): String {
        return url.removeSuffix(".git").split("/").last().split(":").last()
    }
}
