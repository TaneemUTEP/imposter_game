import { LobbyPanel, RoundPanel } from './room/RoomPanels';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import LottieView from 'lottie-react-native';
import { ThemeToggle } from '../components/ThemeToggle';
import { useTheme } from '../theme/ThemeContext';
import { useExperience } from '../theme/ExperienceContext';
import { createBrowserInviteUrl, shareRoomInvite } from '../lib/roomInvites';
import QRCode from 'react-native-qrcode-svg';
import * as Clipboard from 'expo-clipboard';
import Svg, { Rect } from 'react-native-svg';
import { ActionButton } from '../components/ActionButton';
import { reportPhaseTransition } from '../lib/telemetry';
import { getCurrentUser } from '../lib/authApi';
import { roomSnapshot, setReady, updateRoomSettings, maintainRoom, leaveRoom, subscribeToRoom } from '../lib/roomApi';
import { startRound, privateRound, acknowledgeRole, submitClue, submitBallot, chooseContinuation, advanceContinuation, advanceReveal, finishMatch } from '../lib/roundApi';
import { listWordPacks } from '../lib/wordPackApi';

/**
 * Renders the live room from server snapshots. PostgreSQL owns membership,
 * turns, votes, phase transitions, and scores; this component holds only the
 * current snapshot and temporary form/animation state.
 *
 * Server phases render as: roles -> clues -> continue_vote -> voting -> reveal
 * -> results. `aborted` and a finished match return to the lobby panel. A
 * player's secret is fetched separately and must never be added to the shared
 * snapshot shape.
 *
 * @param {{ room: { id: string, code?: string }, onLeave: () => void }} props
 *   Room identity from the create/join RPC and the app-level exit callback.
 */
