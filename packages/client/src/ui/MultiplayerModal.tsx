import {
  useEffect,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent
} from "react";
import type { FactionId, MapDefinition } from "@raventide/engine";
import type { MpControllerSnapshot } from "../net/mpController";
import type { ManualSdpAnswerResult, ManualSdpOfferResult } from "../net/transport";

export interface MultiplayerModalProps {
  readonly open: boolean;
  readonly snapshot: MpControllerSnapshot;
  readonly activeMapDef: MapDefinition;
  readonly defaultSeed: number;
  readonly onClose: () => void;
  readonly onJoinRoom: (roomCode: string, playerName: string, relayUrl?: string) => Promise<void>;
  readonly onStartMatch: (seed: number) => void;
  readonly onCommitTurn: () => void;
  readonly onVoteBotTakeover: (factionId: FactionId) => void;
  readonly onRequestResync: () => void;
  readonly onLeaveRoom: () => void;
  readonly onCreateManualOffer: () => Promise<ManualSdpOfferResult>;
  readonly onAcceptManualOffer: (token: string) => Promise<ManualSdpAnswerResult>;
  readonly onAcceptManualAnswer: (token: string) => Promise<void>;
}

type MpModalTab = "room" | "manual-sdp";

const MP_MODAL_TABS: readonly MpModalTab[] = ["room", "manual-sdp"];

const DEFAULT_ROOM_CODE = "RAVEN-793";
const DEFAULT_PLAYER_NAME = "Jarl Bjorn";

const FOCUSABLE_SELECTOR = [
  'button:not([disabled]):not([tabindex="-1"])',
  'a[href]:not([tabindex="-1"])',
  'input:not([disabled]):not([tabindex="-1"])',
  'select:not([disabled]):not([tabindex="-1"])',
  'textarea:not([disabled]):not([tabindex="-1"])',
  '[tabindex]:not([tabindex="-1"]):not([disabled])'
].join(", ");

const CAMERA_BLOCKED_KEYS = new Set([
  "arrowleft",
  "arrowright",
  "arrowup",
  "arrowdown",
  "w",
  "a",
  "s",
  "d",
  "q",
  "e",
  "+",
  "=",
  "-",
  "_",
  "g"
]);

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null
  );
}

function parseSeed(raw: string, fallback: number): number {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return fallback;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.trunc(parsed) >>> 0;
}

function shortHash(hash: string): string {
  if (hash.length <= 16) return hash;
  return `${hash.slice(0, 12)}…${hash.slice(-6)}`;
}

