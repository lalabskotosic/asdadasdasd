/**
 * U-FILMS Admin - Account Settings Module
 * Handles account settings, 2FA, password changes, and profile updates
 */

let currentUser = null;
let supabaseClient = null;

// Initialize on DOM load
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', initSettings);
}

async function initSettings() {
  // Get Supabase client
  if (window.APP_CONFIG) {
    const cfg = window.APP_CONFIG;
    if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
      supabaseClient = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    }
  }

  // Check authentication
  if (!supabaseClient) {
    console.error('Supabase not initialized');
    return;
  }

  const { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) {
    window.location.href = 'login.html';
    return;
  }

  currentUser = session.user;
  loadUserData();
  setupEventListeners();
  loadTwoFAStatus();
  loadSessions();
}

/**
 * Load user data into form
 */
async function loadUserData() {
  if (!currentUser) return;

  const userMetadata = currentUser.user_metadata || {};
  
  document.getElementById('profile-name').value = userMetadata.name || '';
  document.getElementById('profile-email').value = currentUser.email || '';
  document.getElementById('profile-role').value = userMetadata.role || 'Developer';
  document.getElementById('profile-department').value = userMetadata.department || '';
  document.getElementById('profile-phone').value = userMetadata.phone || '';
  
  document.getElementById('topbar-display-name').textContent = userMetadata.name || 'Admin';
  document.getElementById('topbar-email').textContent = currentUser.email;
  document.getElementById('user-chip').textContent = userMetadata.name?.split(' ')[0] || 'Admin';
}

/**
 * Setup event listeners
 */
function setupEventListeners() {
  // Tab switching
  document.querySelectorAll('.settings-tab').forEach(tab => {
    tab.addEventListener('click', switchTab);
  });

  // Profile form
  document.getElementById('profile-form').addEventListener('submit', updateProfile);

  // Password form
  document.getElementById('password-form').addEventListener('submit', updatePassword);

  // 2FA setup
  document.getElementById('setup-2fa-btn').addEventListener('click', setupTwoFA);
  document.getElementById('confirm-2fa-btn').addEventListener('click', confirmTwoFA);
  document.getElementById('cancel-2fa-btn').addEventListener('click', cancelTwoFASetup);
  document.getElementById('disable-2fa-btn').addEventListener('click', disableTwoFA);
  document.getElementById('download-codes-btn').addEventListener('click', downloadBackupCodes);

  // Sessions
  document.getElementById('signout-everywhere-btn').addEventListener('click', signOutEverywhere);

  // Pleaseee button
  const pleaseBtn = document.getElementById('pleaseee-btn');
  if (pleaseBtn) {
    pleaseBtn.addEventListener('click', () => {
      alert('Thanks for clicking Pleaseee! The settings page is updated.');
    });
  }

  // Logout
  document.getElementById('logout-btn').addEventListener('click', async (e) => {
    e.preventDefault();
    if (supabaseClient) {
      await supabaseClient.auth.signOut();
    }
    window.location.href = 'login.html';
  });
}

/**
 * Switch between tabs
 */
function switchTab(e) {
  const tabName = e.target.dataset.tab;
  
  // Hide all panels
  document.querySelectorAll('.settings-panel').forEach(panel => {
    panel.classList.remove('active');
  });
  
  // Remove active from all tabs
  document.querySelectorAll('.settings-tab').forEach(tab => {
    tab.classList.remove('active');
  });
  
  // Show selected panel
  document.getElementById(`tab-${tabName}`).classList.add('active');
  e.target.classList.add('active');
}

/**
 * Update profile information
 */
async function updateProfile(e) {
  e.preventDefault();
  
  const errorEl = document.getElementById('profile-error');
  const successEl = document.getElementById('profile-success');
  errorEl.classList.add('hidden');
  successEl.classList.add('hidden');

  const name = document.getElementById('profile-name').value.trim();
  const department = document.getElementById('profile-department').value.trim();
  const phone = document.getElementById('profile-phone').value.trim();

  if (!name) {
    showError('Name is required', errorEl);
    return;
  }

  try {
    const { error } = await supabaseClient.auth.updateUser({
      data: {
        name,
        department,
        phone,
        role: currentUser.user_metadata?.role
      }
    });

    if (error) throw error;

    successEl.textContent = '✓ Profile updated successfully!';
    successEl.classList.remove('hidden');
    currentUser = (await supabaseClient.auth.getSession()).data.session?.user;
    loadUserData();
  } catch (err) {
    showError(err.message || 'Failed to update profile', errorEl);
  }
}

/**
 * Update password
 */
