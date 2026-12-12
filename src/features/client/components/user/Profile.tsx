/**
 * @file features/client/components/user/Profile.tsx
 * @description Enterprise-grade, Cinema Glassmorphic User Profile Management Dashboard.
 */

import React, { useState, useEffect, useCallback, useMemo, useRef, ChangeEvent, FormEvent } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import {
  FaUser,
  FaHeart,
  FaBookmark,
  FaHistory,
  FaShieldAlt,
  FaLock,
  FaCheckCircle,
  FaCamera,
  FaTrash,
  FaPlay,
  FaStar,
  FaClock,
  FaFilm,
  FaCalendarAlt,
  FaSignOutAlt,
  FaSpinner,
  FaEye,
  FaEyeSlash,
  FaArrowRight,
  FaIdBadge,
  FaExclamationTriangle,
  FaTimes
} from 'react-icons/fa';

import { useAuth, type AuthUser } from '@/context/AuthContext';
import authService, { type ProfileData, type PasswordData, type UserPayload } from '@/API/services/authService';
import watchlistService, { type WatchlistMovie } from '@/API/services/watchlistService';
import historyService, { type HistoryItem } from '@/API/services/historyService';
import { useFavoritesStore } from '@/stores/useFavoritesStore';
import { useBookmarksStore } from '@/stores/useBookmarksStore';
import styles from '@/styles/Profile.module.css';

/** Available tabs in the Profile Dashboard */
type ProfileTab = 'overview' | 'favorites' | 'bookmarks' | 'watchlist' | 'history' | 'security';

/**
 * Formats an ISO timestamp into readable Vietnamese date-time string.
 *
 * @param rawDate - ISO date string from User schema (`createdAt`, `updatedAt`, `blockedAt`).
 * @param emptyText - Fallback text when date is empty or invalid.
 * @returns Formatted date-time string.
 */
