// App initialization
let currentUser = null;
let currentPage = 'dashboard';
let accessToken = null;

// DOM Ready
document.addEventListener('DOMContentLoaded', function() {
    checkAuth();
    setupNavigation();
    setupForms();
});

// Page navigation
function showPage(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById(pageId).classList.add('active');
}

function navigateTo(page) {
    currentPage = page;
    document.querySelectorAll('.content-page').forEach(p => p.classList.remove('active'));
    document.getElementById(page + 'Page').classList.add('active');
    document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
    document.querySelector(`[data-page="${page}"]`).classList.add('active');
    
    // Load page data
    switch(page) {
        case 'dashboard': loadDashboard(); break;
        case 'tasks': loadTasks(); break;
        case 'chat': loadChatHistory(); break;
        case 'analytics': loadAnalytics(); break;
        case 'gamification': loadGamification(); break;
        case 'profile': loadProfile(); break;
        case 'settings': break;
    }
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
}

function setupNavigation() {
    document.querySelectorAll('.nav-item[data-page]').forEach(item => {
        item.addEventListener('click', function() {
            const page = this.dataset.page;
            navigateTo(page);
            if (window.innerWidth <= 768) {
                toggleSidebar();
            }
        });
    });
}

function setupForms() {
    // Login form
    document.getElementById('loginForm').addEventListener('submit', function(e) {
        e.preventDefault();
        login();
    });
    
    // Signup form
    document.getElementById('signupForm').addEventListener('submit', function(e) {
        e.preventDefault();
        signup();
    });
    
    // Profile setup form
    document.getElementById('profileSetupForm').addEventListener('submit', function(e) {
        e.preventDefault();
        completeProfile();
    });
    
    // Add task form
    document.getElementById('addTaskForm').addEventListener('submit', function(e) {
        e.preventDefault();
        addTask();
    });
    
    // Logout
    document.getElementById('logoutBtn').addEventListener('click', logout);
}

function showToast(message, type = 'info') {
    const container = document.querySelector('.toast-container') || createToastContainer();
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(100%)';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

function createToastContainer() {
    const container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
    return container;
}

function showModal(modalId) {
    document.getElementById(modalId).classList.add('show');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('show');
}

// Close modal on outside click
document.addEventListener('click', function(e) {
    if (e.target.classList.contains('modal')) {
        e.target.classList.remove('show');
    }
});

// Format date
function formatDate(dateString) {
    if (!dateString) return 'No due date';
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
        month: 'short', 
        day: 'numeric', 
        year: 'numeric' 
    });
}

function formatTime(dateString) {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', { 
        hour: '2-digit', 
        minute: '2-digit' 
    });
}

// Get priority label and class
function getPriorityInfo(priority) {
    const map = {
        1: { label: 'Low', class: 'priority-low' },
        2: { label: 'Medium', class: 'priority-medium' },
        3: { label: 'High', class: 'priority-medium' },
        4: { label: 'Very High', class: 'priority-high' },
        5: { label: 'Critical', class: 'priority-high' }
    };
    return map[priority] || map[1];
}

// API helpers
function getHeaders() {
    return {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
    };
}

async function apiRequest(url, method = 'GET', data = null) {
    const options = {
        method,
        headers: getHeaders()
    };
    
    if (data) {
        options.body = JSON.stringify(data);
    }
    
    const response = await fetch(url, options);
    const result = await response.json();
    
    if (!response.ok) {
        throw new Error(result.error || 'Request failed');
    }
    
    return result;
}

// Check authentication
async function checkAuth() {
    const token = localStorage.getItem('accessToken');
    const user = localStorage.getItem('user');
    
    if (token && user) {
        accessToken = token;
        currentUser = JSON.parse(user);
        
        try {
            const result = await apiRequest('/api/verify-token');
            if (result.valid) {
                showApp();
                return;
            }
        } catch (e) {
            // Token invalid
        }
    }
    
    showPage('loginPage');
}

function showApp() {
    document.getElementById('usernameDisplay').textContent = currentUser.username;
    showPage('appPage');
    navigateTo('dashboard');
}

function logout() {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('user');
    accessToken = null;
    currentUser = null;
    showPage('loginPage');
    showToast('Logged out successfully', 'info');
}

// Theme toggle
function toggleDarkMode() {
    document.body.classList.toggle('dark-mode');
    const isDark = document.body.classList.contains('dark-mode');
    localStorage.setItem('darkMode', isDark);
}

// Load saved theme
if (localStorage.getItem('darkMode') === 'true') {
    document.body.classList.add('dark-mode');
    document.getElementById('darkModeToggle').checked = true;
}