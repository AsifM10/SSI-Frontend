import { createContext, useContext, useEffect, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  loginUser,
  logoutUser,
  registerUser,
  verifyEmailOtp,
  submitForAdminApproval,
  checkRegistrationStatus,
  selectUser,
  selectToken,
  selectActivePortal,
  selectOnboarding,
  selectAuthLoading,
  selectAuthError,
  clearError,
  setUser,
  logout,
  fetchCurrentUser,
} from "../store/slices/authSlice";
import { setSessionExpiredHandler } from "../services/api/client";
import { websocketClient } from "../services/websocket";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const dispatch = useDispatch();
  const user = useSelector(selectUser);
  const token = useSelector(selectToken);
  const activePortal = useSelector(selectActivePortal);
  const onboarding = useSelector(selectOnboarding);
  const isLoading = useSelector(selectAuthLoading);
  const authError = useSelector(selectAuthError);

  // The stored profile is only a hint: confirm it with the server once on load, so a session
  // that has ended (or a role edited in storage) does not keep showing a signed-in portal.
  const hasStoredUser = Boolean(user);
  useEffect(() => {
    if (hasStoredUser) dispatch(fetchCurrentUser());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When the session ends, close the live socket so it does not keep the old account's role
  // or keep retrying without a session
  useEffect(() => {
    if (!user) websocketClient.disconnect();
  }, [user]);

  // A 401 saying the session expired signs the browser out
  useEffect(() => {
    setSessionExpiredHandler(() => dispatch(logout()));
    return () => setSessionExpiredHandler(null);
  }, [dispatch]);

  // Cross-tab synchronization via storage event
  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === "user") {
        try {
          const newUser = e.newValue ? JSON.parse(e.newValue) : null;
          dispatch(setUser(newUser));
        } catch {
          dispatch(setUser(null));
        }
      }
    };

    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [dispatch]);

  const login = async (credentials) => {
    return await dispatch(loginUser(credentials)).unwrap();
  };

  const register = async (userData) => {
    return await dispatch(registerUser(userData)).unwrap();
  };

  const verifyEmail = async (userId, otp) => {
    return await dispatch(verifyEmailOtp({ userId, otp })).unwrap();
  };

  const submitApproval = async (userId) => {
    return await dispatch(submitForAdminApproval({ userId })).unwrap();
  };

  const checkStatus = async (userId) => {
    return await dispatch(checkRegistrationStatus(userId)).unwrap();
  };

  const logoutAction = useCallback(() => {
    dispatch(logoutUser());
  }, [dispatch]);

  const clearAuthError = () => {
    dispatch(clearError());
  };

  const value = {
    user,
    token,
    role: user?.role || null,
    activePortal,
    onboarding,
    isAuthenticated: !!user,
    isLoading,
    error: authError,
    login,
    register,
    verifyEmail,
    submitApproval,
    checkStatus,
    logout: logoutAction,
    clearError: clearAuthError,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);

export default AuthContext;