const formatSchemaDateTime = (rawDate: unknown, emptyText = 'Chưa cập nhật'): string => {
  if (typeof rawDate !== 'string' || !rawDate.trim()) return emptyText;
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return emptyText;
  return parsed.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const ProfilePage: React.FC = () => {
  const router = useRouter();
  const { user, isAuthenticated, loading: authLoading, logout, refreshUser, uploadAvatar, updateProfile } = useAuth();

  const favorites = useFavoritesStore((s) => s.favorites);
  const favoritesLoading = useFavoritesStore((s) => s.loading);
  const favoritesInitialized = useFavoritesStore((s) => s.initialized);
  const fetchFavoritesStore = useFavoritesStore((s) => s.fetchFavorites);
  const removeFavoriteStore = useFavoritesStore((s) => s.removeFavorite);

  const bookmarks = useBookmarksStore((s) => s.bookmarks);
  const bookmarksLoading = useBookmarksStore((s) => s.loading);
  const bookmarksInitialized = useBookmarksStore((s) => s.initialized);
  const fetchBookmarksStore = useBookmarksStore((s) => s.fetchBookmarks);
  const removeBookmarkStore = useBookmarksStore((s) => s.removeBookmark);

  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [loadingProfile, setLoadingProfile] = useState<boolean>(true);
  const [savingProfile, setSavingProfile] = useState<boolean>(false);
  const [changingPassword, setChangingPassword] = useState<boolean>(false);
  const [uploadingAvatar, setUploadingAvatar] = useState<boolean>(false);
  const [removingAvatar, setRemovingAvatar] = useState<boolean>(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const saveInFlightRef = useRef<boolean>(false);

  // User Schema State (only non-sensitive core profile fields)
  const [userId, setUserId] = useState<string>('');
  const [username, setUsername] = useState<string>('');
  const [avatarUrl, setAvatarUrl] = useState<string>('/img/user-avatar.png');
  const [savedAvatarUrl, setSavedAvatarUrl] = useState<string>('');
  const [pendingAvatarUrl, setPendingAvatarUrl] = useState<string | null | undefined>(undefined);
  const [pendingFileId, setPendingFileId] = useState<string | undefined>(undefined);
  const [role, setRole] = useState<string>('USER');
  const [status, setStatus] = useState<string>('ACTIVE');
  const [blockedReason, setBlockedReason] = useState<string>('');
  const [blockedAt, setBlockedAt] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState<string>('');

  // Change Password Fields
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showCurrentPass, setShowCurrentPass] = useState<boolean>(false);
  const [showNewPass, setShowNewPass] = useState<boolean>(false);
  const [showConfirmPass, setShowConfirmPass] = useState<boolean>(false);

  // Collections Data
  const [watchlist, setWatchlist] = useState<WatchlistMovie[]>([]);
  const [watchlistLoading, setWatchlistLoading] = useState<boolean>(false);
  const [historyList, setHistoryList] = useState<Array<{ id: string; title: string; slug?: string; thumbnail?: string; progress?: number; epName?: string }>>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);

  /** Applies a sanitized user payload to schema-aligned profile state. */
  const applyUserSchemaToForm = useCallback((source: UserPayload | AuthUser): void => {
    const getStr = (val: unknown, fallback = ''): string => (typeof val === 'string' ? val : fallback);

    const resolvedAvatar = getStr(source.avatarUrl) || getStr(source.avatar);
    setUserId(getStr(source._id) || getStr(source.id));
    setUsername(getStr(source.username) || getStr(source.fullname));
    setRole(getStr(source.role, 'USER'));
    setStatus(getStr(source.status, 'ACTIVE'));
    setBlockedReason(getStr(source.blockedReason));
    setBlockedAt(typeof source.blockedAt === 'string' ? source.blockedAt : null);
    setCreatedAt(getStr(source.createdAt));
    if (resolvedAvatar) {
      setSavedAvatarUrl(resolvedAvatar);
      setAvatarUrl(resolvedAvatar);
    } else {
      setSavedAvatarUrl('');
      setAvatarUrl('/img/user-avatar.png');
    }
    setPendingAvatarUrl(undefined);
    setPendingFileId(undefined);
  }, []);

  // Redirect if not signed in
  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      router.replace('/auth/login?redirect=/user/profile');
    }
  }, [authLoading, isAuthenticated, router]);

  // Load User Profile Data once per authenticated session
  useEffect(() => {
    let isSubscribed = true;

    const loadUserData = async (): Promise<void> => {
      if (!isAuthenticated) return;
      try {
        setLoadingProfile(true);
        const profile = await authService.getProfile();
        if (!isSubscribed) return;
        applyUserSchemaToForm(profile);
      } catch {
        if (!isSubscribed) return;
        if (user) {
          applyUserSchemaToForm(user);
        }
      } finally {
        if (isSubscribed) setLoadingProfile(false);
      }
    };

    loadUserData();
    return () => {
      isSubscribed = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, user?._id, applyUserSchemaToForm]);

  // Keep hero avatar synchronized if updated via AuthContext (only when no pending unsaved avatar)
  useEffect(() => {
    if (pendingAvatarUrl !== undefined) return;
    const nextAvatar =
      (typeof user?.avatarUrl === 'string' ? user.avatarUrl : '') ||
      (typeof user?.avatar === 'string' ? user.avatar : '');
    if (nextAvatar) {
      setSavedAvatarUrl(nextAvatar);
      setAvatarUrl(nextAvatar);
    } else {
      setSavedAvatarUrl('');
      setAvatarUrl('/img/user-avatar.png');
    }
  }, [user?.avatarUrl, user?.avatar, pendingAvatarUrl]);

  // Close avatar preview modal with Escape key
  useEffect(() => {
    if (!avatarModalOpen) return;
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') setAvatarModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [avatarModalOpen]);

  // Load Watchlist
  const loadWatchlist = useCallback(async (): Promise<void> => {
    try {
      setWatchlistLoading(true);
      const list = await watchlistService.getWatchlist();
      setWatchlist(Array.isArray(list) ? list : []);
    } catch {
      setWatchlist([]);
    } finally {
      setWatchlistLoading(false);
    }
  }, []);

  // Load History
  const loadHistory = useCallback(async (): Promise<void> => {
    try {
      setHistoryLoading(true);
      const res = await historyService.getUserHistory(20, 1);
      const rows = res.histories || [];
      const mapped = rows.map((r: HistoryItem, idx: number) => {
        const m = r.movie;
        const progressSeconds = typeof r.progressSeconds === 'number' ? r.progressSeconds : 0;
        const estimatedProgress = r.isCompleted
          ? 100
          : progressSeconds > 0
            ? Math.min(95, Math.max(10, Math.round((progressSeconds / 2700) * 100)))
            : typeof r.progressPercentage === 'number'
              ? (r.progressPercentage as number)
              : 0;
        return {
          id: r.id || r._id || r.movieId || m?.id || String(idx),
          title: m?.name || (r.name as string) || (r.movieName as string) || 'Phim chưa đặt tên',
          slug: m?.slug || (r.movieSlug as string) || (r.slug as string),
          thumbnail: m?.posterUrl || m?.thumbUrl || (r.poster_url as string) || (r.thumb_url as string) || (r.thumbnail as string) || '',
          progress: estimatedProgress,
          epName: r.episodeSlug ? (r.episodeSlug === 'full' ? 'Tập Full' : r.episodeSlug) : (r.episodeName as string)
        };
      });
      setHistoryList(mapped);
    } catch {
      setHistoryList([]);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  // Fetch collections when switching tabs (uses shared stores for favorites & bookmarks)
  useEffect(() => {
    if (!isAuthenticated) return;
    if (activeTab === 'favorites' && !favoritesInitialized) {
      fetchFavoritesStore(1, 50);
    } else if (activeTab === 'bookmarks' && !bookmarksInitialized) {
      fetchBookmarksStore(1, 20);
    } else if (activeTab === 'watchlist') {
      loadWatchlist();
    } else if (activeTab === 'history') {
      loadHistory();
    }
  }, [
    activeTab,
    isAuthenticated,
    favoritesInitialized,
    fetchFavoritesStore,
    bookmarksInitialized,
    fetchBookmarksStore,
    loadWatchlist,
    loadHistory
  ]);

  // Initial stats prefetch (deduplicated via store)
  useEffect(() => {
    if (!isAuthenticated) return;
    if (!favoritesInitialized) {
      fetchFavoritesStore(1, 50);
    }
    if (!bookmarksInitialized) {
      fetchBookmarksStore(1, 20);
    }
    loadWatchlist();
    loadHistory();
  }, [
    isAuthenticated,
    favoritesInitialized,
    fetchFavoritesStore,
    bookmarksInitialized,
    fetchBookmarksStore,
    loadWatchlist,
    loadHistory
  ]);

  /**
   * Saves pending `avatarUrl` via `PATCH /api/v1/me/profile` (body contains only `avatarUrl`).
   * Locked while avatar is uploading and guarded against double submission.
   */
  const commitProfileSave = async (): Promise<boolean> => {
    if (uploadingAvatar || savingProfile || saveInFlightRef.current) return false;

    if (pendingAvatarUrl === undefined) {
      toast.info('Không có thay đổi ảnh đại diện mới để lưu', {
        toastId: 'profile-no-changes',
        position: 'top-right',
        autoClose: 2500,
        theme: 'dark'
      });
      return true;
    }

    try {
      saveInFlightRef.current = true;
      setSavingProfile(true);
      const payload: ProfileData = {
        avatarUrl: pendingAvatarUrl
      };
      const result = await updateProfile(payload);
      if (result.success) {
        if (result.user) {
          applyUserSchemaToForm(result.user);
        } else {
          const finalAvatar = pendingAvatarUrl || '';
          setSavedAvatarUrl(finalAvatar);
          setAvatarUrl(finalAvatar || '/img/user-avatar.png');
          setPendingAvatarUrl(undefined);
          setPendingFileId(undefined);
        }
        toast.success('Cập nhật thông tin hồ sơ thành công!', {
          toastId: 'profile-update-success',
          position: 'top-right',
          autoClose: 3000,
          theme: 'dark'
        });
        return true;
      }
      toast.error(result.error || 'Cập nhật thông tin thất bại');
      return false;
    } catch (err) {
      const eObj = err as Error;
      toast.error(eObj.message || 'Có lỗi xảy ra khi lưu thông tin');
      return false;
    } finally {
      saveInFlightRef.current = false;
      setSavingProfile(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    await commitProfileSave();
  };

  /**
   * Guards tab switching when there is an unsaved uploaded avatar:
   * prompts the user to save now or revert back to the previous avatar.
   */
  const handleSwitchTab = async (nextTab: ProfileTab): Promise<void> => {
    if (nextTab === activeTab) return;
    if (activeTab === 'overview' && pendingAvatarUrl !== undefined) {
      const shouldSave = window.confirm(
        'Bạn đã tải lên ảnh đại diện mới nhưng chưa lưu thông tin. Nhấn OK để lưu thông tin ngay, hoặc Cancel để hoàn tác về ảnh cũ.'
      );
      if (shouldSave) {
        const saved = await commitProfileSave();
        if (!saved) return;
      } else {
        setPendingAvatarUrl(undefined);
        setPendingFileId(undefined);
        setAvatarUrl(savedAvatarUrl || '/img/user-avatar.png');
      }
    }
    setActiveTab(nextTab);
  };

  /**
   * Uploads a new avatar image and holds the returned URL in pending state silently
   * until the user clicks Save. On error, keeps the old avatar intact for retry.
   */
  const handleAvatarFileChange = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate MIME type
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/jpg'];
    if (!validTypes.includes(file.type)) {
      toast.warning('Vui lòng chọn tệp hình ảnh hợp lệ (PNG, JPG, WEBP, GIF)');
      return;
    }

    // Validate maximum file size (5MB)
    const MAX_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      toast.warning('Dung lượng ảnh tối đa là 5MB. Vui lòng chọn ảnh nhỏ hơn');
      return;
    }

    const previousPreview = avatarUrl;
    try {
      setUploadingAvatar(true);
      const res = await uploadAvatar(file) as { success: boolean; avatarUrl?: string; fileId?: string; error?: string };
      if (res.success && res.avatarUrl) {
        setPendingAvatarUrl(res.avatarUrl);
        setPendingFileId(res.fileId);
        setAvatarUrl(res.avatarUrl);
      } else {
        setAvatarUrl(previousPreview);
        toast.error(res.error || 'Tải lên ảnh đại diện thất bại. Bạn có thể thử lại.');
      }
    } catch (err) {
      const error = err as Error;
      setAvatarUrl(previousPreview);
      toast.error(error.message || 'Có lỗi xảy ra khi tải lên ảnh đại diện. Vui lòng thử lại.');
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  /**
   * Clears the user's persisted avatar via `PATCH /api/v1/me/profile` with `{ avatarUrl: null }`
   * so the profile reverts cleanly to the default avatar.
   */
  const handleRemoveAvatar = async (): Promise<void> => {
    if (uploadingAvatar || savingProfile || removingAvatar) return;
    try {
      setRemovingAvatar(true);
      const result = await updateProfile({ avatarUrl: null });
      if (result.success) {
        setSavedAvatarUrl('');
        setPendingAvatarUrl(undefined);
        setPendingFileId(undefined);
        setAvatarUrl('/img/user-avatar.png');
        toast.success('Đã xóa ảnh đại diện và khôi phục ảnh mặc định!');
      } else {
        toast.error(result.error || 'Không thể xóa ảnh đại diện');
      }
    } catch (err) {
      const error = err as Error;
      toast.error(error.message || 'Không thể xóa ảnh đại diện');
    } finally {
      setRemovingAvatar(false);
    }
  };

  // Handle Change Password
  const handleChangePassword = async (e: FormEvent): Promise<void> => {
    e.preventDefault();

    if (!currentPassword) {
      toast.warning('Vui lòng nhập mật khẩu hiện tại');
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      toast.warning('Mật khẩu mới phải có tối thiểu 6 ký tự');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.warning('Xác nhận mật khẩu mới không trùng khớp');
      return;
    }

    try {
      setChangingPassword(true);
      const payload: PasswordData = {
        currentPassword,
        newPassword,
        confirmPassword
      };
      const result = await authService.changePassword(payload);
      if (result.success) {
        toast.success('Đổi mật khẩu thành công!', {
          position: 'top-right',
          autoClose: 3000,
          theme: 'dark'
        });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        toast.error(result.message || 'Đổi mật khẩu thất bại');
      }
    } catch (err) {
      const e = err as Error;
      toast.error(e.message || 'Không thể đổi mật khẩu');
    } finally {
      setChangingPassword(false);
    }
  };

  /**
   * Removes a movie from favorites through the shared store without duplicate toast spam.
   *
   * @param movieId - Movie identifier fallback.
   * @param slug - Movie slug identifier.
   */
  const handleRemoveFavorite = async (movieId: string, slug?: string): Promise<void> => {
    const targetSlug = slug || movieId;
    if (!targetSlug) return;
    await removeFavoriteStore(targetSlug);
  };

  // Handle Remove from Watchlist
  const handleRemoveWatchlist = async (movieId?: string): Promise<void> => {
    if (!movieId) return;
    try {
      const prev = watchlist;
      setWatchlist((w) => w.filter((item) => item.id !== movieId));
      const res = await watchlistService.removeFromWatchlist(movieId);
      if (res.success) {
        toast.success('Đã xóa phim khỏi danh sách xem sau');
      } else {
        setWatchlist(prev);
        toast.error(res.message || 'Không thể xóa phim');
      }
    } catch {
      toast.error('Có lỗi xảy ra khi xóa phim');
      loadWatchlist();
    }
  };

  // Handle Logout with react-toastify confirmation popup
  const handleLogout = (): void => {
    toast(
      ({ closeToast }) => (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            padding: '4px 2px',
            minWidth: '270px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'rgba(239, 68, 68, 0.16)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#f87171',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <FaSignOutAlt size={15} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#ffffff' }}>
                Xác nhận đăng xuất
              </div>
              <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: '2px' }}>
                Bạn có chắc chắn muốn đăng xuất tài khoản?
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              type="button"
              onClick={closeToast}
              style={{
                padding: '6px 14px',
                borderRadius: '8px',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                background: 'rgba(255, 255, 255, 0.06)',
                color: '#e2e8f0',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={async () => {
                closeToast();
                await logout();
                router.push('/');
              }}
              style={{
                padding: '6px 14px',
                borderRadius: '8px',
                border: 'none',
                background: '#ef4444',
                color: '#ffffff',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(239, 68, 68, 0.35)'
              }}
            >
              Đăng Xuất
            </button>
          </div>
        </div>
      ),
      {
        toastId: 'logout-confirm-toast',
        position: 'top-center',
        autoClose: false,
        closeOnClick: false,
        draggable: false,
        theme: 'dark'
      }
    );
  };

  const formattedJoinDate = useMemo(() => {
    const rawDate = createdAt || (user as { createdAt?: string })?.createdAt;
    if (!rawDate) return 'Chưa có thông tin ngày tạo';
    const d = new Date(rawDate);
    return isNaN(d.getTime())
      ? 'Chưa có thông tin ngày tạo'
      : `Tham gia từ ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
  }, [createdAt, user]);

  if (authLoading || (loadingProfile && !username)) {
    return (
      <div className={styles.profilePage}>
        <div className={styles.mainContainer}>
          <div className="text-center py-5 my-5">
            <FaSpinner className={`${styles.spinner} text-danger`} size={36} />
            <p className="text-muted mt-3">Đang đồng bộ thông tin hồ sơ...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.profilePage}>
      <Head>
        <title>Hồ Sơ Cá Nhân - NewbieCoder Cinema</title>
        <meta name="description" content="Quản lý thông tin tài khoản, danh sách phim yêu thích, xem sau và lịch sử xem phim" />
      </Head>

      <ToastContainer position="top-right" autoClose={3000} theme="dark" hideProgressBar={false} />

      <div className={styles.mainContainer}>
        {/* ==================== 1. HERO PROFILE CARD ==================== */}
        <section className={styles.heroCard}>
          <div className={styles.heroTopRow}>
            <div className={styles.identityGroup}>
              <div className={styles.avatarWrapper}>
                {/* Hidden File Input for Avatar Upload */}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleAvatarFileChange}
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  style={{ display: 'none' }}
                  aria-label="Tải lên ảnh đại diện"
                />

                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={avatarUrl}
                  alt={username || 'Avatar'}
                  className={`${styles.avatarImage} ${uploadingAvatar ? styles.avatarImageUploading : ''}`}
                  style={{ cursor: 'pointer' }}
                  title="Nhấn để phóng to ảnh đại diện"
                  onClick={() => setAvatarModalOpen(true)}
                  onError={(e) => {
                    const img = e.currentTarget as HTMLImageElement;
                    img.onerror = null;
                    img.src = '/img/user-avatar.png';
                  }}
                />

                {uploadingAvatar && (
                  <div className={styles.avatarUploadingOverlay}>
                    <FaSpinner className={styles.spinner} size={22} />
                  </div>
                )}

                <button
                  type="button"
                  className={styles.avatarBadgeBtn}
                  title="Tải lên ảnh đại diện mới"
                  disabled={uploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Tải lên ảnh đại diện mới"
                >
                  {uploadingAvatar ? <FaSpinner className={styles.spinner} /> : <FaCamera />}
                </button>
              </div>

              <div className={styles.userInfo}>
                <h1 className={styles.userName}>
                  <span>{username || 'Tài Khoản'}</span>
                  {status === 'ACTIVE' && (
                    <FaCheckCircle className="text-success" size={18} title="Tài khoản đang hoạt động" />
                  )}
                </h1>
                {userId && (
                  <p className={styles.userEmail}>
                    <FaIdBadge size={13} />
                    <span>ID: {userId}</span>
                  </p>
                )}
                <div className={styles.metaTagsRow}>
                  <span className={`${styles.roleBadge} ${styles.roleBadgeVip}`}>
                    <FaShieldAlt />
                    <span>{role || 'USER'}</span>
                  </span>
                  <span className={styles.joinDateBadge}>
                    <FaCheckCircle size={12} />
                    <span>{status || 'ACTIVE'}</span>
                  </span>
                  <span className={styles.joinDateBadge}>
                    <FaCalendarAlt size={12} />
                    <span>{formattedJoinDate}</span>
                  </span>
                </div>
              </div>
            </div>

            <div className={styles.heroActions} style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className={styles.heroBtnBookmark}
                onClick={() => handleSwitchTab('bookmarks')}
                title="Xem danh sách phim đã đánh dấu (Bookmark)"
              >
                <FaBookmark />
                <span>Xem danh sách Bookmark</span>
                <span className={styles.heroBtnBookmarkCount}>{bookmarks.length}</span>
              </button>

              <button
                type="button"
                className={styles.heroBtnLogout}
                onClick={handleLogout}
                title="Đăng xuất khỏi thiết bị"
              >
                <FaSignOutAlt />
                <span>Đăng Xuất</span>
              </button>
            </div>
          </div>

          {/* Telemetry Counter Ribbon */}
          <div className={styles.statsStrip}>
            <div className={styles.statItem} onClick={() => handleSwitchTab('history')} role="button" tabIndex={0}>
              <div className={styles.statIconBox}>
                <FaFilm />
              </div>
              <div className={styles.statCol}>
                <span className={styles.statValue}>{historyList.length}</span>
                <span className={styles.statLabel}>Phim Đã Xem</span>
              </div>
            </div>

            <div className={styles.statItem} onClick={() => handleSwitchTab('favorites')} role="button" tabIndex={0}>
              <div className={`${styles.statIconBox} ${styles.statIconHeart}`}>
                <FaHeart />
              </div>
              <div className={styles.statCol}>
                <span className={styles.statValue}>{favorites.length}</span>
                <span className={styles.statLabel}>Phim Yêu Thích</span>
              </div>
            </div>

            <div className={styles.statItem} onClick={() => handleSwitchTab('bookmarks')} role="button" tabIndex={0}>
              <div className={`${styles.statIconBox} ${styles.statIconBookmark}`}>
                <FaBookmark />
              </div>
              <div className={styles.statCol}>
                <span className={styles.statValue}>{bookmarks.length}</span>
                <span className={styles.statLabel}>Đã Đánh Dấu</span>
              </div>
            </div>

            <div className={styles.statItem} onClick={() => handleSwitchTab('watchlist')} role="button" tabIndex={0}>
              <div className={`${styles.statIconBox} ${styles.statIconBookmark}`}>
                <FaBookmark />
              </div>
              <div className={styles.statCol}>
                <span className={styles.statValue}>{watchlist.length}</span>
                <span className={styles.statLabel}>Xem Sau</span>
              </div>
            </div>

            <div className={styles.statItem}>
              <div className={`${styles.statIconBox} ${styles.statIconClock}`}>
                <FaClock />
              </div>
              <div className={styles.statCol}>
                <span className={styles.statValue}>{Math.max(historyList.length * 1.5, 3.5).toFixed(1)}h</span>
                <span className={styles.statLabel}>Tổng Thời Lượng</span>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 2. HORIZONTAL TAB STRIP ==================== */}
        <nav className={styles.tabsDeck} aria-label="Điều hướng hồ sơ">
          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === 'overview' ? styles.tabBtnActive : ''}`}
            onClick={() => handleSwitchTab('overview')}
          >
            <FaUser />
            <span>Thông Tin Cá Nhân</span>
          </button>

          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === 'favorites' ? styles.tabBtnActive : ''}`}
            onClick={() => handleSwitchTab('favorites')}
          >
            <FaHeart />
            <span>Phim Yêu Thích</span>
            {favorites.length > 0 && <span className={styles.tabCountBadge}>{favorites.length}</span>}
          </button>

          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === 'bookmarks' ? styles.tabBtnActive : ''}`}
            onClick={() => handleSwitchTab('bookmarks')}
          >
            <FaBookmark />
            <span>Bookmark</span>
            {bookmarks.length > 0 && <span className={styles.tabCountBadge}>{bookmarks.length}</span>}
          </button>

          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === 'watchlist' ? styles.tabBtnActive : ''}`}
            onClick={() => handleSwitchTab('watchlist')}
          >
            <FaBookmark />
            <span>Xem Sau</span>
            {watchlist.length > 0 && <span className={styles.tabCountBadge}>{watchlist.length}</span>}
          </button>

          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === 'history' ? styles.tabBtnActive : ''}`}
            onClick={() => handleSwitchTab('history')}
          >
            <FaHistory />
            <span>Lịch Sử Xem</span>
            {historyList.length > 0 && <span className={styles.tabCountBadge}>{historyList.length}</span>}
          </button>

          <button
            type="button"
            className={`${styles.tabBtn} ${activeTab === 'security' ? styles.tabBtnActive : ''}`}
            onClick={() => handleSwitchTab('security')}
          >
            <FaShieldAlt />
            <span>Bảo Mật & Mật Khẩu</span>
          </button>
        </nav>

        {/* ==================== 3. TAB PANELS ==================== */}

        {/* TAB 1: OVERVIEW & PERSONAL INFO */}
        {activeTab === 'overview' && (
          <section className={styles.tabPanel}>
            <div className={styles.panelHeader}>
              <div>
                <h2 className={styles.panelTitle}>
                  <FaUser className="text-danger" />
                  <span>Thông Tin Hồ Sơ Cá Nhân</span>
                </h2>
                <p className={styles.panelSubtitle}>Cập nhật thông tin chi tiết để nâng cao chất lượng đề xuất phim theo sở thích của bạn.</p>
              </div>
            </div>

            <form onSubmit={handleSaveProfile}>
              <div className={styles.formGrid}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="profile-username">
                    <FaUser size={12} />
                    <span>Tên đăng nhập (username)</span>
                  </label>
                  <div className={styles.inputWrap}>
                    <FaUser className={styles.inputIcon} />
                    <input
                      type="text"
                      id="profile-username"
                      className={styles.textInput}
                      placeholder="Nhập username (tối thiểu 3 ký tự)"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="profile-userid">
                    <FaIdBadge size={12} />
                    <span>Mã tài khoản (_id)</span>
                  </label>
                  <div className={styles.inputWrap}>
                    <FaLock className={styles.inputIcon} />
                    <input
                      type="text"
                      id="profile-userid"
                      className={styles.textInput}
                      value={userId || 'Chưa có dữ liệu'}
                      disabled
                      title="ID tài khoản do hệ thống quản lý"
                    />
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="profile-role">
                    <FaShieldAlt size={12} />
                    <span>Vai trò (role)</span>
                  </label>
                  <div className={styles.inputWrap}>
                    <FaShieldAlt className={styles.inputIcon} />
                    <input
                      type="text"
                      id="profile-role"
                      className={styles.textInput}
                      value={role}
                      disabled
                    />
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="profile-status">
                    <FaCheckCircle size={12} />
                    <span>Trạng thái (status)</span>
                  </label>
                  <div className={styles.inputWrap}>
                    <FaCheckCircle className={styles.inputIcon} />
                    <input
                      type="text"
                      id="profile-status"
                      className={styles.textInput}
                      value={status}
                      disabled
                    />
                  </div>
                </div>

                {(blockedReason || blockedAt) && (
                  <>
                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel} htmlFor="profile-blocked-reason">
                        <FaExclamationTriangle size={12} />
                        <span>Lý do khóa (blockedReason)</span>
                      </label>
                      <div className={styles.inputWrap}>
                        <FaExclamationTriangle className={styles.inputIcon} />
                        <input
                          type="text"
                          id="profile-blocked-reason"
                          className={styles.textInput}
                          value={blockedReason || 'Không có'}
                          disabled
                        />
                      </div>
                    </div>

                    <div className={styles.fieldGroup}>
                      <label className={styles.fieldLabel} htmlFor="profile-blocked-at">
                        <FaCalendarAlt size={12} />
                        <span>Thời điểm khóa (blockedAt)</span>
                      </label>
                      <div className={styles.inputWrap}>
                        <FaCalendarAlt className={styles.inputIcon} />
                        <input
                          type="text"
                          id="profile-blocked-at"
                          className={styles.textInput}
                          value={formatSchemaDateTime(blockedAt, 'Không có')}
                          disabled
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className={styles.formSubmitRow}>
                <button
                  type="submit"
                  className={styles.btnPrimarySave}
                  disabled={savingProfile || uploadingAvatar}
                >
                  {uploadingAvatar ? (
                    <>
                      <FaSpinner className={styles.spinner} />
                      <span>Đang tải ảnh lên...</span>
                    </>
                  ) : savingProfile ? (
                    <>
                      <FaSpinner className={styles.spinner} />
                      <span>Đang lưu thông tin...</span>
                    </>
                  ) : (
                    <>
                      <FaCheckCircle />
                      <span>Lưu Thông Tin</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* TAB 2: FAVORITES */}
        {activeTab === 'favorites' && (
          <section className={styles.tabPanel}>
            <div className={styles.panelHeader}>
              <div>
                <h2 className={styles.panelTitle}>
                  <FaHeart className="text-danger" />
                  <span>Danh Sách Phim Yêu Thích</span>
                </h2>
                <p className={styles.panelSubtitle}>Những bộ phim bạn đã đánh dấu theo dõi để xem lại bất cứ lúc nào.</p>
              </div>
              {favorites.length > 0 && (
                <Link href="/user/favorites" className={styles.viewAllLink}>
                  <span>Xem trang quản lý nâng cao</span>
                  <FaArrowRight size={12} />
                </Link>
              )}
            </div>

            {favoritesLoading ? (
              <div className="text-center py-5">
                <FaSpinner className={`${styles.spinner} text-danger`} size={32} />
                <p className="text-muted mt-3">Đang tải danh sách phim yêu thích...</p>
              </div>
            ) : favorites.length === 0 ? (
              <div className={styles.emptyState}>
                <div className={styles.emptyIconBox}>
                  <FaHeart />
                </div>
                <h3 className={styles.emptyTitle}>Chưa có phim yêu thích</h3>
                <p className={styles.emptyDesc}>Hãy bấm vào nút Theo Dõi trên bất kỳ bộ phim nào bạn yêu thích để lưu vào đây.</p>
                <Link href="/" className={styles.btnBrowseMovies}>
                  <span>Khám Phá Phim Ngay</span>
                  <FaArrowRight />
                </Link>
              </div>
            ) : (
              <div className={styles.movieGrid}>
                {favorites.map((m) => (
                  <article key={m.id} className={styles.movieCard}>
                    <div className={styles.cardPosterWrap}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={m.thumbnail || '/img/placeholder-poster.svg'}
                        alt={m.title}
                        className={styles.cardPoster}
                        onError={(e) => {
                          const img = e.currentTarget as HTMLImageElement;
                          img.onerror = null;
                          img.src = '/img/placeholder-poster.svg';
                        }}
                      />
                      <span className={styles.cardBadgeQuality}>{m.quality || 'Full HD'}</span>
                      {m.rating ? (
                        <span className={styles.cardBadgeRating}>
                          <FaStar size={10} />
                          <span>{Number(m.rating).toFixed(1)}</span>
                        </span>
                      ) : null}
                    </div>
                    <div className={styles.cardBody}>
                      <Link href={`/movie/${m.slug || m.id}`} className={styles.cardMovieTitle} title={m.title}>
                        {m.title}
                      </Link>
                      <div className={styles.cardMetaRow}>
                        <span>{m.year || '2026'}</span>
                        <span>{m.type === 'series' ? 'Phim Bộ' : 'Phim Lẻ'}</span>
                      </div>
                      <div className={styles.cardActions}>
                        <Link href={`/movie/${encodeURIComponent(String(m.slug || m.id || ''))}/watch`} className={styles.cardBtnWatch}>
                          <FaPlay size={10} />
                          <span>Xem Phim</span>
                        </Link>
                        <button
                          type="button"
                          className={styles.cardBtnRemove}
                          onClick={() => handleRemoveFavorite(m.id, m.slug)}
                          title="Xóa khỏi yêu thích"
                        >
                          <FaTrash size={12} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 2B: BOOKMARKS */}
        {activeTab === 'bookmarks' && (
          <section className={styles.tabPanel}>
            <div className={styles.panelHeader}>
              <div>
                <h2 className={styles.panelTitle}>
                  <FaBookmark className="text-warning" />
                  <span>Danh Sách Phim Đã Đánh Dấu (Bookmark)</span>
                </h2>
                <p className={styles.panelSubtitle}>Các bộ phim bạn đã đánh dấu để truy cập nhanh bất cứ lúc nào.</p>
              </div>
            </div>

            {bookmarksLoading ? (
              <div className="text-center py-5">
                <FaSpinner className={`${styles.spinner} text-warning`} size={32} />
                <p className="text-muted mt-3">Đang tải danh sách bookmark...</p>
              </div>
            ) : bookmarks.length === 0 ? (
              <div className={styles.emptyState}>
                <div className={styles.emptyIconBox}>
                  <FaBookmark />
                </div>
                <h3 className={styles.emptyTitle}>Chưa có phim nào được đánh dấu</h3>
                <p className={styles.emptyDesc}>Hãy nhấn vào biểu tượng Bookmark trên thẻ phim để lưu vào danh sách này.</p>
                <Link href="/" className={styles.btnBrowseMovies}>
                  <span>Khám Phá Phim Ngay</span>
                  <FaArrowRight />
                </Link>
              </div>
            ) : (
              <div className={styles.movieGrid}>
                {bookmarks.map((m) => (
                  <article key={m.id || m.slug} className={styles.movieCard}>
                    <div className={styles.cardPosterWrap}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={m.posterUrl || m.thumbUrl || '/img/placeholder-poster.svg'}
                        alt={m.name}
                        className={styles.cardPoster}
                        onError={(e) => {
                          const img = e.currentTarget as HTMLImageElement;
                          img.onerror = null;
                          img.src = '/img/placeholder-poster.svg';
                        }}
                      />
                      <span className={styles.cardBadgeQuality}>{m.quality || 'HD'}</span>
                    </div>
                    <div className={styles.cardBody}>
                      <Link href={`/movie/${m.slug || m.id}`} className={styles.cardMovieTitle} title={m.name}>
                        {m.name}
                      </Link>
                      <div className={styles.cardMetaRow}>
                        <span>{String(m.year || '2026')}</span>
                        <span>{m.type === 'series' ? 'Phim Bộ' : 'Phim Lẻ'}</span>
                      </div>
                      <div className={styles.cardActions}>
                        <Link href={`/movie/${encodeURIComponent(String(m.slug || m.id || ''))}/watch`} className={styles.cardBtnWatch}>
                          <FaPlay size={10} />
                          <span>Xem Phim</span>
                        </Link>
                        <button
                          type="button"
                          className={styles.cardBtnRemove}
                          onClick={async () => {
                            const removed = await removeBookmarkStore(m.slug);
                            if (removed) {
                              toast.success('Đã xóa phim khỏi danh sách bookmark');
                            } else {
                              toast.error('Không thể xóa bookmark');
                            }
                          }}
                          title="Xóa khỏi bookmark"
                        >
                          <FaTrash size={12} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: WATCHLIST */}
        {activeTab === 'watchlist' && (
          <section className={styles.tabPanel}>
            <div className={styles.panelHeader}>
              <div>
                <h2 className={styles.panelTitle}>
                  <FaBookmark className="text-primary" />
                  <span>Danh Sách Xem Sau</span>
                </h2>
                <p className={styles.panelSubtitle}>Các bộ phim bạn đã lưu lại để thưởng thức khi có thời gian rảnh.</p>
              </div>
            </div>

            {watchlistLoading ? (
              <div className="text-center py-5">
                <FaSpinner className={`${styles.spinner} text-primary`} size={32} />
                <p className="text-muted mt-3">Đang tải danh sách xem sau...</p>
              </div>
            ) : watchlist.length === 0 ? (
              <div className={styles.emptyState}>
                <div className={styles.emptyIconBox}>
                  <FaBookmark />
                </div>
                <h3 className={styles.emptyTitle}>Danh sách xem sau đang trống</h3>
                <p className={styles.emptyDesc}>Lưu lại những bộ phim thú vị để tiện theo dõi vào cuối tuần!</p>
                <Link href="/" className={styles.btnBrowseMovies}>
                  <span>Khám Phá Phim Ngay</span>
                  <FaArrowRight />
                </Link>
              </div>
            ) : (
              <div className={styles.movieGrid}>
                {watchlist.map((m) => (
                  <article key={m.id} className={styles.movieCard}>
                    <div className={styles.cardPosterWrap}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={m.thumbnail || '/img/placeholder-poster.svg'}
                        alt={m.title}
                        className={styles.cardPoster}
                        onError={(e) => {
                          const img = e.currentTarget as HTMLImageElement;
                          img.onerror = null;
                          img.src = '/img/placeholder-poster.svg';
                        }}
                      />
                      <span className={styles.cardBadgeQuality}>{(m.quality as string) || 'HD'}</span>
                    </div>
                    <div className={styles.cardBody}>
                      <Link href={`/movie/${m.slug || m.id}`} className={styles.cardMovieTitle} title={m.title}>
                        {m.title}
                      </Link>
                      <div className={styles.cardMetaRow}>
                        <span>{String(m.year || '2026')}</span>
                        <span>{m.type === 'series' ? 'Phim Bộ' : 'Phim Lẻ'}</span>
                      </div>
                      <div className={styles.cardActions}>
                        <Link href={`/movie/${encodeURIComponent(String(m.slug || m.id || ''))}/watch`} className={styles.cardBtnWatch}>
                          <FaPlay size={10} />
                          <span>Xem Ngay</span>
                        </Link>
                        <button
                          type="button"
                          className={styles.cardBtnRemove}
                          onClick={() => handleRemoveWatchlist(m.id)}
                          title="Xóa khỏi danh sách xem sau"
                        >
                          <FaTrash size={12} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: WATCH HISTORY */}
        {activeTab === 'history' && (
          <section className={styles.tabPanel}>
            <div className={styles.panelHeader}>
              <div>
                <h2 className={styles.panelTitle}>
                  <FaHistory className="text-warning" />
                  <span>Lịch Sử Xem Phim</span>
                </h2>
                <p className={styles.panelSubtitle}>Danh sách các bộ phim bạn đã xem gần đây và tiến độ đang phát.</p>
              </div>
            </div>

            {historyLoading ? (
              <div className="text-center py-5">
                <FaSpinner className={`${styles.spinner} text-warning`} size={32} />
                <p className="text-muted mt-3">Đang đồng bộ lịch sử xem phim...</p>
              </div>
            ) : historyList.length === 0 ? (
              <div className={styles.emptyState}>
                <div className={styles.emptyIconBox}>
                  <FaHistory />
                </div>
                <h3 className={styles.emptyTitle}>Chưa có lịch sử xem</h3>
                <p className={styles.emptyDesc}>Hãy chọn một bộ phim bom tấn và bắt đầu thưởng thức ngay thôi!</p>
                <Link href="/" className={styles.btnBrowseMovies}>
                  <span>Xem Phim Ngay</span>
                  <FaArrowRight />
                </Link>
              </div>
            ) : (
              <div className={styles.movieGrid}>
                {historyList.map((m) => (
                  <article key={m.id} className={styles.movieCard}>
                    <div className={styles.cardPosterWrap}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={m.thumbnail || '/img/placeholder-poster.svg'}
                        alt={m.title}
                        className={styles.cardPoster}
                        onError={(e) => {
                          const img = e.currentTarget as HTMLImageElement;
                          img.onerror = null;
                          img.src = '/img/placeholder-poster.svg';
                        }}
                      />
                      {m.progress ? (
                        <div
                          style={{
                            position: 'absolute',
                            bottom: 0,
                            left: 0,
                            right: 0,
                            height: 4,
                            background: 'rgba(255, 255, 255, 0.2)'
                          }}
                        >
                          <div style={{ height: '100%', width: `${m.progress}%`, background: '#e50914' }} />
                        </div>
                      ) : null}
                    </div>
                    <div className={styles.cardBody}>
                      <Link href={`/movie/${m.slug || m.id}`} className={styles.cardMovieTitle} title={m.title}>
                        {m.title}
                      </Link>
                      <div className={styles.cardMetaRow}>
                        <span>{m.epName ? `Đang xem: ${m.epName}` : 'Đã xem gần đây'}</span>
                      </div>
                      <div className={styles.cardActions}>
                        <Link href={`/movie/${encodeURIComponent(String(m.slug || m.id || ''))}/watch`} className={styles.cardBtnWatch}>
                          <FaPlay size={10} />
                          <span>Tiếp Tục Xem</span>
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 5: SECURITY & CHANGE PASSWORD */}
        {activeTab === 'security' && (
          <section className={styles.tabPanel}>
            <div className={styles.panelHeader}>
              <div>
                <h2 className={styles.panelTitle}>
                  <FaShieldAlt className="text-success" />
                  <span>Bảo Mật Tài Khoản & Đổi Mật Khẩu</span>
                </h2>
                <p className={styles.panelSubtitle}>Bảo vệ tài khoản của bạn bằng mật khẩu mạnh kết hợp chữ hoa, chữ thường, số và ký tự đặc biệt.</p>
              </div>
            </div>

            <form onSubmit={handleChangePassword} style={{ maxWidth: 640 }}>
              <div className="d-flex flex-column gap-3">
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="current-password">
                    <FaLock size={12} />
                    <span>Mật khẩu hiện tại</span>
                  </label>
                  <div className={styles.inputWrap}>
                    <FaLock className={styles.inputIcon} />
                    <input
                      type={showCurrentPass ? 'text' : 'password'}
                      id="current-password"
                      className={styles.textInput}
                      placeholder="Nhập mật khẩu hiện tại của bạn"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      className={styles.eyeBtn}
                      onClick={() => setShowCurrentPass(!showCurrentPass)}
                      tabIndex={-1}
                    >
                      {showCurrentPass ? <FaEyeSlash /> : <FaEye />}
                    </button>
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="new-password">
                    <FaLock size={12} />
                    <span>Mật khẩu mới (Tối thiểu 6 ký tự)</span>
                  </label>
                  <div className={styles.inputWrap}>
                    <FaLock className={styles.inputIcon} />
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      id="new-password"
                      className={styles.textInput}
                      placeholder="Nhập mật khẩu mới"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className={styles.eyeBtn}
                      onClick={() => setShowNewPass(!showNewPass)}
                      tabIndex={-1}
                    >
                      {showNewPass ? <FaEyeSlash /> : <FaEye />}
                    </button>
                  </div>
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel} htmlFor="confirm-password">
                    <FaLock size={12} />
                    <span>Xác nhận mật khẩu mới</span>
                  </label>
                  <div className={styles.inputWrap}>
                    <FaLock className={styles.inputIcon} />
                    <input
                      type={showConfirmPass ? 'text' : 'password'}
                      id="confirm-password"
                      className={styles.textInput}
                      placeholder="Nhập lại mật khẩu mới"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className={styles.eyeBtn}
                      onClick={() => setShowConfirmPass(!showConfirmPass)}
                      tabIndex={-1}
                    >
                      {showConfirmPass ? <FaEyeSlash /> : <FaEye />}
                    </button>
                  </div>
                </div>
              </div>

              <div className={styles.formSubmitRow}>
                <button
                  type="submit"
                  className={styles.btnPrimarySave}
                  disabled={changingPassword}
                >
                  {changingPassword ? (
                    <>
                      <FaSpinner className={styles.spinner} />
                      <span>Đang cập nhật mật khẩu...</span>
                    </>
                  ) : (
                    <>
                      <FaShieldAlt />
                      <span>Đổi Mật Khẩu</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>
        )}
      </div>

      {/* Avatar Lightbox Preview Modal */}
      {avatarModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem ảnh đại diện"
          onClick={() => setAvatarModalOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1050,
            backgroundColor: 'rgba(6, 8, 14, 0.85)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              maxWidth: '460px',
              width: '100%',
              background: '#131722',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              borderRadius: '18px',
              padding: '20px',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.85)',
              textAlign: 'center'
            }}
          >
            <button
              type="button"
              onClick={() => setAvatarModalOpen(false)}
              aria-label="Đóng xem ảnh đại diện"
              style={{
                position: 'absolute',
                top: '12px',
                right: '12px',
                width: '34px',
                height: '34px',
                borderRadius: '9999px',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                background: 'rgba(255, 255, 255, 0.08)',
                color: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <FaTimes size={14} />
            </button>

            <h3 className="text-white fw-bold fs-5 mb-3">Ảnh Đại Diện</h3>

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={avatarUrl}
              alt={username || 'Avatar'}
              style={{
                width: '100%',
                maxHeight: '380px',
                objectFit: 'contain',
                borderRadius: '12px',
                background: '#0b0d12',
                border: '1px solid rgba(255, 255, 255, 0.1)'
              }}
              onError={(e) => {
                const img = e.currentTarget as HTMLImageElement;
                img.onerror = null;
                img.src = '/img/user-avatar.png';
              }}
            />

            <div className="d-flex justify-content-center gap-2 mt-3 flex-wrap">
              <button
                type="button"
                className="btn btn-sm btn-outline-light"
                onClick={() => {
                  setAvatarModalOpen(false);
                  fileInputRef.current?.click();
                }}
              >
                <FaCamera className="me-1" /> Đổi ảnh mới
              </button>
              {(savedAvatarUrl || (avatarUrl && avatarUrl !== '/img/user-avatar.png')) && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  disabled={removingAvatar}
                  onClick={async () => {
                    await handleRemoveAvatar();
                    setAvatarModalOpen(false);
                  }}
                >
                  <FaTrash className="me-1" /> Xóa ảnh
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfilePage;
