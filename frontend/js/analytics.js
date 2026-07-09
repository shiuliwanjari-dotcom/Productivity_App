let analyticsChart = null;

async function loadAnalytics() {
    const period = parseInt(document.getElementById('analyticsPeriod').value);
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - period);
    
    try {
        const data = await apiRequest('/api/analytics/productivity', 'POST', {
            start_date: startDate.toISOString(),
            end_date: endDate.toISOString()
        });
        
        // Update stats
        document.getElementById('completionRate').textContent = 
            data.completion_rate.toFixed(1) + '%';
        document.getElementById('productivityScore').textContent = 
            data.productivity_score.toFixed(0) + '%';
        document.getElementById('tasksCompleted').textContent = data.completed_tasks;
        document.getElementById('totalTasks').textContent = data.total_tasks;
        
        // Update chart
        updateChart(data.daily_stats);
        
        // Update insights
        const insightsContainer = document.getElementById('aiInsights');
        if (data.insights && data.insights.length > 0) {
            insightsContainer.innerHTML = data.insights.map(insight => `
                <div class="insight-item">${insight}</div>
            `).join('');
        } else {
            insightsContainer.innerHTML = '<p style="color: var(--text-light);">No insights available</p>';
        }
    } catch (error) {
        showToast('Error loading analytics', 'error');
    }
}

function updateChart(dailyStats) {
    const canvas = document.getElementById('progressChart');
    const ctx = canvas.getContext('2d');
    
    if (analyticsChart) {
        analyticsChart.destroy();
    }
    
    const dates = Object.keys(dailyStats).sort();
    const data = dates.map(date => {
        const day = dailyStats[date];
        return day.total > 0 ? (day.completed / day.total * 100) : 0;
    });
    
    // Set canvas size
    canvas.width = canvas.offsetWidth || 600;
    canvas.height = 300;
    
    analyticsChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: dates.map(d => formatDate(d)),
            datasets: [{
                label: 'Completion Rate (%)',
                data: data,
                borderColor: '#6C63FF',
                backgroundColor: 'rgba(108, 99, 255, 0.1)',
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    max: 100,
                    ticks: {
                        callback: function(value) {
                            return value + '%';
                        }
                    }
                }
            }
        }
    });
}

// Load Chart.js library dynamically
function loadChartLibrary() {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/chart.js@3.9.1/dist/chart.min.js';
    script.onload = function() {
        // Chart.js loaded
    };
    document.head.appendChild(script);
}

// Load Chart.js
loadChartLibrary();