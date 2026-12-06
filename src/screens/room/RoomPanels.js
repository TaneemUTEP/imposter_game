import React from "react";
import { Platform, Text, TextInput, TouchableOpacity, View } from "react-native";
import Animated from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import LottieView from "lottie-react-native";
import { ActionButton } from "../../components/ActionButton";

const BUILT_IN_WORD_PACKS = [
  "Easy",
  "Food & Drink",
  "Places & Travel",
  "Pop Culture",
  "Hard",
  "Christmas & Winter",
  "Kids",
];

/** Lobby and host controls. Room state and RPC actions remain in the coordinator. */
export function LobbyPanel(props) {
  const {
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
  } = props;
  return (
    <View style={styles.card}>
      {snapshot.is_waiting ? (
        <>
          <Text style={styles.heading}>You’re in the queue</Text>
          <Text style={styles.sub}>
            Your seat is reserved. You’ll join the players when the current
            round ends.
          </Text>
          <Text style={styles.wait}>
            Queue position:{" "}
            {(snapshot.waiting || []).findIndex((player) => player.id === me) +
              1}{" "}
            of {snapshot.waiting?.length || 1}
          </Text>
          <ActionButton
            label={
              snapshot.waiting?.find((player) => player.id === me)?.ready
                ? "✓ Ready for next round"
                : "I’m ready for next round"
            }
            color={palette.mint}
            onPress={() =>
              act(() =>
                setReady(
                  room.id,
                  !snapshot.waiting?.find((player) => player.id === me)?.ready,
                ),
              )
            }
            disabled={busy}
          />
        </>
      ) : null}
      <Text style={styles.heading}>Players · {members.length}/8</Text>
      {members.map((member) => (
        <View key={member.id} style={styles.member}>
          <View style={styles.dot}>
            <Text>{member.name.slice(0, 1).toUpperCase()}</Text>
          </View>
          <Text style={styles.memberName}>
            {member.name}
            {member.id === me ? " (you)" : ""}
            {member.id === snapshot.host_id ? " · host" : ""}
          </Text>
          <Text style={styles.ready}>
            {member.ready ? "Ready" : "Not ready"}
          </Text>
        </View>
      ))}
      {snapshot.waiting?.length ? (
        <>
          <Text style={styles.settingLabel}>WAITING FOR NEXT ROUND</Text>
          {snapshot.waiting.map((player) => (
            <Text key={player.id} style={styles.wait}>
              {player.name} · {player.ready ? "Ready" : "Not ready"}
            </Text>
          ))}
        </>
      ) : null}
      {isHost && snapshot.status === "lobby" ? (
        <View style={styles.settings}>
          <Text style={styles.settingLabel}>SCORING</Text>
          <View style={styles.actions}>
            {["team", "partial", "deception"].map((mode) => (
              <TouchableOpacity
                key={mode}
                accessibilityRole="radio"
                accessibilityState={{
                  selected: snapshot.scoring_mode === mode,
                }}
                onPress={() =>
                  act(() =>
                    updateRoomSettings(
                      room.id,
                      mode,
                      snapshot.imposter_count,
                      snapshot.enabled_categories,
                      snapshot.enabled_pack_ids || [],
                    ),
                  )
                }
                style={[
                  styles.settingOption,
                  snapshot.scoring_mode === mode && styles.selected,
                ]}
              >
                <Text style={styles.optionText}>{mode}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.settingLabel}>IMPOSTERS</Text>
          <View style={styles.actions}>
            {[1, 2]
              .filter(
                (count) => count === 1 || (count === 2 && members.length >= 5),
              )
              .map((count) => (
                <TouchableOpacity
                  key={count}
                  accessibilityRole="radio"
                  accessibilityState={{
                    selected: snapshot.imposter_count === count,
                  }}
                  onPress={() =>
                    act(() =>
                      updateRoomSettings(
                        room.id,
                        snapshot.scoring_mode,
                        count,
                        snapshot.enabled_categories,
                        snapshot.enabled_pack_ids || [],
                      ),
                    )
                  }
                  style={[
                    styles.settingOption,
                    snapshot.imposter_count === count && styles.selected,
                  ]}
                >
                  <Text style={styles.optionText}>{count}</Text>
                </TouchableOpacity>
              ))}
          </View>
          <Text style={styles.settingLabel}>WORD PACK</Text>
          <View style={styles.actions}>
            {BUILT_IN_WORD_PACKS.map((category) => (
              <TouchableOpacity
                key={category}
                accessibilityRole="radio"
                accessibilityState={{
                  selected: (snapshot.enabled_categories || []).includes(
                    category,
                  ),
                }}
                aria-checked={(snapshot.enabled_categories || []).includes(
                  category,
                )}
                onPress={() => {
                  const current = snapshot.enabled_categories || [];
                  const categories = current.includes(category)
                    ? []
                    : [category];
                  if (
                    categories.length + (snapshot.enabled_pack_ids || []).length
                  )
                    act(() =>
                      updateRoomSettings(
                        room.id,
                        snapshot.scoring_mode,
                        snapshot.imposter_count,
                        categories,
                        snapshot.enabled_pack_ids || [],
                      ),
                    );
                }}
                style={[
                  styles.settingOption,
                  (snapshot.enabled_categories || []).includes(category) &&
                    styles.selected,
                ]}
              >
                <Text style={styles.optionText}>{category}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.settingLabel}>CUSTOM WORD PACKS</Text>
          <View style={styles.actions}>
            {availablePacks
              .filter(
                (pack) =>
                  pack.status === "public" ||
                  (pack.is_owner && pack.status === "private"),
              )
              .map((pack) => {
                const current = snapshot.enabled_pack_ids || [];
                return (
                  <TouchableOpacity
                    key={pack.id}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: current.includes(pack.id) }}
                    onPress={() => {
                      const ids = current.includes(pack.id)
                        ? current.filter((id) => id !== pack.id)
                        : [...current, pack.id];
                      if (
                        ids.length + (snapshot.enabled_categories || []).length
                      )
                        act(() =>
                          updateRoomSettings(
                            room.id,
                            snapshot.scoring_mode,
                            snapshot.imposter_count,
                            snapshot.enabled_categories || [],
                            ids,
                          ),
                        );
                    }}
                    style={[
                      styles.settingOption,
                      current.includes(pack.id) && styles.selected,
                    ]}
                  >
                    <Text style={styles.optionText}>
                      {pack.name} · {pack.entry_count}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            {availablePacks.filter(
              (pack) =>
                pack.status === "public" ||
                (pack.is_owner && pack.status === "private"),
            ).length === 0 ? (
              <Text style={styles.wait}>
                No approved or private packs available yet.
              </Text>
            ) : null}
          </View>
        </View>
      ) : (
        <Text style={styles.wait}>
          Mode: {snapshot.scoring_mode} · Imposters: {snapshot.imposter_count} ·{" "}
          {[
            ...(snapshot.enabled_categories || []),
            ...(snapshot.enabled_packs || []).map((pack) => pack.name),
          ].join(", ")}
        </Text>
      )}
      {!snapshot.is_waiting ? (
        <>
          <ActionButton
            label={myMember?.ready ? "✓ You’re ready" : "I’m ready"}
            color={palette.mint}
            onPress={() => act(() => setReady(room.id, !myMember?.ready))}
            disabled={busy || !myMember}
          />
          {isHost ? (
            <View style={{ marginTop: 12 }}>
              <ActionButton
                label={
                  members.length < 4
                    ? `Need ${4 - members.length} more players`
                    : "Start round"
                }
                color={palette.coral}
                onPress={() =>
                  act(async () => {
                    setMatchTitles(null);
                    await startRound(room.id);
                  })
                }
                disabled={
                  busy ||
                  members.length < 4 ||
                  members.some((member) => !member.ready) ||
                  (snapshot.waiting || []).some((player) => !player.ready)
                }
              />
            </View>
          ) : (
            <Text style={styles.wait}>
              The host can start when 4–8 players are ready.
            </Text>
          )}
        </>
      ) : null}
      {matchTitles ? (
        <View style={styles.clueList}>
          <Text style={styles.eyebrow}>MATCH TITLES</Text>
          {matchTitles.map((item, index) => (
            <Text key={`${item.title}-${index}`} style={styles.clueLine}>
              {item.name}: {item.title}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Active match container. Phase views stay isolated from room coordination. */
export function RoundPanel(props) {
  const {
    snapshot,
    members,
    isHost,
    myMember,
    room,
    busy,
    matchTitles,
    setMatchTitles,
    startRound,
    act,
    setReady,
    styles,
    palette,
    round,
    finishMatch,
    refresh,
  } = props;
  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>
        ROUND {round.round_number} · PASS {round.clue_pass}
      </Text>
      {round.phase === "roles" ? <RolePhase {...props} /> : null}
      {round.clues?.length ? (
        <View
          style={styles.clueList}
          accessibilityRole="list"
          accessibilityLabel={`Clue history, ${round.clues.length} clues`}
        >
          <View style={styles.clueFeedHeader}>
            <Text style={styles.eyebrow}>CLUES SO FAR</Text>
            <Text style={styles.clueCount}>{round.clues.length}</Text>
          </View>
          {round.clues.map((item, index) => {
            const speaker = item.player_name || "Player";
            const initial = speaker.trim().charAt(0).toUpperCase() || "?";
            const isMine = item.player_id === myMember?.id;
            return (
              <View
                key={`${item.pass}-${item.player_id || index}`}
                style={styles.clueEntry}
                accessibilityRole="listitem"
              >
                <View style={styles.clueEntryHeader}>
                  <View style={styles.clueAvatar}>
                    <Text style={styles.clueAvatarText}>{initial}</Text>
                  </View>
                  <Text style={styles.clueSpeaker} numberOfLines={1}>
                    {speaker}{isMine ? " (you)" : ""}
                  </Text>
                  <Text style={styles.cluePass}>PASS {item.pass}</Text>
                </View>
                <View style={styles.clueEarlier}>
                  <Text style={styles.clueEarlierLabel}>Earlier:</Text>
                  <Text style={styles.clueEarlierText}>{item.text}</Text>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
      {round.phase === "clues" ? <CluePhase {...props} /> : null}
      {round.phase === "voting" ? <VotingPhase {...props} /> : null}
      {round.phase === "continue_vote" ? (
        <ContinuationPhase {...props} />
      ) : null}
      {round.phase === "reveal" ? <RevealPhase {...props} /> : null}
      {round.phase === "results" ? <ResultsPhase {...props} /> : null}
      {round.phase === "results" && !snapshot.is_waiting ? (
        <View style={{ marginTop: 14 }}>
          <ActionButton
            label={
              myMember?.ready
                ? "✓ Ready for next round"
                : "I’m ready for next round"
            }
            color={palette.mint}
            onPress={() => act(() => setReady(room.id, !myMember?.ready))}
            disabled={busy || !myMember}
          />
          {isHost ? (
            <>
              <View style={{ height: 8 }} />
              <ActionButton
                label="Start next round"
                color={palette.coral}
                onPress={() => act(() => startRound(room.id))}
                disabled={
                  busy ||
                  members.some((member) => !member.ready) ||
                  (snapshot.waiting || []).some((player) => !player.ready)
                }
              />
              <View style={{ height: 8 }} />
              <ActionButton
                label="Finish match and show titles"
                color={palette.ink}
                onPress={() =>
                  act(async () => {
                    setMatchTitles(await finishMatch(round.match_id));
                    await refresh();
                  })
                }
                disabled={busy}
              />
            </>
          ) : null}
        </View>
      ) : null}
      {matchTitles ? (
        <View style={styles.clueList}>
          <Text style={styles.eyebrow}>MATCH TITLES</Text>
          {matchTitles.map((item, index) => (
            <Text key={`${item.title}-${index}`} style={styles.clueLine}>
              {item.name}: {item.title}
            </Text>
          ))}
        </View>
      ) : null}
      <ActionButton
        label="Refresh game state"
        color={palette.ink}
        secondary
        onPress={refresh}
      />
    </View>
  );
}

/** roles phase presentation; side effects are supplied by the room coordinator. */
export function RolePhase(props) {
  const { secret, round, styles, palette, acknowledgeRole, act, busy } = props;
  return (
    <>
      <Text style={styles.heading}>Your role is ready</Text>
      <Text style={styles.roleInstruction}>Look at your card privately. Keep it hidden from the other players.</Text>
      <View style={styles.roleCard}>
        <Text style={[styles.secret, secret?.is_imposter && styles.imposterSecret]}>
        {secret?.is_imposter ? "IMPOSTER" : secret?.word || "Loading…"}
      </Text>
        {secret?.is_imposter ? <Text style={styles.roleHint}>Your hint: {secret.hint}</Text> : null}
      </View>
      <Text style={styles.sub}>
        {secret?.is_imposter
          ? "Blend in. Give a clue that fits what you think the secret word might be."
          : "Remember your word. When it’s your turn, give one related clue without saying it."}
      </Text>
      <ActionButton
        label="Got it — keep my role secret"
        color={palette.coral}
        onPress={() =>
          act(async () => {
            await acknowledgeRole(round.id);
          })
        }
        disabled={busy}
      />
    </>
  );
}

/** clues phase presentation; side effects are supplied by the room coordinator. */
export function CluePhase(props) {
  const {
    round,
    activeCluePlayer,
    clue,
    setClue,
    styles,
    palette,
    act,
    submitClue,
    busy,
    me,
  } = props;
  return (
    <>
      <Text style={styles.heading}>Give your clue</Text>
      <Text style={styles.sub}>
        One word only. Give a clue that connects to your word without saying it. Previously used clues are off limits.
      </Text>
      <View style={styles.turnNotice}>
        <Text style={styles.turnLabel}>{activeCluePlayer?.id === me ? "YOUR TURN" : "WAITING FOR"}</Text>
        <Text style={styles.turnName}>
          {activeCluePlayer?.name || "Waiting for players"}
        </Text>
      </View>
      <TextInput
        accessibilityLabel="Your one-word clue"
        value={clue}
        onChangeText={setClue}
        placeholder="Your clue"
        style={styles.input}
        maxLength={30}
      />
      <ActionButton
        label={
          activeCluePlayer?.id === me
            ? "Submit clue"
            : `Waiting for ${activeCluePlayer?.name || "player"}`
        }
        color={palette.coral}
        onPress={() =>
          act(async () => {
            await submitClue(round.id, clue, round.version);
            setClue("");
          })
        }
        disabled={busy || !clue.trim() || activeCluePlayer?.id !== me}
      />
    </>
  );
}

/** voting phase presentation; side effects are supplied by the room coordinator. */
export function VotingPhase(props) {
  const {
    round,
    snapshot,
    members,
    me,
    selected,
    setSelected,
    styles,
    palette,
    act,
    submitBallot,
    busy,
  } = props;
  return (
    <>
      <Text style={styles.heading}>Who are the imposters?</Text>
      <Text style={styles.sub}>
        Choose {snapshot.imposter_count} player
        {snapshot.imposter_count === 1 ? "" : "s"}. Votes submitted:{" "}
        {round.submitted_votes}/{members.length}
      </Text>
      <View accessibilityRole="progressbar" accessibilityLabel="Votes submitted" accessibilityValue={{ min: 0, max: members.length, now: round.submitted_votes }} style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.min(100, (round.submitted_votes / Math.max(1, members.length)) * 100)}%`, backgroundColor: palette.mint }]} /></View>
      <Text style={styles.progressCopy}>{round.submitted_votes} of {members.length} players voted</Text>
      {members
        .filter((member) => member.id !== me)
        .map((member) => (
          <TouchableOpacity
            key={member.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: selected.includes(member.id) }}
            onPress={() =>
              setSelected((items) =>
                items.includes(member.id)
                  ? items.filter((id) => id !== member.id)
                  : items.length < snapshot.imposter_count
                    ? [...items, member.id]
                    : items,
              )
            }
            style={[
              styles.member,
              selected.includes(member.id) && styles.selected,
            ]}
          >
            <Text style={styles.memberName}>
              {selected.includes(member.id) ? "☑ " : "☐ "}
              {member.name}
            </Text>
            <Text style={styles.ready}>
              {round.submitted_voters?.includes(member.id)
                ? "Voted"
                : "Not voted"}
            </Text>
          </TouchableOpacity>
        ))}
      <ActionButton
        label="Submit or change vote"
        color={palette.coral}
        onPress={() =>
          act(() => submitBallot(round.id, selected, round.version))
        }
        disabled={busy || selected.length !== snapshot.imposter_count}
      />
    </>
  );
}

/** continue_vote phase presentation; side effects are supplied by the room coordinator. */
export function ContinuationPhase(props) {
  const { round, members, styles, palette, act, chooseContinuation, busy } =
    props;
  return (
    <>
      <Text style={styles.heading}>Keep guessing or reveal?</Text>
      <Text style={styles.sub}>A majority must choose Reveal before suspect voting opens. Otherwise, the group gets another clue pass.</Text>
      <View accessibilityRole="progressbar" accessibilityLabel="Continuation choices submitted" accessibilityValue={{ min: 0, max: members.length, now: round.submitted_continuations }} style={styles.progressTrack}><View style={[styles.progressFill, { width: `${Math.min(100, (round.submitted_continuations / Math.max(1, members.length)) * 100)}%`, backgroundColor: palette.coral }]} /></View>
      <Text style={styles.progressCopy}>{round.submitted_continuations} of {members.length} players chose</Text>
      <View style={styles.actions}>
        <ActionButton
          label={
            round.my_continuation === "more" ? "✓ Guess Again?" : "Guess Again?"
          }
          color={palette.mint}
          onPress={() =>
            act(() => chooseContinuation(round.id, "more", round.version))
          }
          disabled={busy}
        />
        <ActionButton
          label={round.my_continuation === "reveal" ? "✓ Reveal" : "Reveal"}
          color={palette.coral}
          onPress={() =>
            act(() => chooseContinuation(round.id, "reveal", round.version))
          }
          disabled={busy}
        />
      </View>
    </>
  );
}

/** reveal phase presentation; side effects are supplied by the room coordinator. */
export function RevealPhase(props) {
  const { round, settings, styles, rouletteMotion, rouletteIndex, members } =
    props;
  return (
    <>
      <View style={styles.revealHeader}><Text style={styles.revealEyebrow}>VOTES ARE LOCKED</Text><Text style={styles.revealTitle}>Who was bluffing?</Text><Text style={styles.sub}>The wheel is deciding the result…</Text></View>
      {settings.reduceMotion ? (
        <Text accessibilityLiveRegion="polite" style={styles.wait}>
          Revealing imposters…
        </Text>
      ) : (
        <Animated.View
          style={[styles.roulette, rouletteMotion]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text style={styles.rouletteName}>
            {members[rouletteIndex]?.name || "…"}
          </Text>
        </Animated.View>
      )}
      {(round.revealed_imposters || []).map((id, index) => (
        <View key={id} style={styles.revealPlayer}><Text style={styles.revealPlayerLabel}>IMPOSTER {index + 1}</Text><Text style={styles.revealPlayerName}>{members.find((player) => player.id === id)?.name}</Text></View>
      ))}
    </>
  );
}

/** results phase presentation; side effects are supplied by the room coordinator. */
export function ResultsPhase(props) {
  const { round, settings, styles, palette } = props;
  return (
    <>
      <LinearGradient
        colors={[palette.highlight, palette.card]}
        style={styles.resultHero}
      >
        <Text style={styles.resultEyebrow}>ROUND {round.round_number} COMPLETE</Text>
        <Text style={styles.resultHeading}>The truth is out</Text>
        {!settings.reduceMotion && Platform.OS === "web" ? (
          <Text style={styles.confettiEmoji} accessibilityElementsHidden>✦</Text>
        ) : !settings.reduceMotion ? (
          <LottieView
            source={require("../../../assets/animations/confetti.json")}
            autoPlay
            loop={false}
            style={styles.confetti}
            pointerEvents="none"
          />
        ) : null}
      </LinearGradient>
      <View style={styles.wordReveal}><Text style={styles.wordRevealLabel}>THE SECRET WORD</Text><Text style={styles.wordRevealWord}>{round.word}</Text><Text style={styles.sub}>Imposter hint: {round.hint}</Text></View>
      <Text style={styles.resultsSection}>HOW EVERYONE DID</Text>
      <View style={styles.resultsBoard}>
      {round.results?.map((result) => (
        <View key={result.player_id} style={[styles.resultLine, result.is_imposter && styles.imposterResult]}>
          <View style={styles.resultTop}><Text style={styles.memberName}>{result.name}{result.is_imposter ? " · IMPOSTER" : ""}</Text><Text style={styles.resultScore}>+{result.points}</Text></View>
          <Text style={styles.ready}>{result.is_imposter ? (result.caught ? `Caught by ${result.hits} vote${result.hits === 1 ? "" : "s"}` : `Fooled ${result.fooled} player${result.fooled === 1 ? "" : "s"}`) : `Correct picks: ${result.correct_picks}`}</Text>
          <Text style={styles.ready}>Match total: {result.match_points ?? "—"} · Voted for: {result.votes?.map((vote) => vote.name).join(", ") || "—"}</Text>
        </View>
      ))}
      </View>
    </>
  );
}
