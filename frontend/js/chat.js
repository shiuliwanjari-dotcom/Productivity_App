let chatHistory = [];

async function loadChatHistory() {
    try {
        const history = await apiRequest('/api/chat/history');
        chatHistory = history;
        renderMessages(history);
    } catch (error) {
        console.error('Error loading chat history:', error);
    }
}

function renderMessages(messages) {
    const container = document.getElementById('chatMessages');
    
    if (messages.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 40px; color: var(--text-light);">
                <i class="fas fa-comment-dots" style="font-size: 48px; margin-bottom: 16px;"></i>
                <p>Start a conversation with your AI assistant</p>
            </div>
        `;
        return;
    }
    
    container.innerHTML = messages.map(msg => `
        <div class="message ${msg.is_user ? 'user' : 'assistant'}">
            <div class="message-content">${msg.message || msg.response}</div>
            <div class="message-time">${formatTime(msg.timestamp)}</div>
        </div>
    `).join('');
    
    scrollToBottom();
}

function scrollToBottom() {
    const container = document.getElementById('chatMessages');
    container.scrollTop = container.scrollHeight;
}

function handleChatKeypress(event) {
    if (event.key === 'Enter') {
        sendMessage();
    }
}

async function sendMessage() {
    const input = document.getElementById('chatInput');
    const message = input.value.trim();
    
    if (!message) return;
    
    input.value = '';
    input.disabled = true;
    
    // Add user message
    const messagesContainer = document.getElementById('chatMessages');
    messagesContainer.innerHTML += `
        <div class="message user">
            <div class="message-content">${message}</div>
            <div class="message-time">${formatTime(new Date().toISOString())}</div>
        </div>
    `;
    
    // Add typing indicator
    const typingDiv = document.createElement('div');
    typingDiv.className = 'message assistant';
    typingDiv.innerHTML = `
        <div class="message-content">
            <div class="typing-indicator">
                <span></span><span></span><span></span>
            </div>
        </div>
    `;
    messagesContainer.appendChild(typingDiv);
    scrollToBottom();
    
    try {
        const response = await apiRequest('/api/chat', 'POST', { message });
        
        // Remove typing indicator
        typingDiv.remove();
        
        // Add assistant response
        messagesContainer.innerHTML += `
            <div class="message assistant">
                <div class="message-content">${response.response}</div>
                <div class="message-time">${formatTime(new Date().toISOString())}</div>
            </div>
        `;
        scrollToBottom();
    } catch (error) {
        typingDiv.remove();
        showToast('Error sending message: ' + error.message, 'error');
    } finally {
        input.disabled = false;
        input.focus();
    }
}