async function updatePassword(e) {
  e.preventDefault();
  
  const errorEl = document.getElementById('password-error');
  const successEl = document.getElementById('password-success');
  errorEl.classList.add('hidden');
  successEl.classList.add('hidden');

  const currentPassword = document.getElementById('current-password').value;
  const newPassword = document.getElementById('new-password').value;
  const confirmPassword = document.getElementById('confirm-password').value;

  if (!currentPassword || !newPassword || !confirmPassword) {
    showError('All fields are required', errorEl);
    return;
  }

  if (newPassword !== confirmPassword) {
    showError('New passwords do not match', errorEl);
    return;
  }

  if (newPassword.length < 8) {
    showError('Password must be at least 8 characters', errorEl);
    return;
  }

  try {
    // First verify current password by attempting to sign in
    const { error: signInError } = await supabaseClient.auth.signInWithPassword({
      email: currentUser.email,
      password: currentPassword
    });

    if (signInError) {
      showError('Current password is incorrect', errorEl);
      return;
    }

    // Update to new password
    const { error } = await supabaseClient.auth.updateUser({
      password: newPassword
    });

    if (error) throw error;

    successEl.textContent = '✓ Password updated successfully!';
    successEl.classList.remove('hidden');
    
    // Reset form
    document.getElementById('password-form').reset();
  } catch (err) {
    showError(err.message || 'Failed to update password', errorEl);
  }
}

/**
 * Load 2FA status
 */
async function loadTwoFAStatus() {
  try {
    const factors = await supabaseClient.auth.mfa.listFactors();
    const totpEnabled = factors?.totp?.length > 0;

    if (totpEnabled) {
      document.getElementById('2fa-disabled').classList.add('hidden');
      document.getElementById('2fa-enabled').classList.remove('hidden');
      loadBackupCodes();
    } else {
      document.getElementById('2fa-disabled').classList.remove('hidden');
      document.getElementById('2fa-enabled').classList.add('hidden');
    }
  } catch (err) {
    console.error('Error loading 2FA status:', err);
  }
}

/**
 * Setup 2FA
 */
async function setupTwoFA(e) {
  e.preventDefault();

  try {
    const { data, error } = await supabaseClient.auth.mfa.enroll({
      factorType: 'totp'
    });

    if (error) throw error;

    // Display QR code
    const qrCodeImg = document.getElementById('qr-code-img');
    const qrLoading = document.getElementById('qr-loading');
    
    if (data?.totp?.qr_code) {
      qrCodeImg.src = data.totp.qr_code;
      qrCodeImg.style.display = 'block';
      qrLoading.style.display = 'none';
    }

    // Store factor ID for verification
    document.getElementById('2fa-setup-section').dataset.factorId = data.id;
    document.getElementById('2fa-setup-section').classList.remove('hidden');
  } catch (err) {
    showError(err.message || 'Failed to set up 2FA', document.getElementById('2fa-setup-error'));
  }
}

/**
 * Confirm 2FA setup
 */
async function confirmTwoFA(e) {
  e.preventDefault();
  
  const errorEl = document.getElementById('2fa-setup-error');
  errorEl.classList.add('hidden');

  const code = document.getElementById('2fa-verify-code').value.trim();
  const factorId = document.getElementById('2fa-setup-section').dataset.factorId;

  if (!code || code.length !== 6) {
    showError('Please enter a valid 6-digit code', errorEl);
    return;
  }

  try {
    const { data, error } = await supabaseClient.auth.mfa.challengeAndVerify({
      factorId,
      code
    });

    if (error) throw error;

    // Reload 2FA status
    await loadTwoFAStatus();
    document.getElementById('2fa-setup-section').classList.add('hidden');
    document.getElementById('2fa-verify-code').value = '';
    
    showSuccess('✓ 2FA has been enabled successfully!', document.getElementById('profile-success'));
  } catch (err) {
    showError(err.message || 'Invalid code', errorEl);
  }
}

/**
 * Cancel 2FA setup
 */
function cancelTwoFASetup(e) {
  e.preventDefault();
  document.getElementById('2fa-setup-section').classList.add('hidden');
  document.getElementById('2fa-verify-code').value = '';
  document.getElementById('qr-code-img').style.display = 'none';
  document.getElementById('qr-loading').style.display = 'block';
}

/**
 * Disable 2FA
 */
async function disableTwoFA(e) {
  e.preventDefault();

  if (!confirm('Are you sure you want to disable 2FA? This will reduce your account security.')) {
    return;
  }

  try {
    const factors = await supabaseClient.auth.mfa.listFactors();
    const totpFactor = factors?.totp?.[0];

    if (totpFactor) {
      const { error } = await supabaseClient.auth.mfa.unenroll({
        factorId: totpFactor.id
      });

      if (error) throw error;

      await loadTwoFAStatus();
      showSuccess('✓ 2FA has been disabled', document.getElementById('profile-success'));
    }
  } catch (err) {
    showError(err.message || 'Failed to disable 2FA', document.getElementById('2fa-setup-error'));
  }
}

