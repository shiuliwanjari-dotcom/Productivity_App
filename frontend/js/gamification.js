async function loadGamification() {
    try {
        const data = await apiRequest('/api/gamification/stats');
        
        // Update level
        document.getElementById('userLevel').textContent = `Level ${data.level}`;
        document.getElementById('xpText').textContent = `${data.points} / ${data.next_level_points} XP`;
        
        const progress = (data.points / data.next_level_points) * 100;
        document.getElementById('xpProgress').style.width = Math.min(progress, 100) + '%';
        
        // Update stats
        document.getElementById('gPoints').textContent = data.points;
        document.getElementById('gStreak').textContent = data.streak;
        document.getElementById('gTasksCompleted').textContent = data.tasks_completed;
        
        // Update badges
        const badgesContainer = document.getElementById('badgesContainer');
        if (data.badges && data.badges.length > 0) {
            badgesContainer.innerHTML = data.badges.map(badge => `
                <div class="badge-item">
                    <span class="badge-icon">${badge.icon}</span>
                    ${badge.name}
                </div>
            `).join('');
        } else {
            badgesContainer.innerHTML = `
                <p style="color: var(--text-light);">Complete tasks to earn badges!</p>
            `;
        }
    } catch (error) {
        showToast('Error loading gamification data', 'error');
    }
}