export function RoomScreen({ room, onLeave }) {
  const { palette } = useTheme();
  const { width } = useWindowDimensions();
  const { settings, tap, success } = useExperience();
  const styles = createStyles(palette);
  // Server-backed state is refreshed over Realtime and polling. `secret` is
  // fetched separately so the public room snapshot never carries private roles.
  const [snapshot, setSnapshot] = useState(null);
  const [me, setMe] = useState(null);
  const [secret, setSecret] = useState(null);
  const [clue, setClue] = useState('');
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [matchTitles,setMatchTitles]=useState(null);
  const [rouletteIndex,setRouletteIndex]=useState(0);
  const rouletteScale = useSharedValue(1);
  const rouletteMotion = useAnimatedStyle(() => ({ transform: [{ scale: rouletteScale.value }] }));
  const [shareStatus,setShareStatus]=useState('');
  const [inviteOpen,setInviteOpen]=useState(false);
  const [availablePacks,setAvailablePacks]=useState([]);
  // A saved ballot is copied into editable UI state once when a new round opens.
  const loadedVoteRound=useRef(null);

  /**
   * Pull the authorized room snapshot, then fetch only this player's role.
   * Deadline transitions are requested by connected clients but are guarded
   * and finalized idempotently by the database.
   */
  const refresh = useCallback(async () => {
    try {
      const state = await roomSnapshot(room.id);
      setSnapshot(state);
      if (state.match_titles?.length) setMatchTitles(state.match_titles);
      if (state.round?.phase === 'voting' && loadedVoteRound.current !== state.round.id) {
        setSelected(state.round.my_vote || []);
        loadedVoteRound.current = state.round.id;
      }
      if (state.round?.phase === 'continue_vote' && state.round.deadline_at && Date.now() >= new Date(state.round.deadline_at).getTime()) {
        await advanceContinuation(state.round.id);
        const updated = await roomSnapshot(room.id);
        setSnapshot(updated);
      }
      const revealDuration = 4000 + Math.max(0, (state.imposter_count || 1) - 1) * 1500;
      if (state.round?.phase === 'reveal' && state.round.reveal_at && Date.now() - new Date(state.round.reveal_at).getTime() >= revealDuration) {
        await advanceReveal(state.round.id);
        const updated = await roomSnapshot(room.id);
        setSnapshot(updated);
      }
      const user = await getCurrentUser();
      setMe(user?.id);
      const round = state.round;
      if (round && !state.is_waiting) {
        const role = await privateRound(round.id);
        setSecret(role);
      } else setSecret(null);
    } catch (cause) { setError(cause.message || 'Could not refresh the room.'); }
  }, [room.id]);

  // Private Postgres Changes wake connected players quickly. Heartbeat/reconcile
  // maintains presence; the separate polling effect below is the offline fallback.
  useEffect(() => {
    refresh();
    const unsubscribeFromRoom = subscribeToRoom(room.id, refresh);
    const appState = AppState.addEventListener('change', next => { if (next === 'active') refresh(); });
    const heartbeat = setInterval(()=>maintainRoom(room.id).catch(()=>{}),15000);
    return () => { clearInterval(heartbeat); appState.remove(); unsubscribeFromRoom(); };
  }, [room.id, refresh]);

  useEffect(() => { listWordPacks().then(setAvailablePacks).catch(() => {}); }, []);

  // Poll faster while a shared deadline/reveal timer is in progress.
  useEffect(()=>{
    const phase=snapshot?.round?.phase;
    const interval=phase==='reveal'||phase==='continue_vote'?1000:5000;
    const timer=setInterval(refresh,interval);
    return()=>clearInterval(timer);
  },[snapshot?.round?.phase,refresh]);

  // The carousel is presentation only; role order and reveal timing come from SQL.
  useEffect(()=>{
    if(snapshot?.round?.phase!=='reveal'||settings.reduceMotion) return;
    rouletteScale.value = withRepeat(withSequence(withTiming(1.05, { duration: 420 }), withTiming(1, { duration: 420 })), -1);
    const timer=setInterval(()=>setRouletteIndex(index=>(index+1)%Math.max(1,snapshot.members.length)),120);
    return()=>{ clearInterval(timer); rouletteScale.value = withTiming(1, { duration: 180 }); };
  },[snapshot?.round?.phase,snapshot?.members?.length,settings.reduceMotion,rouletteScale]);

  const lastPhase = useRef(null);
  useEffect(() => {
    const phase = snapshot?.round?.phase;
    if (phase && lastPhase.current && lastPhase.current !== phase) {
      reportPhaseTransition(lastPhase.current, phase);
    }
    if (phase === 'results' && lastPhase.current !== 'results') success();
    if (phase) lastPhase.current = phase;
  }, [snapshot?.round?.phase, success]);

  /** Run one user action with common busy/error handling and refresh on success. */
  async function act(operation) {
    tap();
    setBusy(true); setError('');
    try { await operation(); await refresh(); }
    catch (cause) {
      setError(cause.message === 'CLUE_ALREADY_USED'
        ? 'That word was already used in this game. Choose a different clue.'
        : cause.message || 'That action did not go through.');
    }
    finally { setBusy(false); }
  }

  /** Use the platform share sheet when available; room codes remain a fallback. */
  async function shareInvite() {
    setError('');
    try {
      const result = await shareRoomInvite(snapshot.code);
      setShareStatus(result === 'copied' ? 'Invite copied. Send it to your friends.' : 'Invite ready to share.');
      tap();
    } catch (cause) {
      if (cause.name !== 'AbortError') setError('Could not open sharing. Send your friends the room code instead.');
    }
  }

  async function copyInviteLink() {
    try {
      await Clipboard.setStringAsync(createBrowserInviteUrl(snapshot.code));
      setShareStatus('Invite link copied.');
    } catch {
      setError('Could not copy the link. Share the room code instead.');
    }
  }

  async function copyRoomCode() {
    try {
      await Clipboard.setStringAsync(snapshot.code);
      setShareStatus('Room code copied.');
    } catch {
      setError('Could not copy the room code.');
    }
  }

  if (!snapshot) return <View style={styles.center}><Text style={styles.heading}>Connecting to your room…</Text>{error ? <Text style={styles.error}>{error}</Text> : null}</View>;

  const members = snapshot.members || [];
  const round = snapshot.round;
  const myMember = members.find(member => member.id === me);
  const isHost = snapshot.host_id === me;
  const seats = [...members].sort((left,right)=>left.seat-right.seat);
  const startIndex = seats.findIndex(member=>member.id===round?.starting_user);
  const clueCount = round?.clues?.filter(item=>item.pass===round.clue_pass).length || 0;
  // The backend uses the same stable seat order and rotates its start each pass.
  const activeCluePlayer = startIndex<0 ? null : seats[(startIndex+clueCount)%seats.length];
  // Results remain visible during an active match. Once the host ends it, the
  // same room returns to its lobby so settings can be changed for a new match.
  const showLobby = !round || round.phase === 'aborted' || (round.phase === 'results' && round.match_status === 'finished');

  const panelProps = {
    snapshot,
    me,
    members,
    isHost,
    myMember,
    availablePacks,
    room,
    busy,
    matchTitles,
    setMatchTitles,
    startRound,
    act,
    updateRoomSettings,
    setReady,
    styles,
    palette,
    round,
    secret,
    acknowledgeRole,
    clue,
    setClue,
    activeCluePlayer,
    submitClue,
    selected,
    setSelected,
    submitBallot,
    chooseContinuation,
    settings,
    rouletteMotion,
    rouletteIndex,
    finishMatch,
    refresh,
  };

  return <ScrollView contentContainerStyle={[styles.page,{paddingHorizontal:width<390?16:24}]}>
    <View style={styles.topControls}><TouchableOpacity accessibilityRole="button" onPress={()=>act(async()=>{await leaveRoom(room.id);onLeave();})}><Text style={styles.back}>← Leave room</Text></TouchableOpacity><ThemeToggle /></View>
    <View style={styles.header}><Text style={styles.eyebrow} accessibilityRole="header">ROOM CODE</Text><View style={{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:9,marginTop:5}}><Text selectable accessibilityLabel={`Room code ${snapshot.code}`} style={[styles.code,width<360&&{fontSize:36,letterSpacing:6},{marginTop:0}]}>{snapshot.code}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Copy room code" accessibilityHint="Copies the room code to your clipboard" onPress={copyRoomCode} style={{width:42,height:42,alignItems:'center',justifyContent:'center',backgroundColor:palette.card,borderWidth:1,borderColor:palette.line,borderRadius:12}}><Svg width={20} height={20} viewBox="0 0 24 24" fill="none"><Rect x="9" y="8" width="11" height="13" rx="2" stroke={palette.ink} strokeWidth="1.7"/><Rect x="4" y="3" width="12" height="14" rx="2" stroke={palette.ink} strokeWidth="1.7"/></Svg></TouchableOpacity></View><Text style={styles.sub}>Friends can scan the QR code or open your invite link.</Text><ActionButton label="Share link or QR code" color={palette.coral} secondary onPress={()=>{setInviteOpen(true);setShareStatus('');}}/>{shareStatus?<Text accessibilityLiveRegion="polite" style={styles.wait}>{shareStatus}</Text>:null}</View>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {!showLobby && round ? <RoundProgress phase={round.phase} styles={styles} palette={palette} /> : null}
    {showLobby ? <LobbyPanel {...panelProps} /> : <RoundPanel {...panelProps} />}
    <Modal visible={inviteOpen} transparent animationType="fade" onRequestClose={()=>setInviteOpen(false)}>
      <View style={styles.inviteOverlay}>
        <View style={styles.inviteSheet}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close invite options" onPress={()=>setInviteOpen(false)} style={styles.inviteClose}><Text style={styles.back}>Close</Text></TouchableOpacity>
          <Text style={styles.inviteTitle}>Bring your friends in</Text>
          <Text style={styles.inviteSubtitle}>Scan to join this room, or copy the link and send it.</Text>
          <View style={styles.qrFrame}><QRCode value={createBrowserInviteUrl(snapshot.code)} size={184} color={palette.ink} backgroundColor={palette.card}/></View>
          <Text selectable accessibilityLabel="Room invite link" style={styles.inviteUrl}>{createBrowserInviteUrl(snapshot.code)}</Text>
          <ActionButton label="Copy invite link" color={palette.coral} onPress={copyInviteLink}/>
          <View style={{height:8}}/>
          <ActionButton label="Share invite" color={palette.ink} secondary onPress={shareInvite}/>
          {shareStatus ? <Text accessibilityLiveRegion="polite" style={styles.wait}>{shareStatus}</Text> : null}
        </View>
      </View>
    </Modal>
  </ScrollView>;
}