/**
 * Load backup codes
 */
async function loadBackupCodes() {
  try {
    // In a real implementation, you would fetch backup codes from your backend
    // For now, we'll display a placeholder
    const backupCodesList = document.getElementById('backup-codes-list');
    const codes = generateBackupCodes();
    backupCodesList.textContent = codes.join('\n');
  } catch (err) {
    console.error('Error loading backup codes:', err);
  }
}

/**
 * Generate backup codes (mock function)
 */
function generateBackupCodes() {
  const codes = [];
  for (let i = 0; i < 10; i++) {
    codes.push(Math.random().toString(36).substring(2, 10).toUpperCase());
  }
  return codes;
}

/**
 * Download backup codes
 */
function downloadBackupCodes(e) {
  e.preventDefault();
  
  const codes = generateBackupCodes();
  const content = `U-FILMS Admin - Backup Codes\n\nSave these codes in a safe place:\n\n${codes.join('\n')}\n\nGenerated: ${new Date().toLocaleString()}`;
  
  const blob = new Blob([content], { type: 'text/plain' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'ufilms-backup-codes.txt';
  link.click();
  window.URL.revokeObjectURL(url);
}

/**
 * Load sessions
 */
async function loadSessions() {
  const sessionsList = document.getElementById('sessions-list');
  
  try {
    // Get all sessions
    const { data: { sessions }, error } = await supabaseClient.auth.admin.listSessions(currentUser.id);

    if (error) throw error;

    if (!sessions || sessions.length === 0) {
      sessionsList.innerHTML = '<p style="color: var(--gray-500); text-align: center; padding: 2rem;">No active sessions found</p>';
      return;
    }

    let html = '';
    const currentSessionId = (await supabaseClient.auth.getSession()).data.session?.id;

    sessions.forEach(session => {
      const isCurrent = session.id === currentSessionId;
      const createdAt = new Date(session.created_at).toLocaleString();
      const lastActivityAt = session.last_activity_at ? new Date(session.last_activity_at).toLocaleString() : 'N/A';
      
      html += `
        <div class="card" style="margin-bottom: 1rem;">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div>
              <h4 style="margin: 0 0 0.5rem; color: var(--white);">
                ${isCurrent ? '📱 This Device' : '📍 Other Device'}
              </h4>
              <p style="margin: 0 0 0.25rem; font-size: 0.9rem; color: var(--gray-400);">
                Created: ${createdAt}
              </p>
              <p style="margin: 0; font-size: 0.9rem; color: var(--gray-400);">
                Last active: ${lastActivityAt}
              </p>
            </div>
            ${!isCurrent ? `<button class="btn btn-sm btn-danger" onclick="signOutSession('${session.id}')">Sign Out</button>` : ''}
          </div>
        </div>
      `;
    });

    sessionsList.innerHTML = html;
  } catch (err) {
    console.error('Error loading sessions:', err);
    sessionsList.innerHTML = '<p style="color: var(--danger);">Failed to load sessions</p>';
  }
}

/**
 * Sign out from specific session
 */
async function signOutSession(sessionId) {
  if (!confirm('Sign out from this session?')) return;

  try {
    await supabaseClient.auth.admin.signOut(sessionId);
    await loadSessions();
    showSuccess('✓ Session signed out', document.getElementById('profile-success'));
  } catch (err) {
    showError(err.message || 'Failed to sign out session', document.getElementById('profile-error'));
  }
}

/**
 * Sign out from all devices
 */
async function signOutEverywhere(e) {
  e.preventDefault();

  if (!confirm('Are you sure? You will be signed out from all devices and will need to sign in again.')) {
    return;
  }

  try {
    await supabaseClient.auth.signOut({ scope: 'others' });
    await loadSessions();
    showSuccess('✓ Signed out from all other devices', document.getElementById('profile-success'));
  } catch (err) {
    showError(err.message || 'Failed to sign out', document.getElementById('profile-error'));
  }
}

/**
 * Show error message
 */
function showError(message, element) {
  element.textContent = message;
  element.classList.remove('hidden');
}

/**
 * Show success message
 */
function showSuccess(message, element) {
  element.textContent = message;
  element.classList.remove('hidden');
  element.classList.add('status-success');
  setTimeout(() => {
    element.classList.add('hidden');
  }, 5000);
}
