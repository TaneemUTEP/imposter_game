import React, { useCallback, useEffect, useState } from 'react';
import { Platform, ScrollView, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as Linking from 'expo-linking';
import { ActionButton } from '../components/ActionButton';
import { useTheme } from '../theme/ThemeContext';
import { useExperience } from '../theme/ExperienceContext';
import { getCurrentUser, ensureGuestSession } from '../lib/authApi';
import { listWordPacks, getWordPack, saveWordPack, deleteWordPack, submitWordPack, setWordPackShare, getSharedWordPack, copySharedWordPack, reportWordPack, listWordPackModeration, moderateWordPack } from '../lib/wordPackApi';

const blankEntry = () => ({ word: '', hint: '' });

/** Pack library, editor, sharing, public review, and moderator queue. */
export function WordPacksScreen({ onClose, initialShareToken = null, onAccount }) {
  const { palette } = useTheme();
  const { tap } = useExperience();
  const styles = createStyles(palette);
  const [packs, setPacks] = useState([]);
  const [moderation, setModeration] = useState([]);
  const [shared, setShared] = useState(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState('');
  const [entries, setEntries] = useState([blankEntry()]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState(false);

  /** Load the current account's packs and moderation queue when authorized. */
  const refresh = useCallback(async () => {
    try {
      await ensureGuestSession();
      const [user, listed] = await Promise.all([getCurrentUser(), listWordPacks(search)]);
      setAccount(Boolean(user && !user.is_anonymous));
      setPacks(listed);
      if (user?.app_metadata?.role === 'word_pack_moderator') setModeration(await listWordPackModeration());
    } catch (error) { setMessage(error.message || 'Could not load word packs.'); }
  }, [search]);

  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    if (!initialShareToken) return;
    ensureGuestSession().then(() => getSharedWordPack(initialShareToken)).then(setShared).catch(error => setMessage(error.message || 'This share link is no longer available.'));
  }, [initialShareToken]);

  /** Share busy/error handling across pack mutations, then refresh server state. */
  async function run(operation, successMessage) {
    tap(); setBusy(true); setMessage('');
    try { await operation(); if (successMessage) setMessage(successMessage); await refresh(); }
    catch (error) { setMessage(error.message || 'That action could not be completed.'); }
    finally { setBusy(false); }
  }

  /** Open a blank editor only for a permanent email account. */
  function newPack() {
    if (!account) { setMessage('Create an account to make and manage word packs.'); onAccount?.(); return; }
    setEditing(null); setIsCreating(true); setName(''); setEntries([blankEntry()]);
  }

  /** Fetch private pair content through its owner-checked RPC before editing. */
  async function editPack(pack) {
    if (!account) { setMessage('Sign in to edit your word packs.'); onAccount?.(); return; }
    try {
      const item = await getWordPack(pack.id);
      setEditing(item.id); setIsCreating(true); setName(item.name); setEntries(item.entries.length ? item.entries : [blankEntry()]);
    } catch (error) { setMessage(error.message || 'Could not open this pack.'); }
  }

  /** Remove fully blank rows before sending the pack to backend validation. */
  async function save() {
    const clean = entries.map(({ word, hint }) => ({ word: word.trim(), hint: hint.trim() })).filter(entry => entry.word || entry.hint);
    await run(async () => { const result = await saveWordPack(editing, name, clean); setEditing(result.id); setIsCreating(true); setName(result.name); setEntries(clean.length ? clean : [blankEntry()]); }, 'Draft saved. Add at least 10 valid pairs to share or submit for review.');
  }

  /** Toggle the pack's revocable token and offer the resulting link to share. */
  async function share(pack) {
    await run(async () => {
      const token = await setWordPackShare(pack.id, !pack.share_enabled);
      if (token) {
        const link = Platform.OS === 'web' ? `${window.location.origin}/?pack=${token}` : Linking.createURL('/', { queryParams: { pack: token } });
        if (Platform.OS !== 'web') await Share.share({ title: pack.name, message: `Copy this word pack: ${link}`, url: link });
        else if (navigator.share) await navigator.share({ title: pack.name, url: link });
        else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(link); setMessage('Share link copied.'); }
        else window.prompt('Copy this word pack link', link);
      }
    }, pack.share_enabled ? 'Share link revoked.' : 'Share link enabled.');
  }

  /** Copy a shared pack into this account; guests can preview but not save. */
  async function openSharedCopy() {
    if (!account) { setMessage('Create an account to save a copy of a shared pack.'); onAccount?.(); return; }
    await run(async () => { const result = await copySharedWordPack(initialShareToken); setShared(null); await editPack({ id: result.id }); }, 'A private copy was added to your library.');
  }

  return <ScrollView contentContainerStyle={styles.page}>
    <View style={styles.top}><TouchableOpacity accessibilityRole="button" onPress={onClose}><Text style={styles.link}>← Back</Text></TouchableOpacity><Text style={styles.title}>Word packs</Text></View>
    <Text style={styles.sub}>Browse public packs or create a set of word and imposter hint pairs. Pack words stay private during play.</Text>
    {message ? <Text accessibilityRole="alert" style={styles.message}>{message}</Text> : null}
    {shared ? <View style={styles.card}><Text style={styles.heading}>Shared pack: {shared.name}</Text><Text style={styles.sub}>{shared.entry_count} pairs · {shared.status === 'public' ? 'Public pack' : 'Shared privately'}</Text><ActionButton label="Save a private copy" color={palette.coral} onPress={openSharedCopy} disabled={busy}/></View> : null}
    {isCreating ? <View style={styles.card}>
      <Text style={styles.heading}>{editing ? 'Edit pack' : 'New pack'}</Text>
      <TextInput accessibilityLabel="Pack name" placeholder="Pack name" maxLength={40} value={name} onChangeText={setName} style={styles.input}/>
      {entries.map((entry,index)=><View key={index} style={styles.entry}><Text style={styles.label}>PAIR {index+1}</Text><TextInput accessibilityLabel={`Word ${index+1}`} placeholder="Secret word" maxLength={80} value={entry.word} onChangeText={value=>setEntries(items=>items.map((item,i)=>i===index?{...item,word:value}:item))} style={styles.input}/><TextInput accessibilityLabel={`Hint ${index+1}`} placeholder="Imposter hint" maxLength={160} value={entry.hint} onChangeText={value=>setEntries(items=>items.map((item,i)=>i===index?{...item,hint:value}:item))} style={styles.input}/>{entries.length>1?<TouchableOpacity accessibilityRole="button" onPress={()=>setEntries(items=>items.filter((_,i)=>i!==index))}><Text style={styles.link}>Remove pair</Text></TouchableOpacity>:null}</View>)}
      {entries.length<200?<TouchableOpacity accessibilityRole="button" onPress={()=>setEntries(items=>[...items,blankEntry()])}><Text style={styles.link}>+ Add word pair</Text></TouchableOpacity>:null}
      <TouchableOpacity accessibilityRole="button" onPress={()=>{setIsCreating(false);setEditing(null);}}><Text style={styles.link}>Close editor</Text></TouchableOpacity>
      <View style={styles.buttons}><ActionButton label="Save draft" color={palette.coral} onPress={save} disabled={busy||!name.trim()}/>{editing?<><ActionButton label="Submit for review" color={palette.mint} onPress={()=>run(()=>submitWordPack(editing),'Submitted. A moderator must approve it before it appears publicly.')} disabled={busy||entries.filter(item=>item.word.trim()&&item.hint.trim()).length<10}/><ActionButton label="Share link" color={palette.yellow} onPress={()=>share(packs.find(pack=>pack.id===editing)||{id:editing,name,share_enabled:false})} disabled={busy||entries.filter(item=>item.word.trim()&&item.hint.trim()).length<10}/></>:null}</View>
    </View> : <ActionButton label="Create a word pack" color={palette.coral} onPress={newPack}/>}
    <TextInput accessibilityLabel="Search public word packs" placeholder="Search public packs" value={search} onChangeText={setSearch} style={styles.input}/>
    <Text style={styles.heading}>Your packs and public library</Text>
{packs.length === 0 ? <View style={styles.emptyCard}><Text style={styles.packName}>{search ? 'No packs found' : 'Your word library is ready'}</Text><Text style={styles.sub}>{search ? 'Try another search, or create a pack for your group.' : 'Create a private pack for your group or browse public packs as they become available.'}</Text>{!search ? <ActionButton label="Create your first pack" color={palette.coral} onPress={newPack}/> : null}</View> : packs.map(pack=><View key={pack.id} style={styles.packCard}><View style={styles.packInfo}><Text style={styles.packName}>{pack.name}</Text><Text style={styles.sub}>{pack.entry_count} pairs · {pack.is_owner?`Your ${pack.status} pack`:'Public pack'}{pack.review_note?` · ${pack.review_note}`:''}</Text></View><View style={styles.packActions}>{pack.is_owner?<><TouchableOpacity accessibilityRole="button" onPress={()=>editPack(pack)}><Text style={styles.link}>Edit</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" onPress={()=>share(pack)}><Text style={styles.link}>{pack.share_enabled?'Revoke':'Share'}</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" onPress={()=>run(()=>deleteWordPack(pack.id),'Pack deleted.')}><Text style={styles.link}>Delete</Text></TouchableOpacity></>:<TouchableOpacity accessibilityRole="button" onPress={()=>run(()=>reportWordPack(pack.id,'other'),'Report sent for review.')}><Text style={styles.link}>Report</Text></TouchableOpacity>}</View></View>)}
    {moderation.length>0?<><Text style={styles.heading}>Moderator review queue</Text>{moderation.map(pack=><View key={pack.id} style={styles.card}><Text style={styles.packName}>{pack.name} · {pack.status} · {pack.entries.length} pairs</Text>{pack.entries.map((entry,index)=><Text key={index} style={styles.sub}>{entry.word} — {entry.hint}</Text>)}<Text style={styles.sub}>Reports: {pack.reports.map(report=>report.reason).join(', ')||'None'}</Text><View style={styles.buttons}><ActionButton label="Approve" color={palette.mint} onPress={()=>run(()=>moderateWordPack(pack.id,'approve'),'Pack approved and published.')} disabled={busy}/><ActionButton label="Reject" color={palette.coral} onPress={()=>run(()=>moderateWordPack(pack.id,'reject','Does not meet pack guidelines.'),'Pack rejected.')} disabled={busy}/><ActionButton label="Unpublish" color={palette.yellow} onPress={()=>run(()=>moderateWordPack(pack.id,'unpublish'),'Pack unpublished.')} disabled={busy}/></View></View>)}</>:null}
  </ScrollView>;
}

