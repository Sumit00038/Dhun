import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './App.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
let sessionRefreshPromise = null;
const formatTime = (value = 0) => {
  if (!Number.isFinite(value)) return '0:00';
  const seconds = Math.max(0, Math.floor(value));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

function Icon({ children, label }) {
  return <span className="icon" aria-label={label} role="img">{children}</span>;
}

function App() {
  const audioRef = useRef(null);
  const [tracks, setTracks] = useState([]);
  const [queue, setQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState('off');
  const [expanded, setExpanded] = useState(false);
  const [showQueue, setShowQueue] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sourceLoading, setSourceLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [activeView, setActiveView] = useState('discover');
  const [playlists, setPlaylists] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState(null);
  const [playlistName, setPlaylistName] = useState('');
  const [libraryError, setLibraryError] = useState('');
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [artistData, setArtistData] = useState(null);
  const [artistSubmissions, setArtistSubmissions] = useState([]);
  const [artistLoading, setArtistLoading] = useState(false);
  const [artistError, setArtistError] = useState('');
  const [artistNotice, setArtistNotice] = useState('');
  const [artistForm, setArtistForm] = useState({ artistName: '', bio: '', avatarUrl: '', coverUrl: '', genres: '', website: '', instagram: '', youtube: '' });
  const [submissionForm, setSubmissionForm] = useState({ title: '', albumName: '', genre: '', artworkUrl: '', durationSeconds: '', releaseDate: '', rightsNotes: '', rightsConfirmed: false });
  const [adminData, setAdminData] = useState(null);
  const [adminSubmissions, setAdminSubmissions] = useState([]);
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminStatusFilter, setAdminStatusFilter] = useState('pending');
  const [adminRoleFilter, setAdminRoleFilter] = useState('');
  const [adminSearch, setAdminSearch] = useState('');
  const [adminReviewNotes, setAdminReviewNotes] = useState({});
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminNotice, setAdminNotice] = useState('');
  const [accessToken, setAccessToken] = useState(() => localStorage.getItem('dhun_access_token') || '');
  const [currentUser, setCurrentUser] = useState(() => { try { return JSON.parse(localStorage.getItem('dhun_user') || 'null'); } catch { return null; } });
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ displayName: '', email: '', password: '', role: 'user' });
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const authHeaders = useMemo(() => accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, [accessToken]);

  const currentTrack = currentIndex >= 0 ? queue[currentIndex] : null;
  const filteredTracks = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return tracks;
    return tracks.filter((track) => `${track.title} ${track.artistName} ${track.albumName || ''}`.toLowerCase().includes(query));
  }, [tracks, search]);

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/player/tracks?limit=50`)
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.message || 'Could not load tracks.');
        return payload.data || [];
      })
      .then((items) => { if (active) setTracks(items); })
      .catch((fetchError) => { if (active) setError(fetchError.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  const saveSession = (session) => {
    localStorage.setItem('dhun_access_token', session.accessToken);
    localStorage.setItem('dhun_refresh_token', session.refreshToken);
    localStorage.setItem('dhun_user', JSON.stringify(session.user));
    setAccessToken(session.accessToken);
    setCurrentUser(session.user);
    setAuthOpen(false);
    setAuthError('');
  };

  const submitAuth = async (event) => {
    event.preventDefault(); setAuthBusy(true); setAuthError('');
    try {
      const endpoint = authMode === 'login' ? 'login' : 'register';
      const body = authMode === 'login'
        ? { email: authForm.email, password: authForm.password }
        : { displayName: authForm.displayName, email: authForm.email, password: authForm.password, role: authForm.role };
      const response = await fetch(`${API_URL}/auth/${endpoint}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Authentication failed.');
      saveSession(payload.data);
      await loadLibrary();
    } catch (authFailure) { setAuthError(authFailure.message); }
    finally { setAuthBusy(false); }
  };

  const signOut = async () => {
    const refreshToken = localStorage.getItem('dhun_refresh_token');
    try {
      if (refreshToken) await fetch(`${API_URL}/auth/logout`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) });
    } catch { /* local sign-out still proceeds if the server is unavailable */ }
    localStorage.removeItem('dhun_access_token');
    localStorage.removeItem('dhun_refresh_token');
    localStorage.removeItem('dhun_user');
    setAccessToken(''); setCurrentUser(null); setPlaylists([]); setFavorites([]);
  };

  useEffect(() => {
    const refreshToken = localStorage.getItem('dhun_refresh_token');
    if (!refreshToken) return;
    let cancelled = false;
    // React StrictMode can run mount effects twice in development. Share one
    // rotation request so the same single-use refresh token is never replayed.
    if (!sessionRefreshPromise) {
      sessionRefreshPromise = fetch(`${API_URL}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) })
        .then(async (response) => { const payload = await response.json(); if (!response.ok) throw new Error(payload.message || 'Session expired.'); return payload.data; });
    }
    sessionRefreshPromise
      .then((session) => { if (!cancelled) saveSession(session); })
      .catch(() => { if (!cancelled) { localStorage.removeItem('dhun_access_token'); localStorage.removeItem('dhun_refresh_token'); localStorage.removeItem('dhun_user'); setAccessToken(''); setCurrentUser(null); } })
      .finally(() => { sessionRefreshPromise = null; });
    return () => { cancelled = true; };
  }, []);

  const loadLibrary = useCallback(async () => {
    if (!accessToken) return;
    setLibraryLoading(true);
    setLibraryError('');
    try {
      const [playlistResponse, favoriteResponse] = await Promise.all([
        fetch(`${API_URL}/library/playlists/mine`, { headers: authHeaders }),
        fetch(`${API_URL}/library/favorites`, { headers: authHeaders }),
      ]);
      const [playlistPayload, favoritePayload] = await Promise.all([playlistResponse.json(), favoriteResponse.json()]);
      if (!playlistResponse.ok) throw new Error(playlistPayload.message || 'Could not load playlists.');
      if (!favoriteResponse.ok) throw new Error(favoritePayload.message || 'Could not load favourites.');
      setPlaylists(playlistPayload.data || []);
      setFavorites(favoritePayload.data || []);
    } catch (libraryFetchError) {
      setLibraryError(libraryFetchError.message);
    } finally {
      setLibraryLoading(false);
    }
  }, [accessToken]);

  useEffect(() => { loadLibrary(); }, [loadLibrary]);

  const toggleFavorite = async (track) => {
    if (!accessToken) { setLibraryError('Log in to save favourites and playlists.'); setActiveView('library'); return; }
    const isFavorite = favorites.some((item) => item._id === track._id);
    try {
      const response = await fetch(`${API_URL}/library/favorites${isFavorite ? `/${track._id}` : ''}`, {
        method: isFavorite ? 'DELETE' : 'POST',
        headers: { ...authHeaders, ...(isFavorite ? {} : { 'Content-Type': 'application/json' }) },
        ...(isFavorite ? {} : { body: JSON.stringify({ trackId: track._id }) }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not update favourites.');
      setFavorites((items) => isFavorite ? items.filter((item) => item._id !== track._id) : [track, ...items]);
    } catch (favoriteError) { setLibraryError(favoriteError.message); }
  };

  const createPlaylist = async (event) => {
    event.preventDefault();
    if (!accessToken) { setLibraryError('Log in to create a playlist.'); return; }
    const name = playlistName.trim();
    if (!name) return;
    try {
      const response = await fetch(`${API_URL}/library/playlists`, {
        method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, visibility: 'private' }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not create playlist.');
      setPlaylists((items) => [payload.data, ...items]);
      setPlaylistName('');
      setSelectedPlaylist(payload.data);
    } catch (playlistError) { setLibraryError(playlistError.message); }
  };

  const openPlaylist = async (playlist) => {
    try {
      const response = await fetch(`${API_URL}/library/playlists/${playlist._id}`, { headers: authHeaders });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not open playlist.');
      setSelectedPlaylist(payload.data);
    } catch (playlistError) { setLibraryError(playlistError.message); }
  };

  const addTrackToPlaylist = async (track) => {
    if (!selectedPlaylist?._id) { setLibraryError('Open one of your playlists first.'); return; }
    try {
      const response = await fetch(`${API_URL}/library/playlists/${selectedPlaylist._id}/tracks`, {
        method: 'POST', headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackId: track._id }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not add track.');
      await openPlaylist(selectedPlaylist);
      await loadLibrary();
    } catch (playlistError) { setLibraryError(playlistError.message); }
  };

  const removeTrackFromPlaylist = async (trackId) => {
    if (!selectedPlaylist?._id) return;
    try {
      const response = await fetch(`${API_URL}/library/playlists/${selectedPlaylist._id}/tracks/${trackId}`, { method: 'DELETE', headers: authHeaders });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not remove track.');
      await openPlaylist(selectedPlaylist);
      await loadLibrary();
    } catch (playlistError) { setLibraryError(playlistError.message); }
  };

  const movePlaylistTrack = async (trackId, direction) => {
    if (!selectedPlaylist?._id) return;
    const ids = selectedPlaylist.tracks.map((track) => track._id);
    const from = ids.indexOf(trackId);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    try {
      const response = await fetch(`${API_URL}/library/playlists/${selectedPlaylist._id}/tracks/order`, {
        method: 'PUT', headers: { ...authHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify({ trackIds: ids }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not reorder playlist.');
      await openPlaylist(selectedPlaylist);
    } catch (playlistError) { setLibraryError(playlistError.message); }
  };

  const togglePlaylistVisibility = async () => {
    if (!selectedPlaylist?._id) return;
    const visibility = selectedPlaylist.visibility === 'public' ? 'private' : 'public';
    try {
      const response = await fetch(`${API_URL}/library/playlists/${selectedPlaylist._id}`, {
        method: 'PATCH', headers: { ...authHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify({ visibility }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not update playlist visibility.');
      setSelectedPlaylist(payload.data);
      await loadLibrary();
    } catch (playlistError) { setLibraryError(playlistError.message); }
  };

  const deleteSelectedPlaylist = async () => {
    if (!selectedPlaylist?._id || !window.confirm(`Delete playlist “${selectedPlaylist.name}”?`)) return;
    try {
      const response = await fetch(`${API_URL}/library/playlists/${selectedPlaylist._id}`, { method: 'DELETE', headers: authHeaders });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not delete playlist.');
      setSelectedPlaylist(null);
      await loadLibrary();
    } catch (playlistError) { setLibraryError(playlistError.message); }
  };

  const loadArtistStudio = async () => {
    if (!accessToken) { setArtistError('Sign in with an artist account to open Artist Studio.'); return; }
    setArtistLoading(true); setArtistError(''); setArtistNotice('');
    try {
      const [dashboardResponse, submissionsResponse] = await Promise.all([
        fetch(`${API_URL}/artist/dashboard`, { headers: authHeaders }),
        fetch(`${API_URL}/artist/submissions`, { headers: authHeaders }),
      ]);
      const [dashboardPayload, submissionsPayload] = await Promise.all([dashboardResponse.json(), submissionsResponse.json()]);
      if (!dashboardResponse.ok) throw new Error(dashboardPayload.message || 'Artist Studio is available to artist accounts only.');
      if (!submissionsResponse.ok) throw new Error(submissionsPayload.message || 'Could not load submissions.');
      setArtistData(dashboardPayload.data);
      setArtistSubmissions(submissionsPayload.data || []);
      const profile = dashboardPayload.data.profile || {};
      setArtistForm({ artistName: profile.artistName || '', bio: profile.bio || '', avatarUrl: profile.avatarUrl || '', coverUrl: profile.coverUrl || '', genres: (profile.genres || []).join(', '), website: profile.socialLinks?.website || '', instagram: profile.socialLinks?.instagram || '', youtube: profile.socialLinks?.youtube || '' });
    } catch (studioError) { setArtistError(studioError.message); }
    finally { setArtistLoading(false); }
  };

  const saveArtistProfile = async (event) => {
    event.preventDefault(); setArtistError(''); setArtistNotice('');
    try {
      const response = await fetch(`${API_URL}/artist/profile`, { method: 'PATCH', headers: { ...authHeaders, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...artistForm, genres: artistForm.genres.split(',').map((value) => value.trim()).filter(Boolean), socialLinks: { website: artistForm.website, instagram: artistForm.instagram, youtube: artistForm.youtube } }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not save artist profile.');
      setArtistData((current) => ({ ...current, profile: payload.data }));
      setArtistNotice('Artist profile saved.');
    } catch (saveError) { setArtistError(saveError.message); }
  };

  const loadAdminDashboard = async () => {
    if (!accessToken) { setAdminError('Sign in with an administrator account to open Admin Dashboard.'); return; }
    setAdminLoading(true); setAdminError(''); setAdminNotice('');
    try {
      const [overviewResponse, submissionsResponse, usersResponse] = await Promise.all([
        fetch(`${API_URL}/admin/overview`, { headers: authHeaders }),
        fetch(`${API_URL}/admin/submissions?status=${adminStatusFilter}&limit=50`, { headers: authHeaders }),
        fetch(`${API_URL}/admin/users?role=${adminRoleFilter}&search=${encodeURIComponent(adminSearch)}&limit=50`, { headers: authHeaders }),
      ]);
      const [overviewPayload, submissionsPayload, usersPayload] = await Promise.all([overviewResponse.json(), submissionsResponse.json(), usersResponse.json()]);
      if (!overviewResponse.ok) throw new Error(overviewPayload.message || 'Admin access required.');
      if (!submissionsResponse.ok) throw new Error(submissionsPayload.message || 'Could not load release submissions.');
      if (!usersResponse.ok) throw new Error(usersPayload.message || 'Could not load user accounts.');
      setAdminData(overviewPayload.data);
      setAdminSubmissions(submissionsPayload.data || []);
      setAdminUsers(usersPayload.data || []);
    } catch (loadError) { setAdminError(loadError.message); }
    finally { setAdminLoading(false); }
  };

  const reviewSubmission = async (submissionId, status) => {
    const reviewNotes = adminReviewNotes[submissionId] || '';
    if (status === 'rejected' && !reviewNotes.trim()) { setAdminError('Add a rejection reason before rejecting this release.'); return; }
    setAdminError(''); setAdminNotice('');
    try {
      const response = await fetch(`${API_URL}/admin/submissions/${submissionId}/review`, {
        method: 'PATCH', headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, reviewNotes }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not review this submission.');
      setAdminNotice(payload.message || 'Submission reviewed.');
      setAdminReviewNotes((current) => { const next = { ...current }; delete next[submissionId]; return next; });
      await loadAdminDashboard();
    } catch (reviewError) { setAdminError(reviewError.message); }
  };

  const setUserActive = async (userId, isActive) => {
    setAdminError(''); setAdminNotice('');
    try {
      const response = await fetch(`${API_URL}/admin/users/${userId}/status`, {
        method: 'PATCH', headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not update this account.');
      setAdminNotice(payload.message || 'Account updated.');
      await loadAdminDashboard();
    } catch (userError) { setAdminError(userError.message); }
  };

  const submitArtistTrack = async (event) => {
    event.preventDefault(); setArtistError(''); setArtistNotice('');
    try {
      const audioFile = event.currentTarget.elements.audio?.files?.[0];
      if (!audioFile) throw new Error('Choose an audio file before submitting.');
      const formData = new FormData();
      Object.entries({ ...submissionForm, durationSeconds: Number(submissionForm.durationSeconds) }).forEach(([key, value]) => formData.append(key, String(value)));
      formData.append('audio', audioFile);
      const response = await fetch(`${API_URL}/artist/submissions`, { method: 'POST', headers: authHeaders, body: formData });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not submit track details.');
      setArtistNotice(payload.message || 'Track details submitted.');
      setSubmissionForm({ title: '', albumName: '', genre: '', artworkUrl: '', durationSeconds: '', releaseDate: '', rightsNotes: '', rightsConfirmed: false });
      await loadArtistStudio();
      setArtistNotice(payload.message || 'Track details submitted.');
    } catch (submitError) { setArtistError(submitError.message); }
  };

  const playTrack = useCallback(async (track, nextQueue = queue) => {
    const index = nextQueue.findIndex((item) => item._id === track._id);
    if (index < 0) return;
    setQueue(nextQueue);
    setCurrentIndex(index);
    setSourceLoading(true);
    setError('');
    try {
      const response = await fetch(`${API_URL}/player/tracks/${track._id}/access`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'This track is not available to stream.');
      const audio = audioRef.current;
      audio.src = payload.data.streamUrl;
      audio.load();
      await audio.play();
      setIsPlaying(true);
      const token = localStorage.getItem('dhun_access_token');
      if (token) {
        fetch(`${API_URL}/player/history`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ trackId: track._id, positionSeconds: 0 }),
        }).catch(() => {});
      }
    } catch (playError) {
      setIsPlaying(false);
      setError(playError.message);
    } finally {
      setSourceLoading(false);
    }
  }, [queue]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!currentTrack) {
      if (tracks[0]) playTrack(tracks[0], tracks);
      return;
    }
    if (audio.paused) {
      try { await audio.play(); setIsPlaying(true); }
      catch { setError('Playback was blocked. Press play again to continue.'); }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const nextTrack = useCallback(() => {
    if (!queue.length) return;
    let nextIndex;
    if (shuffle && queue.length > 1) {
      do { nextIndex = Math.floor(Math.random() * queue.length); } while (nextIndex === currentIndex);
    } else if (currentIndex < queue.length - 1) nextIndex = currentIndex + 1;
    else if (repeat === 'all') nextIndex = 0;
    else { setIsPlaying(false); return; }
    playTrack(queue[nextIndex], queue);
  }, [queue, currentIndex, shuffle, repeat, playTrack]);

  const previousTrack = () => {
    if (!queue.length) return;
    if (currentTime > 3) { audioRef.current.currentTime = 0; return; }
    const previousIndex = currentIndex > 0 ? currentIndex - 1 : (repeat === 'all' ? queue.length - 1 : 0);
    playTrack(queue[previousIndex], queue);
  };

  const handleEnded = () => {
    if (repeat === 'one') {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => setIsPlaying(false));
      return;
    }
    nextTrack();
  };

  const handleSeek = (event) => {
    const nextTime = Number(event.target.value);
    audioRef.current.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const addToQueue = (track) => {
    setQueue((existing) => {
      if (existing.some((item) => item._id === track._id)) return existing;
      return [...existing, track];
    });
  };

  const playFromList = (track) => playTrack(track, filteredTracks);

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="Dhun home"><span className="brand-mark">♫</span><span>Dhun</span></a>
        <nav className="main-nav" aria-label="Main navigation"><button className={activeView === 'discover' ? 'active' : ''} onClick={() => setActiveView('discover')}>Discover</button><button className={activeView === 'library' ? 'active' : ''} onClick={() => { setActiveView('library'); loadLibrary(); }}>Library</button><button className={activeView === 'artist' ? 'active' : ''} onClick={() => { setActiveView('artist'); loadArtistStudio(); }}>Artist Studio</button><button className={activeView === 'admin' ? 'active' : ''} onClick={() => { setActiveView('admin'); loadAdminDashboard(); }}>Admin</button></nav>
        <div className="topbar-right"><span className="streaming-label"><i /> Music, uninterrupted</span>{currentUser ? <div className="account-actions"><span className="account-name">{currentUser.displayName} · {currentUser.role}</span><button className="secondary-button" onClick={signOut}>Sign out</button></div> : <button className="secondary-button" onClick={() => { setAuthMode('login'); setAuthOpen(true); }}>Log in / Sign up</button>}</div>
      </header>

      <main className="content" id="home">
        {authOpen && <div className="auth-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false); }}><section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-heading"><button className="auth-close" onClick={() => setAuthOpen(false)} aria-label="Close">×</button><p className="eyebrow">WELCOME TO DHUN</p><h2 id="auth-heading">{authMode === 'login' ? 'Welcome back' : 'Create your account'}</h2><p className="muted-copy">{authMode === 'login' ? 'Sign in to access your library and creator tools.' : 'Join Dhun and start building your music library.'}</p>{authError && <div className="notice" role="alert">{authError}</div>}<form className="artist-form" onSubmit={submitAuth}>{authMode === 'register' && <label>Display name<input required minLength="2" maxLength="50" value={authForm.displayName} onChange={(event) => setAuthForm({ ...authForm, displayName: event.target.value })} /></label>}<label>Email<input type="email" required autoComplete="email" value={authForm.email} onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })} /></label><label>Password<input type="password" required minLength="8" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} value={authForm.password} onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })} /></label>{authMode === 'register' && <label>Account type<select value={authForm.role} onChange={(event) => setAuthForm({ ...authForm, role: event.target.value })}><option value="user">Listener</option><option value="artist">Artist</option></select></label>}<button className="primary-button" type="submit" disabled={authBusy}>{authBusy ? 'Please wait…' : authMode === 'login' ? 'Log in' : 'Create account'}</button></form><p className="auth-switch">{authMode === 'login' ? 'New to Dhun?' : 'Already have an account?'} <button onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setAuthError(''); }}> {authMode === 'login' ? 'Create an account' : 'Log in'}</button></p></section></div>}
        <section className="welcome-row">
          <div><p className="eyebrow">YOUR SOUND, YOUR SPACE</p><h1>Find your <span>frequency.</span></h1><p className="welcome-copy">A lighter way to listen. Pick a track and settle in.</p></div>
          <div className="sound-orb" aria-hidden="true"><span>♫</span></div>
        </section>

        {activeView === 'library' && <section className="library-section" id="library" aria-labelledby="library-heading">
          <div className="section-heading"><div><p className="eyebrow">YOUR COLLECTION</p><h2 id="library-heading">Your library</h2></div><button className="secondary-button" onClick={loadLibrary}>Refresh</button></div>
          {libraryError && <div className="notice" role="alert">{libraryError}</div>}
          {!accessToken ? <div className="empty-state"><div className="empty-icon">♡</div><h3>Your music, saved your way</h3><p>Log in to create playlists and keep your favourite tracks in one place. Use the Log in / Sign up button to access your account.</p></div> : libraryLoading ? <div className="empty-state">Loading your library…</div> : <>
            <form className="create-playlist-form" onSubmit={createPlaylist}><input value={playlistName} onChange={(event) => setPlaylistName(event.target.value)} maxLength="80" placeholder="Give your playlist a name" aria-label="New playlist name" /><button type="submit" disabled={!playlistName.trim()}>＋ Create playlist</button></form>
            <div className="library-grid"><section><div className="library-subheading"><h3>Playlists</h3><span>{playlists.length}</span></div>{playlists.length ? playlists.map((playlist) => <button key={playlist._id} className={`playlist-card ${selectedPlaylist?._id === playlist._id ? 'chosen' : ''}`} onClick={() => openPlaylist(playlist)}><span className="playlist-symbol">♫</span><span><strong>{playlist.name}</strong><small>{playlist.trackCount ?? playlist.tracks?.length ?? 0} tracks · {playlist.visibility}</small></span></button>) : <p className="muted-copy">Create your first playlist above.</p>}</section>
              <section><div className="library-subheading"><h3>Favourites</h3><span>{favorites.length}</span></div>{favorites.length ? favorites.map((track) => <div className="library-track" key={track._id}><button onClick={() => playTrack(track, favorites)}><strong>{track.title}</strong><small>{track.artistName}</small></button><button className="heart-button active-heart" onClick={() => toggleFavorite(track)} aria-label={`Remove ${track.title} from favourites`}>♥</button></div>) : <p className="muted-copy">Tap the heart on any track to save it here.</p>}</section></div>
            {selectedPlaylist && <section className="selected-playlist"><div className="library-subheading"><div><p className="eyebrow">PLAYLIST</p><h3>{selectedPlaylist.name}</h3><span>{selectedPlaylist.tracks?.length || 0} tracks · {selectedPlaylist.visibility}</span></div><div className="playlist-actions"><button className="secondary-button" onClick={togglePlaylistVisibility}>Make {selectedPlaylist.visibility === 'public' ? 'private' : 'public'}</button><button className="danger-button" onClick={deleteSelectedPlaylist}>Delete</button></div></div>{selectedPlaylist.description && <p className="muted-copy">{selectedPlaylist.description}</p>}{selectedPlaylist.tracks?.length ? selectedPlaylist.tracks.map((track, index) => <div className="library-track" key={track._id}><button onClick={() => playTrack(track, selectedPlaylist.tracks)}><strong>{index + 1}. {track.title}</strong><small>{track.artistName}</small></button><div className="track-order-actions"><button onClick={() => movePlaylistTrack(track._id, -1)} aria-label={`Move ${track.title} up`} disabled={index === 0}>↑</button><button onClick={() => movePlaylistTrack(track._id, 1)} aria-label={`Move ${track.title} down`} disabled={index === selectedPlaylist.tracks.length - 1}>↓</button><button className="remove-track" onClick={() => removeTrackFromPlaylist(track._id)}>Remove</button></div></div>) : <p className="muted-copy">Your playlist is empty. Add tracks from Discover.</p>}</section>}
          </>}
        </section>}

        {activeView === 'artist' && <section className="artist-section" aria-labelledby="artist-heading">
          <div className="section-heading"><div><p className="eyebrow">CREATOR WORKSPACE</p><h2 id="artist-heading">Artist Studio</h2><p className="welcome-copy">Manage your artist identity, submit releases and follow your audience.</p></div><button className="secondary-button" onClick={loadArtistStudio}>Refresh</button></div>
          {artistError && <div className="notice" role="alert">{artistError}</div>}
          {artistNotice && <div className="artist-success" role="status">{artistNotice}</div>}
          {artistLoading ? <div className="empty-state">Loading Artist Studio…</div> : artistError && !artistData ? <div className="empty-state"><div className="empty-icon">♫</div><h3>Artist access required</h3><p>Sign in with an account whose role is <strong>artist</strong>. Artist accounts can manage profiles and submit track details here.</p></div> : artistData && <>
            <div className="artist-stat-grid">
              <article className="artist-stat"><span>Total plays</span><strong>{artistData.stats.totalPlays.toLocaleString()}</strong><small>All approved releases</small></article>
              <article className="artist-stat"><span>Listeners</span><strong>{artistData.stats.uniqueListeners.toLocaleString()}</strong><small>Unique accounts</small></article>
              <article className="artist-stat"><span>Last 30 days</span><strong>{artistData.stats.playsLast30Days.toLocaleString()}</strong><small>Plays in the last month</small></article>
              <article className="artist-stat"><span>Published tracks</span><strong>{artistData.stats.publishedTracks}</strong><small>{artistData.stats.pendingSubmissions} awaiting review</small></article>
            </div>
            <div className="artist-grid">
              <section className="artist-panel"><div className="library-subheading"><div><p className="eyebrow">YOUR IDENTITY</p><h3>Artist profile</h3></div></div>
                <form className="artist-form" onSubmit={saveArtistProfile}>
                  <label>Artist / stage name<input required minLength="2" maxLength="80" value={artistForm.artistName} onChange={(event) => setArtistForm({ ...artistForm, artistName: event.target.value })} /></label>
                  <label>Bio<textarea maxLength="1000" rows="4" value={artistForm.bio} onChange={(event) => setArtistForm({ ...artistForm, bio: event.target.value })} placeholder="Tell listeners about your music…" /></label>
                  <label>Profile image URL<input type="url" value={artistForm.avatarUrl} onChange={(event) => setArtistForm({ ...artistForm, avatarUrl: event.target.value })} placeholder="https://…" /></label>
                  <label>Cover image URL<input type="url" value={artistForm.coverUrl} onChange={(event) => setArtistForm({ ...artistForm, coverUrl: event.target.value })} placeholder="https://…" /></label>
                  <label>Genres <span className="muted-copy">(comma separated)</span><input value={artistForm.genres} onChange={(event) => setArtistForm({ ...artistForm, genres: event.target.value })} placeholder="Indie, Pop, Hip-hop" /></label>
                  <label>Website URL<input type="url" value={artistForm.website} onChange={(event) => setArtistForm({ ...artistForm, website: event.target.value })} placeholder="https://…" /></label>
                  <label>Instagram URL<input type="url" value={artistForm.instagram} onChange={(event) => setArtistForm({ ...artistForm, instagram: event.target.value })} placeholder="https://instagram.com/…" /></label>
                  <label>YouTube URL<input type="url" value={artistForm.youtube} onChange={(event) => setArtistForm({ ...artistForm, youtube: event.target.value })} placeholder="https://youtube.com/…" /></label>
                  <button className="secondary-button" type="submit">Save profile</button>
                </form>
              </section>
              <section className="artist-panel"><div className="library-subheading"><div><p className="eyebrow">RELEASE PIPELINE</p><h3>Submit track details</h3></div></div>
                <div className="artist-info">Upload an audio file you own or are authorised to distribute. Files are stored privately and only become playable after admin approval.</div>
                <form className="artist-form" onSubmit={submitArtistTrack}>
                  <label>Track title<input required maxLength="160" value={submissionForm.title} onChange={(event) => setSubmissionForm({ ...submissionForm, title: event.target.value })} /></label>
                  <label>Album / release name<input maxLength="120" value={submissionForm.albumName} onChange={(event) => setSubmissionForm({ ...submissionForm, albumName: event.target.value })} /></label>
                  <div className="artist-form-row"><label>Genre<input maxLength="40" value={submissionForm.genre} onChange={(event) => setSubmissionForm({ ...submissionForm, genre: event.target.value })} /></label><label>Duration (seconds)<input required type="number" min="1" max="3600" step="1" value={submissionForm.durationSeconds} onChange={(event) => setSubmissionForm({ ...submissionForm, durationSeconds: event.target.value })} /></label></div>
                  <label>Artwork URL<input type="url" value={submissionForm.artworkUrl} onChange={(event) => setSubmissionForm({ ...submissionForm, artworkUrl: event.target.value })} placeholder="https://…" /></label>
                  <label>Release date<input type="date" value={submissionForm.releaseDate} onChange={(event) => setSubmissionForm({ ...submissionForm, releaseDate: event.target.value })} /></label>
                  <label>Audio file (MP3, WAV, M4A, AAC, OGG, FLAC or WebM; max 50 MB)<input type="file" name="audio" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.webm" required /></label>
                  <label>Rights notes<textarea rows="2" maxLength="1000" value={submissionForm.rightsNotes} onChange={(event) => setSubmissionForm({ ...submissionForm, rightsNotes: event.target.value })} placeholder="Optional ownership / licensing details" /></label>
                  <label className="rights-check"><input type="checkbox" checked={submissionForm.rightsConfirmed} onChange={(event) => setSubmissionForm({ ...submissionForm, rightsConfirmed: event.target.checked })} /> I own or control the rights needed to submit this recording for distribution.</label>
                  <button className="secondary-button" type="submit" disabled={!submissionForm.rightsConfirmed}>Submit for review</button>
                </form>
              </section>
            </div>
            <div className="artist-grid artist-lower-grid">
              <section className="artist-panel"><div className="library-subheading"><div><p className="eyebrow">PERFORMANCE</p><h3>Top tracks</h3></div></div>
                {artistData.topTracks.length ? artistData.topTracks.map((track) => <div className="library-track" key={track._id}><div className="artist-track-meta"><strong>{track.title}</strong><small>{track.artistName}</small></div><strong className="artist-play-count">{track.plays.toLocaleString()} plays</strong></div>) : <p className="muted-copy">Your approved tracks will appear here once listeners start playing them.</p>}
              </section>
              <section className="artist-panel"><div className="library-subheading"><div><p className="eyebrow">TRACK REVIEW</p><h3>Submission history</h3></div><span>{artistSubmissions.length}</span></div>
                {artistSubmissions.length ? artistSubmissions.map((item) => <div className="submission-row" key={item._id}><div><strong>{item.title}</strong><small>{item.albumName || 'Single'} · {new Date(item.createdAt).toLocaleDateString()}</small>{item.reviewNotes && <p className="muted-copy">{item.reviewNotes}</p>}</div><span className={`submission-status status-${item.status}`}>{item.status}</span></div>) : <p className="muted-copy">No submissions yet. Your first release starts here.</p>}
              </section>
            </div>
          </>}
        </section>}

        {activeView === 'admin' && <section className="admin-section" aria-labelledby="admin-heading">
          <div className="section-heading"><div><p className="eyebrow">PLATFORM CONTROL</p><h2 id="admin-heading">Admin Dashboard</h2><p className="welcome-copy">Review artist releases, monitor the catalogue and manage account access.</p></div><button className="secondary-button" onClick={loadAdminDashboard}>Refresh</button></div>
          {adminError && <div className="notice" role="alert">{adminError}</div>}
          {adminNotice && <div className="artist-success" role="status">{adminNotice}</div>}
          {!accessToken ? <div className="empty-state"><div className="empty-icon">⚙</div><h3>Administrator access required</h3><p>Sign in with an account whose role is <strong>admin</strong>. Admin APIs are protected on the server.</p></div> : adminLoading && !adminData ? <div className="empty-state">Loading Admin Dashboard…</div> : adminError && !adminData ? <div className="empty-state"><div className="empty-icon">⚙</div><h3>Admin access required</h3><p>Your account does not have permission to view platform administration.</p></div> : adminData && <>
            <div className="artist-stat-grid admin-stat-grid">
              <article className="artist-stat"><span>Total accounts</span><strong>{adminData.users.toLocaleString()}</strong><small>Registered users</small></article>
              <article className="artist-stat"><span>Artists</span><strong>{adminData.artists.toLocaleString()}</strong><small>Creator accounts</small></article>
              <article className="artist-stat"><span>Published tracks</span><strong>{adminData.publishedTracks.toLocaleString()}</strong><small>Approved and playable</small></article>
              <article className="artist-stat"><span>Total plays</span><strong>{adminData.totalPlays.toLocaleString()}</strong><small>Recorded play events</small></article>
            </div>
            <section className="admin-panel">
              <div className="library-subheading"><div><p className="eyebrow">CONTENT MODERATION</p><h3>Artist release submissions</h3></div><span>{adminData.submissions.pending} pending</span></div>
              <div className="admin-toolbar"><label>Submission status<select value={adminStatusFilter} onChange={(event) => setAdminStatusFilter(event.target.value)}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></label><button className="secondary-button" onClick={loadAdminDashboard}>Apply filter</button></div>
              {adminSubmissions.length ? adminSubmissions.map((item) => <article className="admin-submission" key={item._id}>
                <div className="admin-submission-heading"><div><strong>{item.title}</strong><small>{item.albumName || 'Single'} · {item.genre || 'Genre not set'} · {Math.floor(item.durationSeconds / 60)}:{String(item.durationSeconds % 60).padStart(2, '0')}</small><small>Submitted by {item.artist?.displayName || 'Unknown artist'} ({item.artist?.email || 'no email'}) · {new Date(item.createdAt).toLocaleDateString()}</small></div><span className={`submission-status status-${item.status}`}>{item.status}</span></div>
                {item.artworkUrl && <a className="admin-artwork-link" href={item.artworkUrl} target="_blank" rel="noreferrer">View artwork</a>}
                <p className="admin-rights-copy"><strong>Rights declaration:</strong> {item.rightsConfirmed ? 'Artist confirmed ownership / control of rights.' : 'No rights confirmation recorded.'} {item.rightsNotes}</p>
                {item.reviewNotes && <p className="muted-copy">Review note: {item.reviewNotes}</p>}
                {item.status === 'pending' && <><label className="admin-note-label">Review notes<textarea rows="2" maxLength="1000" value={adminReviewNotes[item._id] || ''} onChange={(event) => setAdminReviewNotes((current) => ({ ...current, [item._id]: event.target.value }))} placeholder="Add feedback for the artist; required when rejecting." /></label><div className="admin-review-actions"><button className="secondary-button" onClick={() => reviewSubmission(item._id, 'approved')}>Approve metadata</button><button className="danger-button" onClick={() => reviewSubmission(item._id, 'rejected')}>Reject submission</button></div></>}
                {item.status === 'approved' && <p className="admin-rights-copy">Approved and published to the catalogue. The artist rights declaration is recorded for your moderation audit.</p>}
              </article>) : <p className="muted-copy">No {adminStatusFilter} submissions found.</p>}
            </section>
            <section className="admin-panel admin-users-panel">
              <div className="library-subheading"><div><p className="eyebrow">ACCOUNT SAFETY</p><h3>User management</h3></div><span>{adminUsers.length} shown</span></div>
              <div className="admin-toolbar"><label>Search accounts<input value={adminSearch} onChange={(event) => setAdminSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') loadAdminDashboard(); }} placeholder="Name or email" /></label><label>Role<select value={adminRoleFilter} onChange={(event) => setAdminRoleFilter(event.target.value)}><option value="">All roles</option><option value="user">User</option><option value="artist">Artist</option><option value="admin">Admin</option></select></label><button className="secondary-button" onClick={loadAdminDashboard}>Search</button></div>
              {adminUsers.length ? <div className="admin-user-list">{adminUsers.map((user) => <div className="admin-user-row" key={user._id}><div><strong>{user.displayName}</strong><small>{user.email}</small></div><span className="admin-role">{user.role}</span><span className={user.isActive ? 'account-active' : 'account-inactive'}>{user.isActive ? 'Active' : 'Suspended'}</span><button className={user.isActive ? 'danger-button' : 'secondary-button'} onClick={() => setUserActive(user._id, !user.isActive)}>{user.isActive ? 'Suspend' : 'Reactivate'}</button></div>)}</div> : <p className="muted-copy">No matching accounts.</p>}
            </section>
            <p className="admin-safety-note">Approval publishes the uploaded audio to the catalogue. Artist rights declarations are not independent legal verification; review the submission and maintain appropriate distribution permissions.</p>
          </>}
        </section>}

        {activeView === 'discover' && <section className="catalogue-section" aria-labelledby="tracks-heading">
          <div className="section-heading"><div><p className="eyebrow">THE COLLECTION</p><h2 id="tracks-heading">Tracks to explore</h2></div><label className="search-box"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tracks or artists" aria-label="Search tracks or artists" /></label></div>
          {error && <div className="notice" role="alert">{error}</div>}
          {loading ? <div className="empty-state">Loading your music…</div> : filteredTracks.length === 0 ? <div className="empty-state"><div className="empty-icon">♫</div><h3>{search ? 'No matches found' : 'Your catalogue is waiting'}</h3><p>{search ? 'Try another title or artist.' : 'Approved, licensed tracks will appear here when they are added to Dhun.'}</p></div> : (
            <div className="track-list">{filteredTracks.map((track, index) => (
              <article className={`track-row ${currentTrack?._id === track._id ? 'selected' : ''}`} key={track._id}>
                <button className="track-art" onClick={() => playFromList(track)} aria-label={`Play ${track.title}`}>
                  {track.artworkUrl ? <img src={track.artworkUrl} alt={`${track.title} artwork`} /> : <span>♫</span>}
                  <span className="art-play">▶</span>
                </button>
                <button className="track-meta" onClick={() => playFromList(track)}><strong>{track.title}</strong><span>{track.artistName}{track.albumName ? ` · ${track.albumName}` : ''}</span></button>
                <span className="track-duration">{formatTime(track.durationSeconds)}</span>
                <button className="queue-add" onClick={() => addToQueue(track)} aria-label={`Add ${track.title} to queue`} title="Add to queue">＋</button>
                <button className={`heart-button ${favorites.some((item) => item._id === track._id) ? 'active-heart' : ''}`} onClick={() => toggleFavorite(track)} aria-label={`${favorites.some((item) => item._id === track._id) ? 'Remove from' : 'Add to'} favourites`}>♥</button>
                <button className="queue-add" onClick={() => { setActiveView('library'); if (!selectedPlaylist) setLibraryError('Create or open a playlist, then add this track.'); else addTrackToPlaylist(track); }} aria-label={`Add ${track.title} to selected playlist`} title="Add to playlist">▤</button>
                <button className="row-play" onClick={() => playFromList(track)} aria-label={`Play ${track.title}`}>{currentTrack?._id === track._id && isPlaying ? 'Ⅱ' : '▶'}</button>
              </article>
            ))}</div>
          )}
        </section>}
      </main>

      <audio ref={audioRef} onTimeUpdate={() => setCurrentTime(audioRef.current?.currentTime || 0)} onLoadedMetadata={() => setDuration(audioRef.current?.duration || currentTrack?.durationSeconds || 0)} onPlay={() => setIsPlaying(true)} onPause={() => setIsPlaying(false)} onEnded={handleEnded} onError={() => { if (currentTrack) setError('The audio source could not be loaded. Check that its authorised playback URL is valid.'); }} />

      <footer className={`player-dock ${expanded ? 'expanded' : ''}`}>
        {expanded && <div className="expanded-art">{currentTrack?.artworkUrl ? <img src={currentTrack.artworkUrl} alt={`${currentTrack.title} artwork`} /> : <span>♫</span>}</div>}
        <div className="now-playing">
          <div className="mini-art">{currentTrack?.artworkUrl ? <img src={currentTrack.artworkUrl} alt="" /> : <span>♫</span>}</div>
          <div className="now-meta"><strong>{currentTrack?.title || 'Choose a track'}</strong><span>{currentTrack?.artistName || 'Dhun player'}</span></div>
        </div>
        <div className="player-center">
          <div className="transport-controls">
            <button className={`control-button ${shuffle ? 'active-control' : ''}`} onClick={() => setShuffle((value) => !value)} aria-label="Toggle shuffle" title="Shuffle">⤨</button>
            <button className="control-button" onClick={previousTrack} aria-label="Previous track">|◀</button>
            <button className="play-button" onClick={togglePlay} disabled={sourceLoading} aria-label={isPlaying ? 'Pause' : 'Play'}>{sourceLoading ? '…' : isPlaying ? 'Ⅱ' : '▶'}</button>
            <button className="control-button" onClick={nextTrack} aria-label="Next track">▶|</button>
            <button className={`control-button ${repeat !== 'off' ? 'active-control' : ''}`} onClick={() => setRepeat((value) => value === 'off' ? 'all' : value === 'all' ? 'one' : 'off')} aria-label={`Repeat ${repeat}`} title={`Repeat: ${repeat}`}>{repeat === 'one' ? '↻¹' : '↻'}</button>
          </div>
          <div className="timeline"><span>{formatTime(currentTime)}</span><input type="range" min="0" max={Math.max(duration, 0)} step="0.1" value={Math.min(currentTime, duration || 0)} onChange={handleSeek} aria-label="Seek track" disabled={!currentTrack || !duration} /><span>{formatTime(duration || currentTrack?.durationSeconds || 0)}</span></div>
        </div>
        <div className="player-tools"><button className={`control-button ${showQueue ? 'active-control' : ''}`} onClick={() => setShowQueue((value) => !value)} aria-label="Toggle queue" title="Queue">☷</button><div className="volume-control"><span>◖</span><input type="range" min="0" max="1" step="0.01" value={volume} onChange={(event) => setVolume(Number(event.target.value))} aria-label="Volume" /></div><button className="control-button expand-button" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? 'Collapse player' : 'Expand player'}>{expanded ? '⌄' : '⌃'}</button></div>
        {showQueue && <div className="queue-popover"><div className="queue-heading"><strong>Up next</strong><span>{queue.length} tracks</span></div>{queue.length ? queue.map((track, index) => <button key={track._id} className={`queue-item ${index === currentIndex ? 'current' : ''}`} onClick={() => playTrack(track, queue)}><span>{track.title}</span><small>{track.artistName}</small></button>) : <p className="queue-empty">Add tracks with the + button.</p>}</div>}
      </footer>
    </div>
  );
}

export default App;
