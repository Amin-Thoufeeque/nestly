
const REFRESH_TOKEN_KEY = "nestly_refresh_token";

let accessToken = null;

export const tokenManager = {
  setTokens({ access, refresh }) {
    if (!access || !refresh) {
      throw new Error("Both access and refresh tokens are required.");
    }

    accessToken = access;

    sessionStorage.setItem(
      REFRESH_TOKEN_KEY,
      refresh
    );
  },

  getAccessToken() {
    return accessToken;
  },

  getRefreshToken() {
    return sessionStorage.getItem(REFRESH_TOKEN_KEY);
  },

  setAccessToken(token) {
    accessToken = token;
  },

  setRefreshToken(token) {
    if (token) {
      sessionStorage.setItem(REFRESH_TOKEN_KEY, token);
    }
  },

  clearTokens() {
    accessToken = null;
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
  },

  isAuthenticated() {
    return Boolean(
      accessToken || this.getRefreshToken()
    );
  },
  
};
