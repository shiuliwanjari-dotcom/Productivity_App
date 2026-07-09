let allTasks = [];

async function loadTasks() {
    try {
        allTasks = await apiRequest('/api/tasks');
        renderTasks(allTasks);
    } catch (error) {
        showToast('Error loading tasks', 'error');
    }
}

function renderTasks(tasks) {
    const container = document.getElementById('taskList');
    
    if (tasks.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 40px; color: var(--text-light);">
                <i class="fas fa-tasks" style="font-size: 48px; margin-bottom: 16px;"></i>
                <p>No tasks yet. Click "Add Task" to get started!</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = tasks.map(task => `
        <div class="task-item" data-id="${task.id}">
            <input type="checkbox" class="task-checkbox" 
                   ${task.completed ? 'checked' : ''} 
                   onchange="toggleTask(${task.id})">
            <div class="task-content">
                <div class="task-title ${task.completed ? 'completed' : ''}">${task.title}</div>
                <div class="task-meta">
                    ${task.description ? task.description + ' • ' : ''}
                    ${formatDate(task.due_date)} • ${task.category}
                </div>
            </div>
            <span class="task-priority ${getPriorityInfo(task.priority).class}">
                ${getPriorityInfo(task.priority).label}
            </span>
            <div class="task-actions">
                <button onclick="editTask(${task.id})" title="Edit">
                    <i class="fas fa-edit"></i>
                </button>
                <button onclick="deleteTask(${task.id})" class="delete" title="Delete">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        </div>
    `).join('');
}

function filterTasks() {
    const search = document.getElementById('taskSearch').value.toLowerCase();
    const filter = document.getElementById('taskFilter').value;
    
    let filtered = allTasks;
    
    if (search) {
        filtered = filtered.filter(t => 
            t.title.toLowerCase().includes(search) || 
            (t.description && t.description.toLowerCase().includes(search))
        );
    }
    
    if (filter === 'pending') {
        filtered = filtered.filter(t => !t.completed);
    } else if (filter === 'completed') {
        filtered = filtered.filter(t => t.completed);
    } else if (filter === 'high') {
        filtered = filtered.filter(t => t.priority >= 4);
    }
    
    renderTasks(filtered);
}

function showAddTaskModal() {
    document.getElementById('taskTitle').value = '';
    document.getElementById('taskDescription').value = '';
    document.getElementById('taskPriority').value = '1';
    document.getElementById('taskCategory').value = 'general';
    document.getElementById('taskDueDate').value = '';
    showModal('addTaskModal');
}

async function addTask() {
    const title = document.getElementById('taskTitle').value;
    const description = document.getElementById('taskDescription').value;
    const priority = parseInt(document.getElementById('taskPriority').value);
    const category = document.getElementById('taskCategory').value;
    const dueDate = document.getElementById('taskDueDate').value;
    
    if (!title) {
        showToast('Please enter a task title', 'error');
        return;
    }
    
    try {
        await apiRequest('/api/tasks', 'POST', {
            title,
            description,
            priority,
            category,
            due_date: dueDate || null
        });
        
        closeModal('addTaskModal');
        showToast('Task added successfully!', 'success');
        loadTasks();
        loadDashboard();
    } catch (error) {
        showToast(error.message, 'error');
    }
}

async function toggleTask(taskId) {
    try {
        const task = allTasks.find(t => t.id === taskId);
        if (!task) return;
        
        await apiRequest(`/api/tasks/${taskId}`, 'PUT', {
            completed: !task.completed
        });
        
        loadTasks();
        loadDashboard();
    } catch (error) {
        showToast('Error updating task', 'error');
    }
}

async function deleteTask(taskId) {
    if (!confirm('Are you sure you want to delete this task?')) return;
    
    try {
        await apiRequest(`/api/tasks/${taskId}`, 'DELETE');
        showToast('Task deleted', 'success');
        loadTasks();
        loadDashboard();
    } catch (error) {
        showToast('Error deleting task', 'error');
    }
}

function editTask(taskId) {
    const task = allTasks.find(t => t.id === taskId);
    if (!task) return;
    
    // For simplicity, we'll reuse the add task modal
    document.getElementById('taskTitle').value = task.title;
    document.getElementById('taskDescription').value = task.description || '';
    document.getElementById('taskPriority').value = task.priority;
    document.getElementById('taskCategory').value = task.category;
    document.getElementById('taskDueDate').value = task.due_date ? task.due_date.split('T')[0] : '';
    
    // Change form submit to update
    const form = document.getElementById('addTaskForm');
    const oldSubmit = form.onsubmit;
    form.onsubmit = async function(e) {
        e.preventDefault();
        try {
            await apiRequest(`/api/tasks/${taskId}`, 'PUT', {
                title: document.getElementById('taskTitle').value,
                description: document.getElementById('taskDescription').value,
                priority: parseInt(document.getElementById('taskPriority').value),
                category: document.getElementById('taskCategory').value,
                due_date: document.getElementById('taskDueDate').value || null
            });
            
            closeModal('addTaskModal');
            showToast('Task updated!', 'success');
            loadTasks();
            loadDashboard();
            
            // Restore form submit
            form.onsubmit = oldSubmit;
        } catch (error) {
            showToast(error.message, 'error');
        }
    };
    
    showModal('addTaskModal');
}