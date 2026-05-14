/**
 * U-FILMS Admin Authentication Module
 * Handles OTP, email verification, and session management
 */

// Initialize Supabase if config exists
let supabaseClient = null;

if (typeof window !== 'undefined' && window.APP_CONFIG) {
  const cfg = window.APP_CONFIG;
  if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
    supabaseClient = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    window.supabase = window.supabase || {};
    window.supabase.auth = supabaseClient.auth;
  }
}

/**
 * Check if user is authenticated
 */
async function isUserAuthenticated() {
  if (!supabaseClient) return false;
  
  try {
    const { data } = await supabaseClient.auth.getSession();
    return !!data.session;
  } catch (err) {
    console.error('Auth check error:', err);
    return false;
  }
}

/**
 * Get current user
 */
async function getCurrentUser() {
  if (!supabaseClient) return null;
  
  try {
    const { data } = await supabaseClient.auth.getSession();
    return data.session?.user || null;
  } catch (err) {
    console.error('Get user error:', err);
    return null;
  }
}

/**
 * Get user profile data
 */
async function getUserProfile(userId) {
  if (!supabaseClient || !userId) return null;
  
  try {
    const { data, error } = await supabaseClient
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .single();
    
    if (error) throw error;
    return data;
  } catch (err) {
    console.error('Get profile error:', err);
    return null;
  }
}

/**
 * Send OTP to email
 */
async function sendOTP(email) {
  if (!supabaseClient) throw new Error('Supabase not initialized');
  
  try {
    const { error } = await supabaseClient.auth.signInWithOtp({ email });
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Send OTP error:', err);
    throw err;
  }
}

/**
 * Verify OTP
 */
async function verifyOTP(email, token) {
  if (!supabaseClient) throw new Error('Supabase not initialized');
  
  try {
    const { data, error } = await supabaseClient.auth.verifyOtp({
      email,
      token,
      type: 'email'
    });
    
    if (error) throw error;
    return data;
  } catch (err) {
    console.error('Verify OTP error:', err);
    throw err;
  }
}

/**
 * Sign in with email and password
 */
async function signInWithPassword(email, password) {
  if (!supabaseClient) throw new Error('Supabase not initialized');
  
  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email: email.toLowerCase(),
      password
    });
    
    if (error) throw error;
    return data;
  } catch (err) {
    console.error('Sign in error:', err);
    throw err;
  }
}

/**
 * Sign up with email and password
 */
async function signUp(email, password, userData = {}) {
  if (!supabaseClient) throw new Error('Supabase not initialized');
  
  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email: email.toLowerCase(),
      password,
      options: {
        data: userData,
        emailRedirectTo: window.location.origin
      }
    });
    
    if (error) throw error;
    return data;
  } catch (err) {
    console.error('Sign up error:', err);
    throw err;
  }
}

/**
 * Sign out user
 */
async function signOut() {
  if (!supabaseClient) throw new Error('Supabase not initialized');
  
  try {
    const { error } = await supabaseClient.auth.signOut();
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Sign out error:', err);
    throw err;
  }
}

/**
 * Sign out from all devices
 */
async function signOutAll() {
  if (!supabaseClient) throw new Error('Supabase not initialized');
  
  try {
    const { error } = await supabaseClient.auth.signOut({ scope: 'others' });
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Sign out all error:', err);
    throw err;
  }
}

/**
 * Update password
 */
async function updatePassword(newPassword) {
  if (!supabaseClient) throw new Error('Supabase not initialized');
  
  try {
    const { data, error } = await supabaseClient.auth.updateUser({
      password: newPassword
    });
    
    if (error) throw error;
    return data;
  } catch (err) {
    console.error('Update password error:', err);
    throw err;
  }
}

/**
 * Enroll in TOTP (2FA)
 */
async function enrollTOTP() {
  if (!supabaseClient) throw new Error('Supabase not initialized');
  
  try {
    const { data, error } = await supabaseClient.auth.mfa.enroll({
      factorType: 'totp'
    });
    
    if (error) throw error;
    return data;
  } catch (err) {
    console.error('Enroll TOTP error:', err);
    throw err;
  }
}

/**
 * Verify TOTP challenge
 */
async function verifyTOTP(factorId, code) {
  if (!supabaseClient) throw new Error('Supabase not initialized');
  
  try {
    const { data, error } = await supabaseClient.auth.mfa.challengeAndVerify({
      factorId,
      code
    });
    
    if (error) throw error;
    return data;
  } catch (err) {
    console.error('Verify TOTP error:', err);
    throw err;
  }
}

/**
 * Get user MFA factors
 */
async function getUserMFAFactors() {
  if (!supabaseClient) throw new Error('Supabase not initialized');
  
  try {
    const { data, error } = await supabaseClient.auth.mfa.listFactors();
    
    if (error) throw error;
    return data?.factors || [];
  } catch (err) {
    console.error('Get MFA factors error:', err);
    return [];
  }
}

/**
 * Unenroll from TOTP
 */
async function unenrollTOTP(factorId) {
  if (!supabaseClient) throw new Error('Supabase not initialized');
  
  try {
    const { error } = await supabaseClient.auth.mfa.unenroll({ factorId });
    
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Unenroll TOTP error:', err);
    throw err;
  }
}

/**
 * Update user profile
 */
async function updateUserProfile(userId, data) {
  if (!supabaseClient || !userId) throw new Error('Invalid parameters');
  
  try {
    const { error } = await supabaseClient
      .from('user_profiles')
      .update(data)
      .eq('id', userId);
    
    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Update profile error:', err);
    throw err;
  }
}

/**
 * Redirect if not authenticated
 */
async function requireAuth() {
  const isAuth = await isUserAuthenticated();
  if (!isAuth) {
    window.location.href = '/login.html';
  }
}

// Auto-initialize Supabase on page load
if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    if (!supabaseClient && window.APP_CONFIG) {
      const cfg = window.APP_CONFIG;
      if (cfg.supabaseUrl && cfg.supabaseAnonKey && !cfg.supabaseAnonKey.includes('REPLACE')) {
        supabaseClient = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
      }
    }
  });
}

// Export for use in other modules
if (typeof window !== 'undefined') {
  window.AuthModule = {
    isUserAuthenticated,
    getCurrentUser,
    getUserProfile,
    sendOTP,
    verifyOTP,
    signInWithPassword,
    signUp,
    signOut,
    signOutAll,
    updatePassword,
    enrollTOTP,
    verifyTOTP,
    getUserMFAFactors,
    unenrollTOTP,
    updateUserProfile,
    requireAuth
  };
}