function createStyles(p) { return StyleSheet.create({page:{width:'100%',maxWidth:700,alignSelf:'center',padding:22,paddingBottom:50},top:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},title:{fontSize:26,fontWeight:'900',color:p.ink},heading:{fontSize:19,fontWeight:'900',color:p.ink,marginTop:18,marginBottom:10},sub:{color:p.muted,fontSize:13,lineHeight:19,marginVertical:6},card:{backgroundColor:p.card,borderColor:p.line,borderWidth:1,borderRadius:16,padding:16,marginVertical:12},input:{borderWidth:1,borderColor:p.line,borderRadius:10,padding:12,marginVertical:6,color:p.ink,backgroundColor:p.input},entry:{borderTopWidth:1,borderColor:p.line,paddingTop:10,marginTop:10},label:{fontSize:10,color:p.muted,fontWeight:'900'},packCard:{backgroundColor:p.card,borderWidth:1,borderColor:p.line,borderRadius:16,padding:14,marginBottom:10},packInfo:{gap:2},packActions:{flexDirection:'row',justifyContent:'flex-end',flexWrap:'wrap',gap:3,marginTop:8,borderTopWidth:1,borderColor:p.line,paddingTop:7},emptyCard:{backgroundColor:p.card,borderWidth:1,borderColor:p.line,borderRadius:16,padding:18,marginTop:6},packName:{color:p.ink,fontWeight:'900'},link:{color:p.coral,fontWeight:'800',padding:5},buttons:{gap:8,marginTop:12},message:{color:p.errorText,backgroundColor:p.errorBg,borderRadius:10,padding:11,marginVertical:10}}); }
