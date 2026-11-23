// ============================================================
// TOKEN STORAGE
// ============================================================

const REFRESH_TOKEN_KEY = "nestly_refresh_token";

// Access token stays in memory.
let accessToken = null;

// ============================================================
// TOKEN MANAGER
// ============================================================

export const tokenManager = {

  // ----------------------------------------------------------
  // STORE BOTH TOKENS
  // ----------------------------------------------------------

  setTokens({ access, refresh }) {
    if (!access || !refresh) {
      throw new Error(
        "Both access and refresh tokens are required."
      );
    }

    accessToken = access;

    sessionStorage.setItem(
      REFRESH_TOKEN_KEY,
      refresh
    );
  },

  // ----------------------------------------------------------
  // GET ACCESS TOKEN
  // ----------------------------------------------------------

  getAccessToken() {
    return accessToken;
  },

  // ----------------------------------------------------------
  // GET REFRESH TOKEN
  // ----------------------------------------------------------

  getRefreshToken() {
    return sessionStorage.getItem(
      REFRESH_TOKEN_KEY
    );
  },

  // ----------------------------------------------------------
  // UPDATE ACCESS TOKEN
  // ----------------------------------------------------------

  setAccessToken(token) {
    if (token) {
      accessToken = token;
    }
  },

  // ----------------------------------------------------------
  // UPDATE REFRESH TOKEN
  // ----------------------------------------------------------

  setRefreshToken(token) {
    if (token) {
      sessionStorage.setItem(
        REFRESH_TOKEN_KEY,
        token
      );
    }
  },

  // ----------------------------------------------------------
  // CLEAR TOKENS
  // ----------------------------------------------------------

  clearTokens() {
    accessToken = null;

    sessionStorage.removeItem(
      REFRESH_TOKEN_KEY
    );
  },

  // ----------------------------------------------------------
  // CHECK AUTHENTICATION
  // ----------------------------------------------------------

  isAuthenticated() {
    return Boolean(
      accessToken ||
      this.getRefreshToken()
    );
  },

};