async function loadDashboard() {
    try {
        // Load stats
        const stats = await apiRequest('/api/stats');
        const tasks = await apiRequest('/api/tasks');
        
        // Update stats
        const statsContainer = document.getElementById('dashboardStats');
        statsContainer.innerHTML = `
            <div class="stat-card">
                <div class="stat-icon">📋</div>
                <div class="stat-value">${tasks.length}</div>
                <div class="stat-label">Total Tasks</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon">✅</div>
                <div class="stat-value">${tasks.filter(t => t.completed).length}</div>
                <div class="stat-label">Completed</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon">⏳</div>
                <div class="stat-value">${tasks.filter(t => !t.completed).length}</div>
                <div class="stat-label">Pending</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon">🏆</div>
                <div class="stat-value">${stats.points || 0}</div>
                <div class="stat-label">Points</div>
            </div>
        `;
        
        // Load recent tasks
        const recentTasks = tasks.slice(0, 5);
        const recentTasksContainer = document.getElementById('recentTasks');
        if (recentTasks.length === 0) {
            recentTasksContainer.innerHTML = '<p style="color: var(--text-light);">No tasks yet. Start by adding one!</p>';
        } else {
            recentTasksContainer.innerHTML = recentTasks.map(task => `
                <div class="task-item" style="padding: 12px; margin-bottom: 8px;">
                    <div class="task-content">
                        <div class="task-title ${task.completed ? 'completed' : ''}">${task.title}</div>
                        <div class="task-meta">${formatDate(task.due_date)} • ${task.category}</div>
                    </div>
                    <span class="task-priority ${getPriorityInfo(task.priority).class}">
                        ${getPriorityInfo(task.priority).label}
                    </span>
                </div>
            `).join('');
        }
    } catch (error) {
        console.error('Error loading dashboard:', error);
    }
}