/** Compact round roadmap keeps players oriented without replacing server phase text. */
function RoundProgress({ phase, styles, palette }) {
  const steps = ['Roles', 'Clues', 'Decide', 'Vote', 'Reveal'];
  const phaseIndex = { roles: 0, clues: 1, continue_vote: 2, voting: 3, reveal: 4, results: 5 }[phase] ?? 0;
  return <View accessibilityRole="progressbar" accessibilityLabel={`Game progress: ${phase === 'results' ? 'Results' : steps[phaseIndex]}`} accessibilityValue={{ min: 0, max: 5, now: Math.min(phaseIndex + 1, 5) }} style={styles.phaseRail}>
    {steps.map((step, index) => {
      const done = phase === 'results' || index < phaseIndex;
      const active = phase !== 'results' && index === phaseIndex;
      return <View key={step} style={styles.phaseStep}>
        <View style={[styles.phaseDot, done && { backgroundColor: palette.mint }, active && { backgroundColor: palette.coral, borderColor: palette.coral }]} />
        <Text style={[styles.phaseLabel, active && { color: palette.ink, fontWeight: '900' }]}>{step}</Text>
      </View>;
    })}
  </View>;
}

/** Group room-screen styles by shared theme tokens; phase behavior stays above. */
function createStyles(palette) { return StyleSheet.create({ page: { width:'100%',maxWidth:680,alignSelf:'center',padding:24,paddingBottom:50 }, center:{flex:1,justifyContent:'center',alignItems:'center',padding:24}, topControls:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},back:{color:palette.muted,fontWeight:'700',paddingVertical:12}, header:{alignItems:'center',paddingVertical:25},eyebrow:{color:palette.muted,fontSize:11,fontWeight:'900',letterSpacing:1.5},code:{color:palette.ink,fontSize:42,fontWeight:'900',letterSpacing:8,marginTop:5},sub:{color:palette.muted,fontSize:14,lineHeight:21,marginTop:8,marginBottom:18},progressTrack:{height:8,backgroundColor:palette.line,borderRadius:4,overflow:'hidden',marginTop:4},progressFill:{height:8,borderRadius:4},progressCopy:{color:palette.muted,fontSize:12,fontWeight:'700',marginTop:7,marginBottom:12},inviteOverlay:{flex:1,justifyContent:'center',alignItems:'center',backgroundColor:'rgba(18,16,25,0.72)',padding:20},inviteSheet:{width:'100%',maxWidth:420,alignItems:'center',backgroundColor:palette.card,borderColor:palette.line,borderWidth:1,borderRadius:22,padding:20},inviteClose:{alignSelf:'flex-end',minHeight:40,justifyContent:'center'},inviteTitle:{fontSize:23,fontWeight:'900',color:palette.ink,textAlign:'center'},inviteSubtitle:{fontSize:13,lineHeight:19,color:palette.muted,textAlign:'center',marginTop:6,marginBottom:16},qrFrame:{padding:12,backgroundColor:palette.card,borderRadius:16,borderWidth:1,borderColor:palette.line,marginBottom:14},inviteUrl:{fontSize:12,color:palette.ink,textAlign:'center',padding:10,backgroundColor:palette.input,borderRadius:10,marginBottom:12},phaseRail:{flexDirection:'row',justifyContent:'space-between',alignItems:'flex-start',backgroundColor:palette.card,borderWidth:1,borderColor:palette.line,borderRadius:16,padding:13,marginBottom:14},phaseStep:{alignItems:'center',flex:1,gap:5},phaseDot:{width:12,height:12,borderRadius:6,borderWidth:2,borderColor:palette.line,backgroundColor:palette.card},phaseLabel:{fontSize:10,color:palette.muted},card:{backgroundColor:palette.card,borderColor:palette.line,borderWidth:1,borderRadius:20,padding:20},heading:{fontSize:22,fontWeight:'900',color:palette.ink,marginBottom:14},member:{minHeight:52,flexDirection:'row',alignItems:'center',borderBottomWidth:1,borderColor:palette.line,gap:10},dot:{width:32,height:32,borderRadius:16,backgroundColor:palette.lilac,alignItems:'center',justifyContent:'center'},memberName:{flex:1,color:palette.ink,fontWeight:'700'},ready:{color:palette.muted,fontSize:11},wait:{textAlign:'center',color:palette.muted,marginTop:14},error:{color:palette.errorText,backgroundColor:palette.errorBg,padding:12,borderRadius:10,marginBottom:12},secret:{fontSize:28,fontWeight:'900',color:palette.coral,marginVertical:18},input:{borderWidth:1,borderColor:palette.line,borderRadius:12,padding:14,marginVertical:12,fontSize:16,color:palette.ink,backgroundColor:palette.input},selected:{backgroundColor:palette.highlight,borderColor:palette.coral},actions:{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:12},settings:{marginVertical:15},settingLabel:{color:palette.muted,fontSize:10,fontWeight:'900',letterSpacing:1,marginBottom:7},settingOption:{borderWidth:1,borderColor:palette.line,borderRadius:9,paddingVertical:9,paddingHorizontal:12},optionText:{color:palette.ink,fontWeight:'700',textTransform:'capitalize'},clueList:{padding:12,backgroundColor:palette.clue,borderRadius:12,marginBottom:18},clueFeedHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:2},clueCount:{fontSize:11,fontWeight:'900',color:palette.muted},clueEntry:{backgroundColor:palette.card,borderWidth:1,borderColor:palette.line,borderRadius:12,overflow:'hidden',marginTop:8},clueEntryHeader:{minHeight:52,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:10,paddingVertical:6},clueAvatar:{width:36,height:36,borderRadius:18,backgroundColor:palette.blue,alignItems:'center',justifyContent:'center'},clueAvatarText:{fontSize:14,fontWeight:'900',color:palette.ink},clueSpeaker:{flex:1,minWidth:0,fontSize:14,fontWeight:'800',color:palette.ink},cluePass:{fontSize:9,fontWeight:'900',letterSpacing:0.7,color:palette.muted,backgroundColor:palette.highlight,borderRadius:8,paddingVertical:5,paddingHorizontal:7},clueEarlier:{minHeight:38,flexDirection:'row',alignItems:'center',gap:5,paddingHorizontal:12,paddingVertical:8,backgroundColor:palette.input},clueEarlierLabel:{fontSize:11,color:palette.muted},clueEarlierText:{flexShrink:1,fontSize:14,fontWeight:'800',color:palette.ink},clueHistory:{height:112},roleInstruction:{color:palette.muted,fontSize:14,lineHeight:21,textAlign:'center',marginBottom:12},roleCard:{alignItems:'center',justifyContent:'center',minHeight:150,padding:20,backgroundColor:palette.highlight,borderWidth:2,borderColor:palette.coral,borderRadius:20,marginVertical:8},imposterSecret:{color:palette.errorText},roleHint:{fontSize:14,fontWeight:'800',color:palette.muted,marginTop:4},revealHeader:{alignItems:'center',padding:12,marginBottom:10},revealEyebrow:{fontSize:11,fontWeight:'900',letterSpacing:1.5,color:palette.coral},revealTitle:{fontSize:28,fontWeight:'900',color:palette.ink,marginTop:5},revealPlayer:{alignItems:'center',padding:16,backgroundColor:palette.highlight,borderRadius:14,marginVertical:5},revealPlayerLabel:{fontSize:10,fontWeight:'900',letterSpacing:1.2,color:palette.coral},revealPlayerName:{fontSize:22,fontWeight:'900',color:palette.ink,marginTop:4},resultEyebrow:{fontSize:10,fontWeight:'900',letterSpacing:1.3,color:palette.coral},resultHeading:{fontSize:25,fontWeight:'900',color:palette.ink,marginTop:5},wordReveal:{alignItems:'center',padding:16,backgroundColor:palette.highlight,borderRadius:16,marginVertical:10},wordRevealLabel:{fontSize:10,fontWeight:'900',letterSpacing:1,color:palette.muted},wordRevealWord:{fontSize:28,fontWeight:'900',color:palette.ink,marginTop:4},resultsSection:{fontSize:11,fontWeight:'900',letterSpacing:1,color:palette.muted,marginTop:10,marginBottom:5},resultsBoard:{backgroundColor:palette.card,borderWidth:1,borderColor:palette.line,borderRadius:14,paddingHorizontal:12},clueWord:{color:palette.ink,fontWeight:'900'},turnNotice:{borderRadius:12,padding:14,backgroundColor:palette.notice,marginBottom:10},turnLabel:{color:palette.muted,fontSize:10,fontWeight:'900',letterSpacing:1},turnName:{color:palette.ink,fontSize:18,fontWeight:'900',marginTop:4},resultHero:{position:'relative',overflow:'hidden',padding:18,borderRadius:18,marginBottom:8,borderWidth:1,borderColor:palette.line},confetti:{position:'absolute',right:0,top:0,width:100,height:100},confettiEmoji:{position:'absolute',right:12,top:8,fontSize:38,fontWeight:'900',color:palette.coral},resultLine:{paddingVertical:12,borderBottomWidth:1,borderColor:palette.line,gap:4},imposterResult:{backgroundColor:palette.highlight},resultTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},resultScore:{color:palette.coral,fontWeight:'900'},roulette:{height:140,borderRadius:20,backgroundColor:palette.highlight,alignItems:'center',justifyContent:'center',marginBottom:12,borderWidth:2,borderColor:palette.yellow},rouletteName:{fontSize:28,fontWeight:'900',color:palette.ink},resultTitle:{fontWeight:'900'}}); }
