import React, { useEffect, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { ActionButton } from '../components/ActionButton';
import { ThemeToggle } from '../components/ThemeToggle';
import { getAuthErrorMessage } from '../lib/authErrors';
import { createEmailAccount, requestPasswordReset, signInWithEmail, supabase } from '../lib/supabase';
import { useTheme } from '../theme/ThemeContext';
import { useExperience } from '../theme/ExperienceContext';

/**
 * Account and profile view for anonymous guests and email accounts.
 * Profile data and statistics come from Supabase; form values and upload
 * previews stay local until the corresponding save action succeeds.
 *
 * @param {{ initialName?: string, onAccountReady: (name: string) => void, onAccountDeleted: () => void, onClose: () => void }} props
 */
export function ProfileScreen({ initialName = '', recoveryMode = false, onRecoveryComplete, onAccountReady, onAccountDeleted, onClose }) {
  const { palette } = useTheme();
  const { width } = useWindowDimensions();
  const styles = createStyles(palette);
  const [profile, setProfile] = useState(null);
  const [session, setSession] = useState(null);
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [photo, setPhoto] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState('create');

  useEffect(() => { loadProfile(); }, []);

  /** Load the persisted auth session, profile metrics, and a signed avatar URL. */
  async function loadProfile() {
    if (!supabase) {
      setMessage('Online accounts are not configured yet. Please try again later.');
      setLoading(false);
      return;
    }
    try {
      const { data: { session: currentSession }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      setSession(currentSession);
      if (!currentSession) {
        setProfile(null);
        setLoading(false);
        return;
      }
      const { data, error } = await supabase.rpc('get_my_profile');
      if (error) throw error;
      setProfile(data);
      setName(data?.display_name || currentSession.user.user_metadata?.display_name || initialName);
      if (data?.avatar_path) {
        const { data: signed } = await supabase.storage.from('avatars').createSignedUrl(data.avatar_path, 3600);
        setPhoto(signed?.signedUrl || null);
      }
    } catch (error) {
      setMessage(getAuthErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  /** Create an email account or sign into one, then return control to App. */
  async function submitAccount() {
    setBusy(true);
    setMessage('');
    try {
      if (authMode === 'create') {
        if (!name.trim()) throw new Error('Add the name you want friends to see before creating your account.');
        const result = await createEmailAccount(email, password, name);
        if (result.session) {
          onAccountReady(name.trim());
        } else {
          setAuthMode('signin');
          setMessage('Account started. Check your email for a confirmation link, then return here and sign in.');
        }
      } else {
        const result = await signInWithEmail(email, password);
        const accountName = name.trim() || result.user.user_metadata?.display_name || '';
        onAccountReady(accountName);
      }
    } catch (error) {
      setMessage(getAuthErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  /** Request an email reset link; the response avoids revealing account existence. */
  async function sendPasswordReset() {
    setBusy(true);
    setMessage('');
    try {
      await requestPasswordReset(email);
      setMessage('If an account exists for that email, a password reset link is on its way.');
    } catch (error) {
      setMessage(getAuthErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  /** Save the new password only from a Supabase recovery session. */
  async function saveNewPassword() {
    if (password !== confirmPassword) {
      setMessage('Those passwords do not match.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { data: { user }, error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      onRecoveryComplete?.();
      onAccountReady(user?.user_metadata?.display_name || name);
    } catch (error) {
      setMessage(getAuthErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  /** Save the profile name through its owner-checked database RPC. */
  async function saveName() {
    if (!profile?.id) {
      setMessage('Your name will be saved when you create or join your first room.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.rpc('update_my_profile', { p_name: name.trim() });
      if (error) throw error;
      setMessage('Name saved.');
      await loadProfile();
    } catch (error) {
      setMessage(getAuthErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  /**
   * Select, square-crop, resize, compress, and upload an avatar.
   * The server bucket is private; the stored path is not a public image URL.
   */
  async function choosePhoto() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setMessage('Allow photo access to choose a profile image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.85 });
    if (result.canceled) return;
    setBusy(true);
    setMessage('');
    try {
      const asset = result.assets[0];
      const processed = await ImageManipulator.manipulateAsync(asset.uri, [{ resize: { width: 512, height: 512 } }], { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG });
      const blob = await (await fetch(processed.uri)).blob();
      if (blob.size > 5 * 1024 * 1024) throw new Error('Photo must be smaller than 5 MB.');
      const { data: { user } } = await supabase.auth.getUser();
      const path = `${user.id}/avatar.jpg`;
      const { error } = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: true });
      if (error) throw error;
      const { error: profileError } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', user.id);
      if (profileError) throw profileError;
      setMessage('Profile photo updated.');
      await loadProfile();
    } catch (error) {
      setMessage(getAuthErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  /** Upgrade the current anonymous identity so its profile/stats stay attached. */
  async function saveGuestAccount() {
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.auth.updateUser({ email: email.trim(), password });
      if (error) throw error;
      setMessage('We sent a verification email. Confirm it to secure this guest profile and keep its stats.');
    } catch (error) {
      setMessage(getAuthErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  /** Clear the current auth session and return to the landing page. */
  async function signOut() {
    await supabase.auth.signOut();
    onClose();
  }

  /** Require platform confirmation before invoking the account-deletion RPC. */
  async function deleteAccount() {
    const remove = async () => {
      setBusy(true);
      try {
        const { error } = await supabase.rpc('delete_my_account');
        if (error) throw error;
        await supabase.auth.signOut();
        onAccountDeleted();
        onClose();
      } catch (error) {
        setMessage(getAuthErrorMessage(error));
      } finally {
        setBusy(false);
      }
    };
    if (typeof window !== 'undefined' && window.confirm) {
      if (window.confirm('Delete your account and profile photo? Completed match records will remain anonymized.')) await remove();
    } else {
      Alert.alert('Delete account', 'Delete your account and profile photo?', [
        { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: remove },
      ]);
    }
  }

  if (loading) return <View style={styles.loading}><Text style={styles.help}>Loading your profile…</Text></View>;

  if (recoveryMode) return (
    <ScrollView contentContainerStyle={[styles.page,{padding:width<390?16:24}]}>
      <View style={styles.header}><TouchableOpacity accessibilityRole="button" onPress={onClose}><Text style={styles.back}>← Back</Text></TouchableOpacity><Text style={styles.heading}>Choose a new password</Text><ThemeToggle /></View>
      <View style={styles.card}>
        <Text style={styles.help}>Set a new password for your account. Use at least 8 characters.</Text>
        <Text style={styles.fieldLabel}>New password</Text><TextInput accessibilityLabel="New password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry autoComplete="new-password" style={styles.input} />
        <Text style={styles.fieldLabel}>Confirm new password</Text><TextInput accessibilityLabel="Confirm new password" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Enter it again" secureTextEntry autoComplete="new-password" style={styles.input} />
        <ActionButton label={busy ? 'Please wait…' : 'Save new password'} color={palette.coral} onPress={saveNewPassword} disabled={busy || password.length < 8 || confirmPassword.length < 8} />
      </View>

      {message ? <Text accessibilityRole="alert" style={styles.message}>{message}</Text> : null}
    </ScrollView>
  );

  if (!session) return (
    <ScrollView contentContainerStyle={[styles.page,{padding:width<390?16:24}]}>
      <View style={styles.header}><TouchableOpacity accessibilityRole="button" onPress={onClose}><Text style={styles.back}>← Back</Text></TouchableOpacity><Text style={styles.heading}>Your account</Text><ThemeToggle /></View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Play without signing up</Text>
        <Text style={styles.help}>A guest profile is quickest. An email account lets you sign in on another device and keep your stats.</Text>
        <View style={styles.modeRow}>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: authMode === 'create' }} onPress={() => { setAuthMode('create'); setMessage(''); }} style={[styles.modeButton, authMode === 'create' && styles.modeSelected]}><Text style={[styles.modeText, authMode === 'create' && styles.modeTextSelected]}>Create account</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: authMode === 'signin' }} onPress={() => { setAuthMode('signin'); setMessage(''); }} style={[styles.modeButton, authMode === 'signin' && styles.modeSelected]}><Text style={[styles.modeText, authMode === 'signin' && styles.modeTextSelected]}>Sign in</Text></TouchableOpacity>
        </View>
        {authMode === 'create' ? <><Text style={styles.fieldLabel}>Name friends will see</Text><TextInput accessibilityLabel="Name friends will see" value={name} onChangeText={setName} maxLength={24} placeholder="Your name" placeholderTextColor={palette.muted} style={styles.input} /></> : null}
        <Text style={styles.fieldLabel}>Email</Text><TextInput accessibilityLabel="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" autoComplete="email" keyboardType="email-address" style={styles.input} />
        {authMode === 'reset' ? <>
          <Text style={styles.help}>Enter your account email and we’ll send a secure link to choose a new password.</Text>
          <ActionButton label={busy ? 'Sending…' : 'Email reset link'} color={palette.coral} onPress={sendPasswordReset} disabled={busy || !email.includes('@')} />
          <TouchableOpacity accessibilityRole="button" onPress={() => { setAuthMode('signin'); setMessage(''); }}><Text style={styles.accountLink}>Back to sign in</Text></TouchableOpacity>
        </> : <>
          <Text style={styles.fieldLabel}>Password</Text><TextInput accessibilityLabel="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry autoComplete={authMode === 'create' ? 'new-password' : 'current-password'} style={styles.input} />
          <ActionButton label={busy ? 'Please wait…' : authMode === 'create' ? 'Create free account' : 'Sign in'} color={palette.coral} onPress={submitAccount} disabled={busy || !email.includes('@') || password.length < 8 || (authMode === 'create' && !name.trim())} />
          {authMode === 'signin' ? <TouchableOpacity accessibilityRole="button" onPress={() => { setAuthMode('reset'); setMessage(''); setPassword(''); }}><Text style={styles.accountLink}>Forgot your password?</Text></TouchableOpacity> : null}
        </>}
        <Text style={styles.footnote}>You can play as a guest without an email. If guest access is off for this game, use an email account or ask the host to enable guest sign-ins.</Text>
      </View>
      <ExperienceSettings />
      {message ? <Text accessibilityRole="alert" style={styles.message}>{message}</Text> : null}
    </ScrollView>
  );

  const isGuest = session.user.is_anonymous;
  return (
    <ScrollView contentContainerStyle={[styles.page,{padding:width<390?16:24}]}>
      <View style={styles.header}><TouchableOpacity accessibilityRole="button" onPress={onClose}><Text style={styles.back}>← Back</Text></TouchableOpacity><Text style={styles.heading}>{isGuest ? 'Guest profile' : 'Your profile'}</Text><ThemeToggle /></View>
      {message ? <Text accessibilityRole="alert" style={styles.message}>{message}</Text> : null}
      <View style={styles.card}>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Choose profile photo" onPress={choosePhoto} style={styles.photo}>{photo ? <Image source={{ uri: photo }} style={styles.image} /> : <Text style={styles.photoEmoji}>🙂</Text>}</TouchableOpacity>
        <Text style={styles.help}>Tap to add a profile photo</Text>
        <Text style={styles.fieldLabel}>Your player name</Text>
        <TextInput accessibilityLabel="Display name" value={name} onChangeText={setName} maxLength={24} placeholder="Your name" placeholderTextColor={palette.muted} style={styles.input} />
        <ActionButton label="Save name" color={palette.coral} onPress={saveName} disabled={busy} />
      </View>
      <ExperienceSettings />
      <View style={styles.card}><Text style={styles.cardTitle}>Your stats</Text>{profile?.id ? <><Metric label="Rounds played" value={profile.rounds}/><Metric label="Imposter escapes" value={`${profile.escapes}/${profile.imposter_rounds}`}/><Metric label="Escape rate" value={profile.escape_rate===null?'Not enough games':`${Math.round(profile.escape_rate*100)}%`}/><Metric label="Correct civilian picks" value={profile.accuracy===null?'Not enough games':`${Math.round(profile.accuracy*100)}%`}/><Metric label="Players fooled" value={profile.fooled}/><Text style={styles.cardTitle}>Titles</Text>{profile.achievements?.length?profile.achievements.map((item,index)=><Text key={`${item.title}-${index}`} style={styles.titleRow}>🏅 {item.title}</Text>):<Text style={styles.help}>Finish a match to earn your first title.</Text>}</>:<Text style={styles.help}>Your stats will appear after your first scored round.</Text>}</View>
      {isGuest ? <View style={styles.card}><Text style={styles.cardTitle}>Keep this profile on other devices</Text><Text style={styles.help}>Add an email and password to turn this guest profile into an account. We’ll email you a verification link; your game stats stay with this profile.</Text><Text style={styles.fieldLabel}>Email</Text><TextInput accessibilityLabel="Email to save guest profile" value={email} onChangeText={setEmail} placeholder="you@example.com" autoCapitalize="none" autoComplete="email" keyboardType="email-address" style={styles.input}/><Text style={styles.fieldLabel}>Password</Text><TextInput accessibilityLabel="Password to save guest profile" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secureTextEntry style={styles.input}/><ActionButton label="Save profile with email" color={palette.ink} onPress={saveGuestAccount} disabled={busy||!email.includes('@')||password.length<8}/></View> : <View style={styles.card}><Text style={styles.cardTitle}>Account</Text><Text style={styles.help}>Signed in as {session.user.email}</Text></View>}
      <View style={styles.card}><TouchableOpacity accessibilityRole="button" onPress={signOut} style={styles.signOut}><Text style={styles.signOutText}>Sign out</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" onPress={deleteAccount} style={styles.signOut}><Text style={styles.deleteText}>Delete account</Text></TouchableOpacity></View>
    </ScrollView>
  );
}

/** One label/value row used by the compact profile statistics panel. */
function Metric({ label, value }) {
  const { palette } = useTheme();
  const styles = createStyles(palette);
  return <View style={styles.metric}><Text style={styles.metricLabel}>{label}</Text><Text style={styles.metricValue}>{value}</Text></View>;
}

/** Preferences for optional game feedback and reduced animation. */
function ExperienceSettings() {
  const { palette } = useTheme();
  const { settings, setPreference, playConfirmSound } = useExperience();
  return <View style={createStyles(palette).card}>
    <Text style={createStyles(palette).cardTitle}>Game experience</Text>
    <Text style={createStyles(palette).help}>Choose the feedback and motion that feels right for you.</Text>
    <PreferenceSwitch label="Sound effects" value={settings.soundEnabled} onChange={value=>setPreference('soundEnabled',value)} palette={palette}/>
    {settings.soundEnabled ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Preview sound effect" onPress={playConfirmSound} style={{minHeight:44,justifyContent:'center'}}><Text style={{color:palette.coral,fontWeight:'800'}}>Preview sound</Text></TouchableOpacity> : null}
    <PreferenceSwitch label="Haptic feedback" value={settings.hapticsEnabled} onChange={value=>setPreference('hapticsEnabled',value)} palette={palette}/>
    <PreferenceSwitch label="Reduce motion" value={settings.reduceMotion} onChange={value=>setPreference('reduceMotion',value)} palette={palette}/>
  </View>;
}

/** Screen-reader labelled switch row with a comfortable touch target. */
function PreferenceSwitch({ label, value, onChange, palette }) {
  const styles = createStyles(palette);
  return <View style={styles.preferenceRow}>
    <Text style={styles.preferenceLabel}>{label}</Text>
    <Switch accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked:value }} value={value} onValueChange={onChange} trackColor={{ false:palette.line, true:palette.mint }} />
  </View>;
}

function createStyles(palette) {
  return StyleSheet.create({
    page: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 24, paddingBottom: 48 },
    loading: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
    back: { color: palette.muted, fontWeight: '700', paddingVertical: 12 },
    heading: { color: palette.ink, fontSize: 25, fontWeight: '900', flex: 1 },
    card: { backgroundColor: palette.card, borderColor: palette.line, borderWidth: 1, borderRadius: 18, padding: 20, marginBottom: 14 },
    cardTitle: { color: palette.ink, fontSize: 18, fontWeight: '900', marginBottom: 8 },
    help: { color: palette.muted, fontSize: 13, lineHeight: 19, marginVertical: 10 },
    footnote: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 14 },
    photo: { width: 88, height: 88, borderRadius: 44, backgroundColor: palette.yellow, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    image: { width: 88, height: 88 }, photoEmoji: { fontSize: 38 },
    input: { minHeight: 48, borderWidth: 1, borderColor: palette.line, borderRadius: 10, paddingHorizontal: 12, marginVertical: 6, color: palette.ink, backgroundColor: palette.input },
    fieldLabel: { color: palette.ink, fontSize: 12, fontWeight: '800', marginTop: 8 },
    modeRow: { flexDirection: 'row', backgroundColor: palette.paper, borderRadius: 12, padding: 4, marginVertical: 10 },
    modeButton: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 42, borderRadius: 9 },
    modeSelected: { backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line },
    modeText: { color: palette.muted, fontWeight: '700' }, modeTextSelected: { color: palette.ink },
    metric: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderColor: palette.line },
    metricLabel: { color: palette.muted }, metricValue: { color: palette.ink, fontWeight: '800' },
    preferenceRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderColor: palette.line },
    preferenceLabel: { color: palette.ink, fontWeight: '700', flex: 1 },
    titleRow: { paddingVertical: 6, color: palette.ink, fontWeight: '700' },
    message: { color: palette.errorText, backgroundColor: palette.errorBg, padding: 12, marginBottom: 12, borderRadius: 10, lineHeight: 19 },
    signOut: { padding: 12, alignItems: 'center' }, signOutText: { color: palette.muted, fontWeight: '700' }, deleteText: { color: palette.errorText, fontWeight: '800' },
  });
}
