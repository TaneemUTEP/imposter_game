import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import LottieView from 'lottie-react-native';
import { ThemeToggle } from '../components/ThemeToggle';
import { useTheme } from '../theme/ThemeContext';
import { useExperience } from '../theme/ExperienceContext';
import { shareRoomInvite } from '../lib/roomInvites';
import { ActionButton } from '../components/ActionButton';
import { roomSnapshot, setReady, updateRoomSettings, listWordPacks, startRound, privateRound, acknowledgeRole, submitClue, submitBallot, chooseContinuation, advanceContinuation, advanceReveal, finishMatch, maintainRoom, leaveRoom, supabase } from '../lib/supabase';

/**
 * Renders the live room from server snapshots. PostgreSQL owns membership,
 * turns, votes, phase transitions, and scores; this component holds only the
 * current snapshot and temporary form/animation state.
 *
 * Server phases render as: roles -> clues -> voting -> continue_vote -> reveal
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
      const { data: { user } } = await supabase.auth.getUser();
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
    const channel = supabase.channel(`room:${room.id}`, { config: { private: true } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_members', filter: `room_id=eq.${room.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${room.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rounds', filter: `room_id=eq.${room.id}` }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'room_waitlist', filter: `room_id=eq.${room.id}` }, refresh)
      .subscribe();
    const appState = AppState.addEventListener('change', next => { if (next === 'active') refresh(); });
    const heartbeat = setInterval(()=>maintainRoom(room.id).catch(()=>{}),15000);
    return () => { clearInterval(heartbeat); appState.remove(); supabase.removeChannel(channel); };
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
    if (phase === 'results' && lastPhase.current !== 'results') success();
    if (phase) lastPhase.current = phase;
  }, [snapshot?.round?.phase, success]);

  /** Run one user action with common busy/error handling and refresh on success. */
  async function act(operation) {
    tap();
    setBusy(true); setError('');
    try { await operation(); await refresh(); }
    catch (cause) { setError(cause.message || 'That action did not go through.'); }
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

  return <ScrollView contentContainerStyle={[styles.page,{paddingHorizontal:width<390?16:24}]}>
    <View style={styles.topControls}><TouchableOpacity accessibilityRole="button" onPress={()=>act(async()=>{await leaveRoom(room.id);onLeave();})}><Text style={styles.back}>← Leave room</Text></TouchableOpacity><ThemeToggle /></View>
    <View style={styles.header}><Text style={styles.eyebrow} accessibilityRole="header">ROOM CODE</Text><Text selectable accessibilityLabel={`Room code ${snapshot.code}`} style={[styles.code,width<360&&{fontSize:36,letterSpacing:6}]}>{snapshot.code}</Text><Text style={styles.sub}>Invite friends to join now or share the code.</Text><ActionButton label="Share room invite" color={palette.coral} secondary onPress={shareInvite}/>{shareStatus?<Text accessibilityLiveRegion="polite" style={styles.wait}>{shareStatus}</Text>:null}</View>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {showLobby ? <View style={styles.card}>{snapshot.is_waiting ? <><Text style={styles.heading}>You’re in the queue</Text><Text style={styles.sub}>Your seat is reserved. You’ll join the players when the current round ends.</Text><Text style={styles.wait}>Queue position: {(snapshot.waiting||[]).findIndex(player=>player.id===me)+1} of {snapshot.waiting?.length||1}</Text><ActionButton label={snapshot.waiting?.find(player=>player.id===me)?.ready?'✓ Ready for next round':'I’m ready for next round'} color={palette.mint} onPress={()=>act(()=>setReady(room.id,!snapshot.waiting?.find(player=>player.id===me)?.ready))} disabled={busy}/></> : null}<Text style={styles.heading}>Players · {members.length}/8</Text>{members.map(member => <View key={member.id} style={styles.member}><View style={styles.dot}><Text>{member.name.slice(0,1).toUpperCase()}</Text></View><Text style={styles.memberName}>{member.name}{member.id === me ? ' (you)' : ''}{member.id === snapshot.host_id ? ' · host' : ''}</Text><Text style={styles.ready}>{member.ready ? 'Ready' : 'Not ready'}</Text></View>)}
      {snapshot.waiting?.length ? <><Text style={styles.settingLabel}>WAITING FOR NEXT ROUND</Text>{snapshot.waiting.map(player=><Text key={player.id} style={styles.wait}>{player.name} · {player.ready?'Ready':'Not ready'}</Text>)}</> : null}
      {isHost && snapshot.status === 'lobby' ? <View style={styles.settings}><Text style={styles.settingLabel}>SCORING</Text><View style={styles.actions}>{['team','partial','deception'].map(mode => <TouchableOpacity key={mode} accessibilityRole="radio" accessibilityState={{ selected: snapshot.scoring_mode === mode }} onPress={() => act(() => updateRoomSettings(room.id,mode,snapshot.imposter_count,snapshot.enabled_categories,snapshot.enabled_pack_ids||[]))} style={[styles.settingOption,snapshot.scoring_mode===mode && styles.selected]}><Text style={styles.optionText}>{mode}</Text></TouchableOpacity>)}</View><Text style={styles.settingLabel}>IMPOSTERS</Text><View style={styles.actions}>{[1,2].filter(count => count===1 || (count===2 && members.length>=5)).map(count => <TouchableOpacity key={count} accessibilityRole="radio" accessibilityState={{ selected: snapshot.imposter_count === count }} onPress={() => act(() => updateRoomSettings(room.id,snapshot.scoring_mode,count,snapshot.enabled_categories,snapshot.enabled_pack_ids||[]))} style={[styles.settingOption,snapshot.imposter_count===count && styles.selected]}><Text style={styles.optionText}>{count}</Text></TouchableOpacity>)}</View><Text style={styles.settingLabel}>BUILT-IN CATEGORIES</Text><View style={styles.actions}>{['Food','Animals','Places','Objects','Nature','Activities'].map(category=><TouchableOpacity key={category} accessibilityRole="checkbox" accessibilityState={{checked:(snapshot.enabled_categories||[]).includes(category)}} onPress={()=>{const current=snapshot.enabled_categories||[];const categories=current.includes(category)?current.filter(item=>item!==category):[...current,category];if(categories.length+(snapshot.enabled_pack_ids||[]).length)act(()=>updateRoomSettings(room.id,snapshot.scoring_mode,snapshot.imposter_count,categories,snapshot.enabled_pack_ids||[]));}} style={[styles.settingOption,(snapshot.enabled_categories||[]).includes(category)&&styles.selected]}><Text style={styles.optionText}>{category}</Text></TouchableOpacity>)}</View><Text style={styles.settingLabel}>CUSTOM WORD PACKS</Text><View style={styles.actions}>{availablePacks.filter(pack=>pack.status==='public'||(pack.is_owner&&pack.status==='private')).map(pack=>{const current=snapshot.enabled_pack_ids||[];return <TouchableOpacity key={pack.id} accessibilityRole="checkbox" accessibilityState={{checked:current.includes(pack.id)}} onPress={()=>{const ids=current.includes(pack.id)?current.filter(id=>id!==pack.id):[...current,pack.id];if(ids.length+(snapshot.enabled_categories||[]).length)act(()=>updateRoomSettings(room.id,snapshot.scoring_mode,snapshot.imposter_count,snapshot.enabled_categories||[],ids));}} style={[styles.settingOption,current.includes(pack.id)&&styles.selected]}><Text style={styles.optionText}>{pack.name} · {pack.entry_count}</Text></TouchableOpacity>;})}{availablePacks.filter(pack=>pack.status==='public'||(pack.is_owner&&pack.status==='private')).length===0?<Text style={styles.wait}>No approved or private packs available yet.</Text>:null}</View></View> : <Text style={styles.wait}>Mode: {snapshot.scoring_mode} · Imposters: {snapshot.imposter_count} · {[...(snapshot.enabled_categories||[]),...(snapshot.enabled_packs||[]).map(pack=>pack.name)].join(', ')}</Text>}
      {!snapshot.is_waiting ? <><ActionButton label={myMember?.ready ? '✓ You’re ready' : 'I’m ready'} color={palette.mint} onPress={() => act(() => setReady(room.id, !myMember?.ready))} disabled={busy || !myMember} />
      {isHost ? <View style={{ marginTop: 12 }}><ActionButton label={members.length < 4 ? `Need ${4-members.length} more players` : 'Start round'} color={palette.coral} onPress={() => act(async()=>{setMatchTitles(null);await startRound(room.id);})} disabled={busy || members.length < 4 || members.some(member => !member.ready) || (snapshot.waiting||[]).some(player=>!player.ready)} /></View> : <Text style={styles.wait}>The host can start when 4–8 players are ready.</Text>}</> : null}
      {matchTitles ? <View style={styles.clueList}><Text style={styles.eyebrow}>MATCH TITLES</Text>{matchTitles.map((item,index)=><Text key={`${item.title}-${index}`} style={styles.clueLine}>{item.name}: {item.title}</Text>)}</View>:null}
    </View> : <View style={styles.card}>
      <Text style={styles.eyebrow}>ROUND {round.round_number} · PASS {round.clue_pass}</Text>
      {round.phase === 'roles' ? <><Text style={styles.heading}>Your secret card</Text><Text style={styles.secret}>{secret?.is_imposter ? 'IMPOSTER' : (secret?.word || 'Loading…')}</Text><Text style={styles.sub}>{secret?.is_imposter ? `Hint: ${secret.hint}` : 'Keep your word secret. Give one related word when it is your turn.'}</Text><ActionButton label="I’ve seen my role" color={palette.coral} onPress={() => act(async () => { await acknowledgeRole(round.id); })} disabled={busy} /></> : null}
      {round.clues?.length ? <View style={styles.clueList}><Text style={styles.eyebrow}>CLUES SO FAR</Text>{round.clues.map((item,index) => <Text key={`${item.pass}-${index}`} style={styles.clueLine}>Pass {item.pass} · {item.player_name}: <Text style={styles.clueWord}>{item.text}</Text></Text>)}</View> : null}
      {round.phase === 'clues' ? <><Text style={styles.heading}>Clue pass</Text><Text style={styles.sub}>One word per player, in order.</Text><View style={styles.turnNotice}><Text style={styles.turnLabel}>UP NEXT</Text><Text style={styles.turnName}>{activeCluePlayer?.name || 'Waiting for players'}</Text></View><TextInput accessibilityLabel="Your one-word clue" value={clue} onChangeText={setClue} placeholder="Your clue" style={styles.input} maxLength={30} /><ActionButton label={activeCluePlayer?.id===me?'Submit clue':`Waiting for ${activeCluePlayer?.name||'player'}`} color={palette.coral} onPress={() => act(async () => { await submitClue(round.id, clue, round.version); setClue(''); })} disabled={busy || !clue.trim() || activeCluePlayer?.id!==me} /></> : null}
      {round.phase === 'voting' ? <><Text style={styles.heading}>Who are the imposters?</Text><Text style={styles.sub}>Choose {snapshot.imposter_count} player{snapshot.imposter_count === 1 ? '' : 's'}. Votes submitted: {round.submitted_votes}/{members.length}</Text>{members.filter(member => member.id !== me).map(member => <TouchableOpacity key={member.id} accessibilityRole="checkbox" accessibilityState={{ checked: selected.includes(member.id) }} onPress={() => setSelected(items => items.includes(member.id) ? items.filter(id => id !== member.id) : items.length < snapshot.imposter_count ? [...items, member.id] : items)} style={[styles.member, selected.includes(member.id) && styles.selected]}><Text style={styles.memberName}>{selected.includes(member.id) ? '☑ ' : '☐ '}{member.name}</Text><Text style={styles.ready}>{round.submitted_voters?.includes(member.id)?'Voted':'Not voted'}</Text></TouchableOpacity>)}<ActionButton label="Submit or change vote" color={palette.coral} onPress={() => act(() => submitBallot(round.id, selected, round.version))} disabled={busy || selected.length !== snapshot.imposter_count} /></> : null}
      {round.phase === 'continue_vote' ? <><Text style={styles.heading}>Want another clue pass?</Text><Text style={styles.sub}>{round.submitted_continuations}/{members.length} choices in. Choices stay editable until the 15-second timer ends; missing choices count as “Reveal.”</Text><View style={styles.actions}><ActionButton label={round.my_continuation==='more'?'✓ More clues':'More clues'} color={palette.mint} onPress={() => act(() => chooseContinuation(round.id,'more',round.version))} disabled={busy} /><ActionButton label={round.my_continuation==='reveal'?'✓ Reveal':'Reveal'} color={palette.coral} onPress={() => act(() => chooseContinuation(round.id,'reveal',round.version))} disabled={busy} /></View></> : null}
      {round.phase === 'reveal' ? <><Text style={styles.heading}>🎡 The reveal</Text>{settings.reduceMotion?<Text accessibilityLiveRegion="polite" style={styles.wait}>Revealing imposters…</Text>:<Animated.View style={[styles.roulette,rouletteMotion]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Text style={styles.rouletteName}>{members[rouletteIndex]?.name||'…'}</Text></Animated.View>}<Text style={styles.sub}>The votes are locked. The wheel is slowing down…</Text>{(round.revealed_imposters||[]).map((id,index)=><Text key={id} style={styles.resultScore}>Imposter {index+1}: {members.find(player=>player.id===id)?.name}</Text>)}</> : null}
      {round.phase === 'results' ? <><LinearGradient colors={[palette.highlight,palette.card]} style={styles.resultHero}><Text style={styles.heading}>Round results</Text>{!settings.reduceMotion ? <LottieView source={require('../../assets/animations/confetti.json')} autoPlay loop={false} style={styles.confetti} pointerEvents="none" /> : null}</LinearGradient><Text style={styles.sub}>The secret word was <Text style={styles.clueWord}>{round.word}</Text>. Hint: {round.hint}</Text>{round.results?.map(result => <View key={result.player_id} style={styles.resultLine}><Text style={styles.memberName}>{result.name}{result.is_imposter ? ' · IMPOSTER' : ''}</Text><Text style={styles.resultScore}>{result.points} pts · Match total {result.match_points ?? '—'}</Text>{result.is_imposter ? <Text style={styles.ready}>{result.caught ? `Caught · ${result.hits} civilian votes` : `Escaped · fooled ${result.fooled} civilians`}</Text> : <Text style={styles.ready}>Correct picks: {result.correct_picks}</Text>}<Text style={styles.ready}>Voted for: {result.votes?.map(vote=>vote.name).join(', ')||'—'}</Text></View>)}</> : null}
      {round.phase === 'results' && !snapshot.is_waiting ? <View style={{marginTop:14}}><ActionButton label={myMember?.ready?'✓ Ready for next round':'I’m ready for next round'} color={palette.mint} onPress={()=>act(()=>setReady(room.id,!myMember?.ready))} disabled={busy||!myMember}/>{isHost ? <><View style={{height:8}}/><ActionButton label="Start next round" color={palette.coral} onPress={()=>act(()=>startRound(room.id))} disabled={busy||members.some(member=>!member.ready)||(snapshot.waiting||[]).some(player=>!player.ready)}/><View style={{height:8}}/><ActionButton label="Finish match and show titles" color={palette.ink} onPress={()=>act(async()=>{setMatchTitles(await finishMatch(round.match_id));await refresh();})} disabled={busy}/></>:null}</View>:null}
      {matchTitles ? <View style={styles.clueList}><Text style={styles.eyebrow}>MATCH TITLES</Text>{matchTitles.map((item,index)=><Text key={`${item.title}-${index}`} style={styles.clueLine}>{item.name}: {item.title}</Text>)}</View>:null}
      <ActionButton label="Refresh game state" color={palette.ink} secondary onPress={refresh} />
    </View>}
  </ScrollView>;
}

/** Group room-screen styles by shared theme tokens; phase behavior stays above. */
function createStyles(palette) { return StyleSheet.create({ page: { width:'100%',maxWidth:680,alignSelf:'center',padding:24,paddingBottom:50 }, center:{flex:1,justifyContent:'center',alignItems:'center',padding:24}, topControls:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},back:{color:palette.muted,fontWeight:'700',paddingVertical:12}, header:{alignItems:'center',paddingVertical:25},eyebrow:{color:palette.muted,fontSize:11,fontWeight:'900',letterSpacing:1.5},code:{color:palette.ink,fontSize:42,fontWeight:'900',letterSpacing:8,marginTop:5},sub:{color:palette.muted,fontSize:14,lineHeight:21,marginTop:8,marginBottom:18},card:{backgroundColor:palette.card,borderColor:palette.line,borderWidth:1,borderRadius:20,padding:20},heading:{fontSize:22,fontWeight:'900',color:palette.ink,marginBottom:14},member:{minHeight:52,flexDirection:'row',alignItems:'center',borderBottomWidth:1,borderColor:palette.line,gap:10},dot:{width:32,height:32,borderRadius:16,backgroundColor:palette.lilac,alignItems:'center',justifyContent:'center'},memberName:{flex:1,color:palette.ink,fontWeight:'700'},ready:{color:palette.muted,fontSize:11},wait:{textAlign:'center',color:palette.muted,marginTop:14},error:{color:palette.errorText,backgroundColor:palette.errorBg,padding:12,borderRadius:10,marginBottom:12},secret:{fontSize:28,fontWeight:'900',color:palette.coral,marginVertical:18},input:{borderWidth:1,borderColor:palette.line,borderRadius:12,padding:14,marginVertical:12,fontSize:16,color:palette.ink,backgroundColor:palette.input},selected:{backgroundColor:palette.highlight,borderColor:palette.coral},actions:{flexDirection:'row',flexWrap:'wrap',gap:8,marginBottom:12},settings:{marginVertical:15},settingLabel:{color:palette.muted,fontSize:10,fontWeight:'900',letterSpacing:1,marginBottom:7},settingOption:{borderWidth:1,borderColor:palette.line,borderRadius:9,paddingVertical:9,paddingHorizontal:12},optionText:{color:palette.ink,fontWeight:'700',textTransform:'capitalize'},clueList:{padding:12,backgroundColor:palette.clue,borderRadius:12,marginBottom:18},clueLine:{color:palette.muted,fontSize:13,marginTop:7},clueWord:{color:palette.ink,fontWeight:'900'},turnNotice:{borderRadius:12,padding:14,backgroundColor:palette.notice,marginBottom:10},turnLabel:{color:palette.muted,fontSize:10,fontWeight:'900',letterSpacing:1},turnName:{color:palette.ink,fontSize:18,fontWeight:'900',marginTop:4},resultHero:{position:'relative',overflow:'hidden',padding:14,borderRadius:16,marginBottom:8},confetti:{position:'absolute',right:0,top:0,width:100,height:100},resultLine:{paddingVertical:10,borderBottomWidth:1,borderColor:palette.line},resultScore:{color:palette.coral,fontWeight:'900'},roulette:{height:110,borderRadius:20,backgroundColor:palette.highlight,alignItems:'center',justifyContent:'center',marginBottom:12,borderWidth:2,borderColor:palette.yellow},rouletteName:{fontSize:28,fontWeight:'900',color:palette.ink},resultTitle:{fontWeight:'900'}}); }
