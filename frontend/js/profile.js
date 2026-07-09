async function loadProfile() {
    try {
        const profile = await apiRequest('/api/profile');
        const user = currentUser;
        
        document.getElementById('profileName').textContent = profile.full_name || user.username;
        document.getElementById('profileEmail').textContent = user.email;
        document.getElementById('profileBio').textContent = profile.bio || 'No bio yet';
        
        const avatarEmoji = profile.full_name ? 
            profile.full_name.charAt(0).toUpperCase() : '👤';
        document.getElementById('profileAvatar').textContent = avatarEmoji;
        
        // Interests
        const interestsContainer = document.getElementById('profileInterests');
        if (profile.interests && profile.interests.length > 0) {
            interestsContainer.innerHTML = profile.interests.map(interest => `
                <span class="interest-tag">${interest}</span>
            `).join('');
        } else {
            interestsContainer.innerHTML = '<p style="color: var(--text-light);">No interests added yet</p>';
        }
    } catch (error) {
        showToast('Error loading profile', 'error');
    }
}

function editProfile() {
    // For simplicity, reload the profile setup
    showPage('profileSetupPage');
    document.getElementById('setupFullName').value = 
        document.getElementById('profileName').textContent;
    document.getElementById('setupBio').value = 
        document.getElementById('profileBio').textContent;
}