export function MultiplayerModal({
  open,
  snapshot,
  activeMapDef,
  defaultSeed,
  onClose,
  onJoinRoom,
  onStartMatch,
  onCommitTurn,
  onVoteBotTakeover,
  onRequestResync,
  onLeaveRoom,
  onCreateManualOffer,
  onAcceptManualOffer,
  onAcceptManualAnswer
}: MultiplayerModalProps): JSX.Element | null {
  const [activeTab, setActiveTab] = useState<MpModalTab>("room");

  const [roomCodeInput, setRoomCodeInput] = useState<string>(DEFAULT_ROOM_CODE);
  const [playerNameInput, setPlayerNameInput] = useState<string>(DEFAULT_PLAYER_NAME);
  const [relayUrlInput, setRelayUrlInput] = useState<string>("");
  const [matchSeedInput, setMatchSeedInput] = useState<string>(String(defaultSeed));
  const [isJoining, setIsJoining] = useState<boolean>(false);

  const [sdpOfferOut, setSdpOfferOut] = useState<string>("");
  const [sdpOfferIn, setSdpOfferIn] = useState<string>("");
  const [sdpAnswerOut, setSdpAnswerOut] = useState<string>("");
  const [sdpAnswerIn, setSdpAnswerIn] = useState<string>("");
  const [sdpBusy, setSdpBusy] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string>("");
  const [localStatus, setLocalStatus] = useState<string>("");

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef<boolean>(true);
  const wasOpenRef = useRef<boolean>(open);
  const tabRefs = useRef<Record<MpModalTab, HTMLButtonElement | null>>({
    room: null,
    "manual-sdp": null
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setMatchSeedInput(String(defaultSeed));
      setLocalError("");
      setLocalStatus("");
    }
    wasOpenRef.current = open;
  }, [open, defaultSeed]);

  useEffect(() => {
    if (!open) return;
    const previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    return () => {
      if (previousFocus && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent): void => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        onClose();
        return;
      }
      if (ev.key === "Tab") {
        const dialog = dialogRef.current;
        if (!dialog) return;
        const focusables = getFocusableElements(dialog);
        if (focusables.length === 0) {
          ev.preventDefault();
          dialog.focus();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement;
        if (!dialog.contains(active)) {
          ev.preventDefault();
          (ev.shiftKey ? last : first).focus();
        } else if (ev.shiftKey) {
          if (active === first || active === dialog) {
            ev.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    const onDocumentKeyDown = (ev: KeyboardEvent): void => {
      if (
        !ev.metaKey &&
        !ev.ctrlKey &&
        !ev.altKey &&
        CAMERA_BLOCKED_KEYS.has(ev.key.toLowerCase())
      ) {
        ev.stopPropagation();
      }
    };
    document.addEventListener("keydown", onDocumentKeyDown);
    return () => document.removeEventListener("keydown", onDocumentKeyDown);
  }, [open]);

  if (!open) {
    return null;
  }

  const handleSelectTab = (nextTab: MpModalTab): void => {
    if (nextTab !== activeTab) {
      setActiveTab(nextTab);
    }
  };

  const handleTabKeyDown = (ev: ReactKeyboardEvent<HTMLDivElement>): void => {
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    const currentIdx = MP_MODAL_TABS.indexOf(activeTab);
    let nextIdx: number | null = null;
    if (ev.key === "ArrowRight") {
      nextIdx = (currentIdx + 1) % MP_MODAL_TABS.length;
    } else if (ev.key === "ArrowLeft") {
      nextIdx = (currentIdx - 1 + MP_MODAL_TABS.length) % MP_MODAL_TABS.length;
    } else if (ev.key === "Home") {
      nextIdx = 0;
    } else if (ev.key === "End") {
      nextIdx = MP_MODAL_TABS.length - 1;
    }
    if (nextIdx !== null) {
      ev.preventDefault();
      ev.stopPropagation();
      ev.nativeEvent.stopPropagation();
      const nextTab = MP_MODAL_TABS[nextIdx]!;
      handleSelectTab(nextTab);
      tabRefs.current[nextTab]?.focus();
    }
  };

  const handleJoinClick = async (): Promise<void> => {
    setIsJoining(true);
    setLocalError("");
    setLocalStatus("");
    try {
      const relay = relayUrlInput.trim();
      await onJoinRoom(roomCodeInput, playerNameInput, relay || undefined);
    } catch (err) {
      if (mountedRef.current) {
        setLocalError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (mountedRef.current) {
        setIsJoining(false);
      }
    }
  };

  const handleCreateOfferClick = async (): Promise<void> => {
    setSdpBusy(true);
    setLocalError("");
    setLocalStatus("");
    try {
      const result = await onCreateManualOffer();
      if (mountedRef.current) {
        setSdpOfferOut(result.token);
        setLocalStatus(`Offer ready (${result.remotePeerId}). Copy and send to your peer.`);
      }
    } catch (err) {
      if (mountedRef.current) {
        setLocalError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (mountedRef.current) {
        setSdpBusy(false);
      }
    }
  };

  const handleAcceptOfferClick = async (): Promise<void> => {
    setSdpBusy(true);
    setLocalError("");
    setLocalStatus("");
    try {
      const result = await onAcceptManualOffer(sdpOfferIn);
      if (mountedRef.current) {
        setSdpAnswerOut(result.token);
        setLocalStatus(`Answer generated for ${result.remotePeerId}. Send it back to the host.`);
      }
    } catch (err) {
      if (mountedRef.current) {
        setLocalError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (mountedRef.current) {
        setSdpBusy(false);
      }
    }
  };

  const handleAcceptAnswerClick = async (): Promise<void> => {
    setSdpBusy(true);
    setLocalError("");
    setLocalStatus("");
    try {
      await onAcceptManualAnswer(sdpAnswerIn);
      if (mountedRef.current) {
        setLocalStatus("Answer accepted. Waiting for data channel to open...");
      }
    } catch (err) {
      if (mountedRef.current) {
        setLocalError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (mountedRef.current) {
        setSdpBusy(false);
      }
    }
  };

  const connectedLobbyCount = snapshot.lobbyPeers.filter((p) => p.connected).length;
  const maxMapPlayers = Math.min(activeMapDef.maxPlayers, activeMapDef.starts.length);
  const canStartMatch =
    snapshot.mode === "lobby" &&
    snapshot.isLocalCoordinator &&
    connectedLobbyCount >= 2 &&
    connectedLobbyCount <= maxMapPlayers;

  const session = snapshot.session;
  const chainLength = session ? session.turnHashChain.length : 0;
  const chainHead =
    session && session.turnHashChain.length > 0
      ? session.turnHashChain[session.turnHashChain.length - 1]!.chainHash
      : "";

  const connectedHumanCount = session
    ? session.slots.filter((s) => s.controller === "HUMAN" && s.connectionState === "CONNECTED")
        .length
    : 0;
  const localIsConnectedHuman = session
    ? session.slots.some(
        (s) =>
          s.factionId === session.localFactionId &&
          s.controller === "HUMAN" &&
          s.connectionState === "CONNECTED" &&
          s.peerId === session.localPeerId
      )
    : false;
  const botTakeoverVotesNeeded = Math.floor(connectedHumanCount / 2) + 1;

  const bannerError = localError || snapshot.errorMessage;
  const bannerStatus = localStatus || snapshot.statusMessage;
  const bannerText = bannerError || bannerStatus;
  const bannerKind: "err" | "ok" | "" = bannerError ? "err" : bannerStatus ? "ok" : "";

  return (
    <div className="settlement-overlay mp-modal-overlay" data-testid="mp-modal">
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="settlement-modal mp-modal-box"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mp-modal-title"
      >
        <div className="settlement-header">
          <div>
            <div id="mp-modal-title" className="hud-title" data-testid="mp-modal-title">
              Multiplayer Lobby &amp; Sync
            </div>
            <div className="hud-subtitle" data-testid="mp-modal-subtitle">
              Peer-to-peer WebRTC simultaneous turn lockstep · Commit-Reveal SHA-256 verification
            </div>
          </div>

          <div className="battle-header-actions">
            <div
              role="tablist"
              aria-label="Multiplayer Views"
              className="hud-chip-row"
              onKeyDown={handleTabKeyDown}
            >
              <button
                ref={(el) => {
                  tabRefs.current.room = el;
                }}
                id="mp-tab-room"
                type="button"
                role="tab"
                aria-selected={activeTab === "room"}
                aria-controls={activeTab === "room" ? "mp-panel-room" : undefined}
                tabIndex={activeTab === "room" ? 0 : -1}
                className={`hud-chip prog-category-tab ${activeTab === "room" ? "active" : ""}`}
                data-testid="mp-tab-room"
                onClick={() => handleSelectTab("room")}
              >
                Room &amp; Sync
              </button>
              <button
                ref={(el) => {
                  tabRefs.current["manual-sdp"] = el;
                }}
                id="mp-tab-manual-sdp"
                type="button"
                role="tab"
                aria-selected={activeTab === "manual-sdp"}
                aria-controls={activeTab === "manual-sdp" ? "mp-panel-manual-sdp" : undefined}
                tabIndex={activeTab === "manual-sdp" ? 0 : -1}
                className={`hud-chip prog-category-tab ${activeTab === "manual-sdp" ? "active" : ""}`}
                data-testid="mp-tab-manual-sdp"
                onClick={() => handleSelectTab("manual-sdp")}
              >
                Manual SDP (Zero-Server)
              </button>
            </div>
            <button
              type="button"
              className="cam-btn"
              data-testid="mp-close-btn"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>

        {bannerText && (
          <div
            className={`hud-save-status mp-status-banner ${bannerKind}`}
            role={bannerKind === "err" ? "alert" : "status"}
            data-testid="mp-status"
          >
            {bannerText}
          </div>
        )}

        {activeTab === "room" ? (
          <div
            role="tabpanel"
            id="mp-panel-room"
            aria-labelledby="mp-tab-room"
            data-testid="mp-panel-room"
            className="dip-panel mp-panel"
          >
            {snapshot.mode === "idle" && (
              <section className="settlement-section mp-join-section">
                <div className="hud-section-title">Create or Join P2P Room</div>
                <div className="mp-form-grid">
                  <div className="dip-select-group">
                    <label htmlFor="mp-room-code-input" className="metric-label">
                      Room Code
                    </label>
                    <input
                      id="mp-room-code-input"
                      type="text"
                      className="dip-select map-select-input mp-input"
                      data-testid="mp-room-code"
                      value={roomCodeInput}
                      onChange={(ev) => setRoomCodeInput(ev.target.value)}
                      placeholder="RAVEN-793"
                    />
                  </div>

                  <div className="dip-select-group">
                    <label htmlFor="mp-player-name-input" className="metric-label">
                      Jarl / Clan Name
                    </label>
                    <input
                      id="mp-player-name-input"
                      type="text"
                      className="dip-select map-select-input mp-input"
                      data-testid="mp-player-name"
                      value={playerNameInput}
                      onChange={(ev) => setPlayerNameInput(ev.target.value)}
                      placeholder="Jarl Bjorn"
                    />
                  </div>

                  <div className="dip-select-group mp-form-span-full">
                    <label htmlFor="mp-relay-url-input" className="metric-label">
                      WebSocket Signaling Relay (Optional)
                    </label>
                    <input
                      id="mp-relay-url-input"
                      type="text"
                      className="dip-select map-select-input mp-input"
                      data-testid="mp-relay-url"
                      value={relayUrlInput}
                      onChange={(ev) => setRelayUrlInput(ev.target.value)}
                      placeholder="Optional ws:// or wss:// signaling relay (blank = local/same-origin)"
                    />
                  </div>
                </div>

                <div className="hud-chip-row mp-action-row">
                  <button
                    type="button"
                    className="hud-btn"
                    data-testid="mp-join-room-btn"
                    disabled={isJoining}
                    onClick={() => {
                      void handleJoinClick();
                    }}
                  >
                    {isJoining ? "Connecting..." : "Create / Join Room"}
                  </button>
                </div>
              </section>
            )}

            {snapshot.mode === "lobby" && (
              <>
                <section className="settlement-section mp-summary-section">
                  <div className="hud-section-title">Active Lobby</div>
                  <div className="mp-metrics-grid">
                    <div className="metric-card">
                      <div className="metric-label">Room Code</div>
                      <div className="metric-val" data-testid="mp-active-room">
                        {snapshot.roomId}
                      </div>
                    </div>
                    <div className="metric-card">
                      <div className="metric-label">Local Peer ID</div>
                      <div className="metric-val hud-value" data-testid="mp-local-peer-id">
                        {snapshot.localPeerId}
                      </div>
                    </div>
                    <div className="metric-card">
                      <div className="metric-label">Coordinator</div>
                      <div className="metric-val hud-value" data-testid="mp-coordinator-id">
                        {snapshot.coordinatorPeerId ?? "None"}
                      </div>
                    </div>
                    <div className="metric-card">
                      <div className="metric-label">Connected Peers</div>
                      <div className="metric-val" data-testid="mp-peer-count">
                        {connectedLobbyCount}
                      </div>
                    </div>
                  </div>
                </section>

                <section className="settlement-section mp-roster-section">
                  <div className="hud-section-title">Peer Roster</div>
                  <div className="mp-roster-list" data-testid="mp-roster">
                    {snapshot.lobbyPeers.map((peer) => {
                      const isCoord = peer.peerId === snapshot.coordinatorPeerId;
                      const isSelf = peer.peerId === snapshot.localPeerId;
                      return (
                        <div
                          key={peer.peerId}
                          className={`building-card mp-roster-row ${isSelf ? "active" : ""}`}
                        >
                          <div className="mp-roster-main">
                            <span className="building-name">
                              {peer.playerName}
                              {isSelf ? " (You)" : ""}
                            </span>
                            <span className="hud-value">{peer.peerId}</span>
                          </div>
                          <div className="mp-roster-badges">
                            {isCoord && (
                              <span
                                className="hud-badge mp-coordinator-badge"
                                data-testid="mp-coordinator-badge"
                              >
                                Coordinator
                              </span>
                            )}
                            <span
                              className={`dilemma-effect-chip ${peer.connected ? "pos" : "neg"}`}
                            >
                              {peer.connected ? "CONNECTED" : "DISCONNECTED"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="settlement-section mp-launch-section">
                  <div className="hud-section-title">Match Setup</div>
                  <div className="mp-launch-grid">
                    <div className="building-card mp-map-summary">
                      <div className="metric-label">Active Map</div>
                      <div className="building-name">{activeMapDef.name}</div>
                      <div className="hud-muted">
                        Max players: {maxMapPlayers} ({activeMapDef.tiles.length} tiles)
                      </div>
                    </div>

                    <div className="dip-select-group">
                      <label htmlFor="mp-match-seed-input" className="metric-label">
                        Match Seed
                      </label>
                      <input
                        id="mp-match-seed-input"
                        type="number"
                        className="dip-select map-select-input mp-input"
                        data-testid="mp-match-seed"
                        value={matchSeedInput}
                        min={0}
                        max={4294967295}
                        step={1}
                        onChange={(ev) => setMatchSeedInput(ev.target.value)}
                      />
                    </div>
                  </div>

                  {!snapshot.isLocalCoordinator ? (
                    <p className="hud-muted mp-helper-text">
                      Waiting for coordinator to start...
                    </p>
                  ) : connectedLobbyCount < 2 ? (
                    <p className="hud-muted mp-helper-text">
                      Waiting for at least 2 connected peers to start...
                    </p>
                  ) : connectedLobbyCount > maxMapPlayers ? (
                    <p className="hud-muted mp-helper-text">
                      Too many peers ({connectedLobbyCount}) for this map (max {maxMapPlayers}).
                    </p>
                  ) : null}

                  <div className="hud-chip-row mp-action-row">
                    <button
                      type="button"
                      className="hud-btn"
                      data-testid="mp-start-match-btn"
                      disabled={!canStartMatch}
                      onClick={() => onStartMatch(parseSeed(matchSeedInput, defaultSeed))}
                    >
                      Start Multiplayer Match
                    </button>
                    <button
                      type="button"
                      className="hud-btn-secondary"
                      data-testid="mp-leave-room-btn"
                      onClick={onLeaveRoom}
                    >
                      Leave Room
                    </button>
                  </div>
                </section>
              </>
            )}

            {snapshot.mode === "in_match" && session && (
              <>
                {session.phase === "DESYNCED" && (
                  <div
                    className="hud-save-status err mp-desync-banner"
                    role="alert"
                    data-testid="mp-desync-banner"
                  >
                    DESYNC DETECTED
                    {session.desyncInfo
                      ? ` at Turn ${session.desyncInfo.turn} (peer ${session.desyncInfo.peerId} reported ${shortHash(session.desyncInfo.remoteStateHash)} vs local ${shortHash(session.desyncInfo.localStateHash)})`
                      : ""}
                    . Request a resync snapshot from the coordinator.
                  </div>
                )}

                <section className="settlement-section mp-summary-section">
                  <div className="hud-section-title">Match Sync Status</div>
                  <div className="mp-metrics-grid">
                    <div className="metric-card">
                      <div className="metric-label">Turn &amp; Phase</div>
                      <div className="metric-val" data-testid="mp-turn-phase">
                        Turn {session.turn} · {session.phase}
                      </div>
                    </div>
                    <div className="metric-card">
                      <div className="metric-label">Coordinator</div>
                      <div className="metric-val hud-value" data-testid="mp-coordinator-id">
                        {session.coordinatorPeerId ?? "None"}
                      </div>
                    </div>
                    <div className="metric-card mp-chain-card">
                      <div className="metric-label">Hash Chain ({chainLength})</div>
                      <div className="hud-hash" data-testid="mp-chain-head">
                        #{chainLength} · {shortHash(chainHead)}
                      </div>
                    </div>
                  </div>
                </section>

                <section className="settlement-section mp-roster-section">
                  <div className="hud-section-title">Live Slot Roster</div>
                  <div className="mp-roster-list" data-testid="mp-roster">
                    {session.slots.map((slot) => {
                      const isCoord =
                        slot.peerId !== null && slot.peerId === session.coordinatorPeerId;
                      const isLocal = slot.factionId === session.localFactionId;
                      const committed = session.committedFactions.includes(slot.factionId);
                      const revealed = session.revealedFactions.includes(slot.factionId);
                      const votes = session.botTakeoverVotes[slot.factionId] ?? [];
                      const localAlreadyVoted = votes.includes(session.localPeerId);
                      const showBotVote =
                        slot.controller === "HUMAN" && slot.connectionState === "DISCONNECTED";
                      const canVoteBot =
                        showBotVote &&
                        localIsConnectedHuman &&
                        !isLocal &&
                        !localAlreadyVoted &&
                        session.phase !== "DESYNCED";

                      return (
                        <div
                          key={slot.factionId}
                          className={`building-card mp-roster-row ${isLocal ? "active" : ""}`}
                        >
                          <div className="mp-roster-main">
                            <span className="building-name">
                              {slot.factionName}
                              {isLocal ? " (You)" : ""}
                            </span>
                            <span className="hud-muted">
                              {slot.factionId} · {slot.controller} · {slot.connectionState}
                              {slot.peerId ? ` · ${slot.peerId}` : ""}
                            </span>
                          </div>

                          <div className="mp-roster-badges">
                            {isCoord && (
                              <span
                                className="hud-badge mp-coordinator-badge"
                                data-testid="mp-coordinator-badge"
                              >
                                Coordinator
                              </span>
                            )}
                            {slot.controller === "HUMAN" && (
                              <>
                                <span
                                  className={`dilemma-effect-chip ${committed ? "pos" : "neu"}`}
                                >
                                  {committed ? "✓ Committed" : "· Planning"}
                                </span>
                                <span
                                  className={`dilemma-effect-chip ${revealed ? "pos" : "neu"}`}
                                >
                                  {revealed ? "✓ Revealed" : "· Sealed"}
                                </span>
                              </>
                            )}
                            {showBotVote && (
                              <button
                                type="button"
                                className="cam-btn mp-vote-bot-btn"
                                data-testid={`mp-vote-bot-${slot.factionId}`}
                                disabled={!canVoteBot}
                                onClick={() => onVoteBotTakeover(slot.factionId)}
                              >
                                Vote Bot Takeover ({votes.length}/{botTakeoverVotesNeeded})
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="settlement-section mp-match-actions-section">
                  <div className="hud-chip-row mp-action-row">
                    <button
                      type="button"
                      className="hud-btn"
                      data-testid="mp-modal-commit-btn"
                      disabled={snapshot.localCommittedThisTurn || session.phase === "DESYNCED"}
                      onClick={onCommitTurn}
                    >
                      {snapshot.localCommittedThisTurn
                        ? "Turn Committed"
                        : `Commit / Ready Turn${snapshot.queuedCommandCount > 0 ? ` (${snapshot.queuedCommandCount})` : ""}`}
                    </button>
                    <button
                      type="button"
                      className="hud-btn-secondary"
                      data-testid="mp-resync-btn"
                      disabled={!snapshot.coordinatorPeerId || snapshot.isLocalCoordinator}
                      onClick={onRequestResync}
                    >
                      Request Resync
                    </button>
                    <button
                      type="button"
                      className="hud-btn-secondary"
                      data-testid="mp-leave-room-btn"
                      onClick={onLeaveRoom}
                    >
                      Leave Match
                    </button>
                  </div>
                </section>
              </>
            )}
          </div>
        ) : (
          <div
            role="tabpanel"
            id="mp-panel-manual-sdp"
            aria-labelledby="mp-tab-manual-sdp"
            data-testid="mp-panel-manual-sdp"
            className="dip-panel mp-panel mp-sdp-panel"
          >
            <section className="settlement-section mp-sdp-step">
              <div className="hud-section-title">Step 1 — Host: Create Offer Token</div>
              <p className="hud-muted">
                Generate a zero-server WebRTC SDP offer token and send it to your peer via chat or
                clipboard.
              </p>
              <div className="hud-chip-row">
                <button
                  type="button"
                  className="hud-btn"
                  data-testid="mp-sdp-create-offer"
                  disabled={sdpBusy}
                  onClick={() => {
                    void handleCreateOfferClick();
                  }}
                >
                  Create Offer Token
                </button>
              </div>
              <textarea
                className="map-editor-textarea mp-sdp-textarea"
                data-testid="mp-sdp-offer-out"
                readOnly
                rows={3}
                value={sdpOfferOut}
                placeholder="Generated offer token will appear here..."
                aria-label="Generated SDP Offer Token"
              />
            </section>

            <section className="settlement-section mp-sdp-step">
              <div className="hud-section-title">Step 2 — Guest: Accept Offer &amp; Create Answer</div>
              <p className="hud-muted">
                Paste the host&apos;s offer token below to generate your answer token.
              </p>
              <textarea
                className="map-editor-textarea mp-sdp-textarea"
                data-testid="mp-sdp-offer-in"
                rows={3}
                value={sdpOfferIn}
                onChange={(ev) => setSdpOfferIn(ev.target.value)}
                placeholder="Paste remote offer token here..."
                aria-label="Remote SDP Offer Token"
              />
              <div className="hud-chip-row">
                <button
                  type="button"
                  className="hud-btn-secondary"
                  data-testid="mp-sdp-accept-offer"
                  disabled={sdpBusy || sdpOfferIn.trim().length === 0}
                  onClick={() => {
                    void handleAcceptOfferClick();
                  }}
                >
                  Accept Offer &amp; Create Answer
                </button>
              </div>
              <textarea
                className="map-editor-textarea mp-sdp-textarea"
                data-testid="mp-sdp-answer-out"
                readOnly
                rows={3}
                value={sdpAnswerOut}
                placeholder="Generated answer token will appear here..."
                aria-label="Generated SDP Answer Token"
              />
            </section>

            <section className="settlement-section mp-sdp-step">
              <div className="hud-section-title">Step 3 — Host: Complete Connection</div>
              <p className="hud-muted">
                Paste the guest&apos;s answer token below to finish establishing the direct P2P
                channel.
              </p>
              <textarea
                className="map-editor-textarea mp-sdp-textarea"
                data-testid="mp-sdp-answer-in"
                rows={3}
                value={sdpAnswerIn}
                onChange={(ev) => setSdpAnswerIn(ev.target.value)}
                placeholder="Paste remote answer token here..."
                aria-label="Remote SDP Answer Token"
              />
              <div className="hud-chip-row">
                <button
                  type="button"
                  className="hud-btn"
                  data-testid="mp-sdp-accept-answer"
                  disabled={sdpBusy || sdpAnswerIn.trim().length === 0}
                  onClick={() => {
                    void handleAcceptAnswerClick();
                  }}
                >
                  Complete Connection
                </button>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
