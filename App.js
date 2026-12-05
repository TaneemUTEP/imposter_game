import React, { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView, ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { ActionButton } from './src/components/ActionButton';
import { Avatar } from './src/components/Avatar';
import { TextField } from './src/components/TextField';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { ExperienceProvider } from './src/theme/ExperienceContext';
import { ThemeToggle } from './src/components/ThemeToggle';
import { getAuthErrorMessage } from './src/lib/authErrors';
import { getCurrentSession, subscribeToAuthChanges } from './src/lib/authApi';
import { createRoom as createOnlineRoom, joinRoom as joinOnlineRoom } from './src/lib/roomApi';
import { RoomScreen } from './src/screens/RoomScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import * as Linking from 'expo-linking';
import { getRecentRooms, rememberRoom, forgetRoom } from './src/lib/recentRooms';
import { roomCodeFromUrl, wordPackTokenFromUrl } from './src/lib/roomInvites';
import { WordPacksScreen } from './src/screens/WordPacksScreen';

const NAME_KEY = 'imposter.player-name';

/** Root composition: provides theme state to the landing, room, and profile views. */
export default function App() {
  return <ThemeProvider><ExperienceProvider><AppContent /></ExperienceProvider></ThemeProvider>;
}

/**
 * Small screen coordinator for the app's top-level flow.
 * Room/game state lives in RoomScreen; this component only switches between
 * the landing page, account/profile page, and the currently joined room.
 */
function AppContent() {
  const { palette, mode } = useTheme();
  const { width } = useWindowDimensions();
  const styles = makeStyles(palette);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [room, setRoom] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showProfile,setShowProfile]=useState(false);
  const [entryMode, setEntryMode] = useState('choice');
  const [profileInitialAuthMode, setProfileInitialAuthMode] = useState('create');
  const [showWordPacks,setShowWordPacks]=useState(false);
  const [sharedPackToken,setSharedPackToken]=useState(null);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [recentRooms, setRecentRooms] = useState([]);

  useEffect(() => {
    getRecentRooms().then(setRecentRooms);
    const acceptInvite = url => {
      const roomCode = roomCodeFromUrl(url);
      const packToken = wordPackTokenFromUrl(url);
      if (packToken) { setSharedPackToken(packToken); setShowWordPacks(true); }
      if (roomCode) {
        setCode(roomCode);
        setEntryMode('play');
        setMessage('Invite opened. Add your name, then join the room.');
      }
    };
    if (typeof window !== 'undefined') acceptInvite(window.location.href);
    Linking.getInitialURL().then(acceptInvite).catch(() => {});
    const subscription = Linking.addEventListener('url', ({ url }) => acceptInvite(url));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    return subscribeToAuthChanges(event => {
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecovery(true);
        setShowProfile(true);
      }
    });
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(NAME_KEY).then(savedName => {
      if (savedName) setName(savedName);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    getCurrentSession().then(session => {
      if (!session || session.user.is_anonymous) return;
      setEntryMode('play');
      const accountName = session.user.user_metadata?.display_name;
      if (accountName) setName(current => current || accountName);
    }).catch(() => {});
  }, []);

  /** Keep the chosen display name available on this device between launches. */
  function updateName(value) {
    setName(value);
    AsyncStorage.setItem(NAME_KEY, value).catch(() => {});
  }

  /** Forget the device's cached name after the corresponding account is deleted. */
  function clearSavedName() {
    setName('');
    AsyncStorage.removeItem(NAME_KEY).catch(() => {});
  }

  /** Save this room locally for quick return from the landing screen. */
  async function rememberRoomCode(roomCode) {
    setRecentRooms(await rememberRoom(roomCode));
  }

  /** Remove an expired or unwanted room code from this device's recent list. */
  async function removeRecentRoom(roomCode) {
    setRecentRooms(await forgetRoom(roomCode));
  }

  /** Return from account setup and adopt the account's display name locally. */
  function useAccountName(accountName) {
    if (accountName) updateName(accountName);
    setShowProfile(false);
    setEntryMode('play');
    setMessage('You’re signed in. Your name will be used when you create or join a room.');
  }

  /** Open the account form directly in the requested mode. */
  function openProfile(authMode = 'create') {
    setProfileInitialAuthMode(authMode);
    setMessage('');
    setShowProfile(true);
  }

  /** Create a backend room and route into its live lobby. */
  async function createRoom() {
    if (!name.trim()) return setMessage('Add your name first so friends know who opened the room.');
    setBusy(true);
    try { const created = await createOnlineRoom(name); await rememberRoomCode(created.code); setRoom({ id: created.room_id, code: created.code }); setMessage('Room created. Share the code with your friends.'); }
    catch (error) { setMessage(getAuthErrorMessage(error)); }
    finally { setBusy(false); }
  }

  /** Validate the six-character input before asking Supabase to join the room. */
  async function joinRoom(roomCode = code) {
    const requestedCode = typeof roomCode === 'string' ? roomCode : code;
    if (!name.trim()) return setMessage('Add your name before joining.');
    if (requestedCode.trim().length !== 6) return setMessage('Enter the six-character room code.');
    setBusy(true);
    try { const joined = await joinOnlineRoom(requestedCode, name); await rememberRoomCode(joined.code); setRoom({ id: joined.room_id, code: joined.code }); setMessage(joined.waiting ? 'You joined the room queue.' : 'You joined the room.'); }
    catch (error) {
      if (error?.message === 'ROOM_NOT_FOUND') {
        await removeRecentRoom(requestedCode);
        setMessage('That room is no longer active. It may have expired after inactivity. Check the code with your host or create a new room.');
      } else {
        setMessage(getAuthErrorMessage(error));
      }
    }
    finally { setBusy(false); }
  }

  if(showProfile)return <SafeAreaView style={styles.safe}><StatusBar barStyle={mode === 'dark' ? 'light-content' : 'dark-content'} backgroundColor={palette.paper}/><ProfileScreen initialName={name} initialAuthMode={profileInitialAuthMode} recoveryMode={passwordRecovery} onRecoveryComplete={() => setPasswordRecovery(false)} onAccountReady={useAccountName} onAccountDeleted={clearSavedName} onClose={()=>setShowProfile(false)}/></SafeAreaView>;
  if(showWordPacks)return <SafeAreaView style={styles.safe}><StatusBar barStyle={mode === 'dark' ? 'light-content' : 'dark-content'} backgroundColor={palette.paper}/><WordPacksScreen initialShareToken={sharedPackToken} onAccount={()=>openProfile()} onClose={()=>{setShowWordPacks(false);setSharedPackToken(null);}}/></SafeAreaView>;
  if (room) return <SafeAreaView style={styles.safe}><StatusBar barStyle={mode === 'dark' ? 'light-content' : 'dark-content'} backgroundColor={palette.paper} /><RoomScreen room={room} onLeave={() => setRoom(null)} /></SafeAreaView>;

  return <SafeAreaView style={styles.safe}><StatusBar barStyle={mode === 'dark' ? 'light-content' : 'dark-content'} backgroundColor={palette.paper} /><ScrollView contentContainerStyle={[styles.page,{paddingHorizontal:width<600?16:24}]}>
    <View style={[styles.topbar,width<600&&styles.topbarCompact]}><View style={styles.brandMark}><Text style={styles.brandEmoji}>🕵️</Text></View><Text numberOfLines={1} ellipsizeMode="clip" style={[styles.brand,width<600&&styles.brandCompact]}>{width<600?'IMPOSTER':"WHO'S THE IMPOSTER?"}</Text><ThemeToggle /><TouchableOpacity accessibilityRole="button" accessibilityLabel="Word packs" onPress={()=>setShowWordPacks(true)} style={styles.profileButton}><Text style={styles.profileButtonText}>{width<600?'Packs':'Word packs'}</Text></TouchableOpacity>{entryMode === 'play' ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Account" onPress={() => openProfile()} style={styles.profileButton}><Avatar size={30} />{width>=600?<Text style={styles.profileButtonText}>Account</Text>:null}</TouchableOpacity> : null}</View>
    <View style={[styles.hero,width<600&&styles.heroCompact]}><View style={styles.heroTag}><Text style={styles.heroTagText}>{width<600?'THE SOCIAL BLUFFING GAME':'A LITTLE BLUFF GOES A LONG WAY'}</Text></View><Text style={[styles.title,width<600&&styles.titleCompact]}>One word.{ '\n' }One secret.{width<600?'':'\nWho’s faking it?'}</Text><Text style={[styles.subtitle,width<600&&styles.subtitleCompact]}>{width<600?'Find the imposter before they fool the group.':'Everyone gets the same secret word. Well… almost everyone.'}</Text>
      {width>=600 ? <View style={styles.scene}><View style={[styles.person, styles.personOne]}><Text style={styles.personFace}>😎</Text></View><View style={[styles.person, styles.personTwo]}><Text style={styles.personFace}>🤔</Text></View><View style={[styles.person, styles.personThree]}><Text style={styles.personFace}>😈</Text></View><View style={[styles.person, styles.personFour]}><Text style={styles.personFace}>🧐</Text></View><View style={styles.secretCard}><Text style={styles.secretLabel}>THE SECRET WORD</Text><Text style={styles.secretWord}>?????</Text><Text style={styles.secretHint}>One of you doesn’t know it</Text></View><View style={styles.sparkle}><Text>✦</Text></View><View style={styles.sparkleTwo}><Text>✳</Text></View></View> : null}
    </View>
    <View style={[styles.panel,width<600&&styles.panelCompact,{padding:width<600?16:22}]}>
      {entryMode === 'choice' ? <>
        <Text style={styles.panelTitle}>Choose how to play</Text>
        <Text style={styles.panelSub}>Play right away as a guest, or log in to keep your profile and stats across devices.</Text>
        <ActionButton label="Play as Guest" color={palette.coral} onPress={() => { setEntryMode('play'); setMessage(''); }} />
        <View style={{ marginTop: 10 }}><ActionButton label="Log in" color={palette.ink} secondary onPress={() => openProfile('signin')} /></View>
        {message ? <Text accessibilityRole="alert" style={styles.message}>{message}</Text> : null}
      </> : <>
        <TouchableOpacity accessibilityRole="button" onPress={() => { setEntryMode('choice'); setMessage(''); }} style={{ minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' }}>
          <Text style={{ color: palette.muted, fontWeight: '700' }}>Back to options</Text>
        </TouchableOpacity>
        <Text style={styles.panelTitle}>Create or join a game</Text>
        <Text style={styles.panelSub}>Choose the name friends will see. Guest play does not need an account.</Text>
        <TextInput accessibilityLabel="Your name" placeholder="Your name" placeholderTextColor={palette.muted} value={name} onChangeText={updateName} maxLength={24} style={styles.input} returnKeyType="next" />
        <ActionButton label={busy ? 'Connecting...' : 'Create a room'} color={palette.coral} onPress={createRoom} disabled={busy} />
        <View style={styles.divider}><View style={styles.rule} /><Text style={styles.or}>OR JOIN A GAME</Text><View style={styles.rule} /></View>
        <View style={styles.joinRow}><TextField accessibilityLabel="Six-character room code" placeholder="ROOM CODE" value={code} onChangeText={value => setCode(value.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 6))} autoCapitalize="characters" maxLength={6} style={[styles.input, styles.codeInput]} /><TouchableOpacity accessibilityRole="button" disabled={busy} onPress={() => joinRoom()} style={styles.joinButton}><Text style={styles.joinText}>{busy ? '...' : 'Join'}</Text></TouchableOpacity></View>
        <TouchableOpacity accessibilityRole="button" onPress={() => openProfile('signin')}><Text style={styles.accountLink}>Already have an account? Log in</Text></TouchableOpacity>
        {message ? <Text accessibilityRole="alert" style={styles.message}>{message}</Text> : null}
      </>}
    </View>
    {entryMode === 'play' && recentRooms.length ? <View style={{width:'100%',maxWidth:460,alignSelf:'center',marginTop:18,padding:width<390?16:20,backgroundColor:palette.card,borderWidth:1,borderColor:palette.line,borderRadius:18}}><Text style={{color:palette.ink,fontWeight:'900',fontSize:17}}>Recent rooms</Text><Text style={styles.panelSub}>Saved on this device. Old or inactive room codes can be removed.</Text>{recentRooms.map(roomCode=><View key={roomCode} style={{minHeight:52,flexDirection:'row',alignItems:'center',borderTopWidth:1,borderColor:palette.line}}><TouchableOpacity accessibilityRole="button" accessibilityLabel={`Rejoin room ${roomCode}`} disabled={busy} onPress={()=>joinRoom(roomCode)} style={{flex:1,minHeight:50,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:4}}><Text style={{color:palette.ink,letterSpacing:2,fontWeight:'900'}}>{roomCode}</Text><Text style={{color:palette.coral,fontSize:13,fontWeight:'900'}}>{busy?'Joining...':'Rejoin'}</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" accessibilityLabel={`Remove room ${roomCode} from recent rooms`} disabled={busy} onPress={()=>removeRecentRoom(roomCode)} style={{minHeight:44,justifyContent:'center',paddingHorizontal:8}}><Text style={{color:palette.muted,fontSize:12,fontWeight:'700'}}>Remove</Text></TouchableOpacity></View>)}</View> : null}
    <View style={styles.how}><Text style={styles.sectionTitle}>The game is simple. The bluffing isn’t.</Text><View style={styles.steps}><View style={styles.step}><View style={[styles.stepIcon, { backgroundColor: palette.yellow }]}><Text>🗝️</Text></View><Text style={styles.stepTitle}>Get your word</Text><Text style={styles.stepCopy}>Everyone sees the secret. The imposter gets a hint.</Text></View><View style={styles.step}><View style={[styles.stepIcon, { backgroundColor: palette.mint }]}><Text>💬</Text></View><Text style={styles.stepTitle}>Drop a clue</Text><Text style={styles.stepCopy}>Take turns sharing one word. Sound convincing.</Text></View><View style={styles.step}><View style={[styles.stepIcon, { backgroundColor: palette.lilac }]}><Text>🎯</Text></View><Text style={styles.stepTitle}>Find the faker</Text><Text style={styles.stepCopy}>Vote, spin the reveal, and see who fooled whom.</Text></View></View></View>
    <Text style={styles.footer}>Made for game nights and suspicious friends.</Text>
  </ScrollView></SafeAreaView>;
}

/** Keep the landing page's visual tokens centralized and tied to the active theme. */
function makeStyles(palette) { return StyleSheet.create({ safe: { flex: 1, backgroundColor: palette.paper }, page: { width: '100%', maxWidth: 1080, alignSelf: 'center', paddingHorizontal: 24, paddingBottom: 44 }, topbar: { height: 76, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: palette.line }, topbarCompact:{height:58}, brandMark: { width: 38, height: 38, backgroundColor: palette.highlight, borderRadius: 13, justifyContent: 'center', alignItems: 'center', marginRight: 10 }, brandEmoji: { fontSize: 20 }, brand: { flex: 1, color: palette.ink, fontWeight: '900', letterSpacing: 1.2, fontSize: 13 }, brandCompact:{fontSize:10,letterSpacing:0.5,minWidth:0}, profileButton: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 4 }, profileButtonText: { color: palette.ink, fontSize: 11, fontWeight: '800' }, hero: { alignItems: 'center', paddingTop: 42 }, heroCompact:{paddingTop:20}, heroTag: { backgroundColor: palette.highlight, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 13 }, heroTagText: { color: palette.ink, fontWeight: '800', letterSpacing: 1.1, fontSize: 10 }, title: { color: palette.ink, fontSize: 42, lineHeight: 47, textAlign: 'center', fontWeight: '900', marginTop: 20, letterSpacing: -1.5 }, titleCompact:{fontSize:30,lineHeight:34,marginTop:12}, subtitle: { color: palette.muted, textAlign: 'center', fontSize: 15, marginTop: 12, maxWidth: 340, lineHeight: 23 }, subtitleCompact:{fontSize:13,lineHeight:18,marginTop:6,maxWidth:350}, scene: { width: 340, maxWidth: '100%', height: 190, marginTop: 23, alignItems: 'center', justifyContent: 'center' }, secretCard: { width: 190, height: 112, borderRadius: 18, backgroundColor: palette.card, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-3deg' }], borderWidth: 1, borderColor: palette.line, elevation: 4 }, secretLabel: { fontSize: 9, letterSpacing: 1.2, fontWeight: '800', color: palette.muted }, secretWord: { fontSize: 28, fontWeight: '900', letterSpacing: 5, color: palette.coral, marginVertical: 4 }, secretHint: { fontSize: 10, color: palette.muted }, person: { position: 'absolute', width: 55, height: 55, borderRadius: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: palette.paper }, personFace: { fontSize: 27 }, personOne: { left: 26, top: 20, backgroundColor: palette.mint, transform: [{ rotate: '-10deg' }] }, personTwo: { right: 28, top: 27, backgroundColor: palette.yellow, transform: [{ rotate: '9deg' }] }, personThree: { left: 43, bottom: 12, backgroundColor: '#F8C3B9', transform: [{ rotate: '7deg' }] }, personFour: { right: 40, bottom: 9, backgroundColor: palette.blue, transform: [{ rotate: '-8deg' }] }, sparkle: { position: 'absolute', right: 82, top: 0, color: palette.coral, fontSize: 22 }, sparkleTwo: { position: 'absolute', left: 90, bottom: 3, color: '#75B996', fontSize: 20 }, panel: { width: '100%', maxWidth: 460, alignSelf: 'center', padding: 22, backgroundColor: palette.card, borderWidth: 1, borderColor: palette.line, borderRadius: 20, marginTop: 16 }, panelCompact:{marginTop:8,borderRadius:16}, panelTitle: { color: palette.ink, fontSize: 21, fontWeight: '900' }, panelSub: { color: palette.muted, fontSize: 13, marginTop: 5, marginBottom: 17 }, input: { marginBottom: 12, borderWidth: 1, borderColor: palette.line, borderRadius: 12, padding: 14, color: palette.ink, backgroundColor: palette.input }, divider: { flexDirection: 'row', alignItems: 'center', marginVertical: 17, gap: 10 }, rule: { flex: 1, height: 1, backgroundColor: palette.line }, or: { color: palette.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1 }, joinRow: { flexDirection: 'row', gap: 9 }, accountLink: { color: palette.coral, fontSize: 12, fontWeight: '800', textAlign: 'center', marginTop: 14 }, codeInput: { flex: 1, letterSpacing: 2, fontWeight: '800', marginBottom: 0 }, joinButton: { minWidth: 88, height: 50, justifyContent: 'center', alignItems: 'center', borderRadius: 12, backgroundColor: palette.coral }, joinText: { color: palette.actionText, fontSize: 14, fontWeight: '800' }, message: { color: palette.errorText, fontSize: 12, marginTop: 12, lineHeight: 18 }, how: { marginTop: 42 }, sectionTitle: { color: palette.ink, fontSize: 20, fontWeight: '900', textAlign: 'center' }, steps: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 20, gap: 12 }, step: { width: 210, alignItems: 'center', padding: 14 }, stepIcon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }, stepTitle: { color: palette.ink, fontWeight: '800', fontSize: 14, marginTop: 11 }, stepCopy: { color: palette.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 5 }, footer: { color: palette.muted, textAlign: 'center', marginTop: 30, fontSize: 11 } }); }
