import {
  useEffect,
  useRef,
  useState,
  type JSX,
  type KeyboardEvent as ReactKeyboardEvent
} from "react";
import type { FactionId, MapDefinition } from "@raventide/engine";
import type { MpControllerSnapshot } from "../net/mpController";
import {
  DEFAULT_RELAY_URL,
  generateRoomCode,
  type ManualSdpAnswerResult,
  type ManualSdpOfferResult
} from "../net/transport";
import { DEFAULT_PLAYER_NAME } from "../setup/gameSetup";
import { CAMERA_BLOCKED_KEYS, getFocusableElements } from "./modalShared";

export interface MultiplayerModalProps {
  readonly open: boolean;
  readonly snapshot: MpControllerSnapshot;
  readonly activeMapDef: MapDefinition;
  readonly defaultSeed: number;
  readonly onClose: () => void;
  readonly onJoinRoom: (
    roomCode: string,
    playerName: string,
    relayUrl: string | null | undefined
  ) => Promise<void>;
  readonly onStartMatch: (seed: number, fogOfWar: boolean) => void;
  readonly onCommitTurn: () => void;
  readonly onVoteBotTakeover: (factionId: FactionId) => void;
  readonly onRequestResync: () => void;
  readonly onLeaveRoom: () => void;
  readonly onClearQueuedCommands?: () => void;
  readonly onCreateManualOffer: (
    roomCode?: string,
    playerName?: string
  ) => Promise<ManualSdpOfferResult>;
  readonly onAcceptManualOffer: (
    token: string,
    playerName?: string
  ) => Promise<ManualSdpAnswerResult>;
  readonly onAcceptManualAnswer: (token: string) => Promise<void>;
}

type MpModalTab = "room" | "manual-sdp";

const MP_MODAL_TABS: readonly MpModalTab[] = ["room", "manual-sdp"];


const MAX_SEED = 0xffffffff;

function parseSeed(raw: string, fallback: number): number {
  const safeFallback = Number.isFinite(fallback)
    ? Math.min(MAX_SEED, Math.max(0, Math.trunc(fallback)))
    : 0;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return safeFallback;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return safeFallback;
  return Math.min(MAX_SEED, Math.max(0, Math.trunc(parsed)));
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
  onClearQueuedCommands,
  onCreateManualOffer,
  onAcceptManualOffer,
  onAcceptManualAnswer
}: MultiplayerModalProps): JSX.Element | null {
  const [activeTab, setActiveTab] = useState<MpModalTab>("room");

  const [roomCodeInput, setRoomCodeInput] = useState<string>(generateRoomCode);
  const [playerNameInput, setPlayerNameInput] = useState<string>(DEFAULT_PLAYER_NAME);
  const [relayUrlInput, setRelayUrlInput] = useState<string>("");
  const [relayEnabled, setRelayEnabled] = useState<boolean>(true);
  const [matchSeedInput, setMatchSeedInput] = useState<string>(String(defaultSeed));
  const [fogOfWar, setFogOfWar] = useState<boolean>(true);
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
  const asyncEpochRef = useRef<number>(0);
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
    if (open !== wasOpenRef.current) {
      asyncEpochRef.current += 1;
      setIsJoining(false);
      setSdpBusy(false);
      setLocalError("");
      setLocalStatus("");
      if (snapshot.mode === "idle") {
        setSdpOfferOut("");
        setSdpOfferIn("");
        setSdpAnswerOut("");
        setSdpAnswerIn("");
      }
      if (open) {
        setMatchSeedInput(String(parseSeed("", defaultSeed)));
      }
      wasOpenRef.current = open;
    }
  }, [open, defaultSeed, snapshot.mode]);

  const prevSnapshotMsgRef = useRef<{
    readonly mode: MpControllerSnapshot["mode"];
    readonly errorMessage: string;
  }>({
    mode: snapshot.mode,
    errorMessage: snapshot.errorMessage
  });

  useEffect(() => {
    const prev = prevSnapshotMsgRef.current;
    const modeChanged = prev.mode !== snapshot.mode;
    const newError =
      snapshot.errorMessage.length > 0 && snapshot.errorMessage !== prev.errorMessage;
    prevSnapshotMsgRef.current = {
      mode: snapshot.mode,
      errorMessage: snapshot.errorMessage
    };
    const isManualSdpBootstrap =
      prev.mode === "idle" && snapshot.mode === "lobby" && activeTab === "manual-sdp";
    if ((modeChanged && !isManualSdpBootstrap) || newError) {
      setLocalError("");
      setLocalStatus("");
    }
  }, [snapshot.mode, snapshot.errorMessage, activeTab]);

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

  const clearLocalFeedback = (): void => {
    setLocalError("");
    setLocalStatus("");
  };

  const clearSdpTokens = (): void => {
    setSdpOfferOut("");
    setSdpOfferIn("");
    setSdpAnswerOut("");
    setSdpAnswerIn("");
  };

  const handleSelectTab = (nextTab: MpModalTab): void => {
    if (nextTab !== activeTab) {
      clearLocalFeedback();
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

  const handleJoinRoom = async (): Promise<void> => {
    const epoch = asyncEpochRef.current;
    setIsJoining(true);
    clearLocalFeedback();
    try {
      const relay = relayUrlInput.trim();
      await onJoinRoom(roomCodeInput, playerNameInput, relayEnabled ? relay || undefined : null);
      if (!mountedRef.current || asyncEpochRef.current !== epoch) return;
    } catch (err) {
      if (mountedRef.current && asyncEpochRef.current === epoch) {
        setLocalError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (mountedRef.current && asyncEpochRef.current === epoch) {
        setIsJoining(false);
      }
    }
  };

  const handleCreateManualOffer = async (): Promise<void> => {
    const epoch = asyncEpochRef.current;
    setSdpBusy(true);
    clearLocalFeedback();
    try {
      const result = await onCreateManualOffer(roomCodeInput, playerNameInput);
      if (!mountedRef.current || asyncEpochRef.current !== epoch) return;
      setSdpOfferOut(result.token);
      setLocalStatus(`Offer ready (${result.remotePeerId}). Copy and send to your peer.`);
    } catch (err) {
      if (mountedRef.current && asyncEpochRef.current === epoch) {
        setLocalError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (mountedRef.current && asyncEpochRef.current === epoch) {
        setSdpBusy(false);
      }
    }
  };

  const handleAcceptManualOffer = async (): Promise<void> => {
    const epoch = asyncEpochRef.current;
    setSdpBusy(true);
    clearLocalFeedback();
    try {
      const result = await onAcceptManualOffer(sdpOfferIn, playerNameInput);
      if (!mountedRef.current || asyncEpochRef.current !== epoch) return;
      setSdpAnswerOut(result.token);
      setLocalStatus(`Answer generated for ${result.remotePeerId}. Send it back to the host.`);
    } catch (err) {
      if (mountedRef.current && asyncEpochRef.current === epoch) {
        setLocalError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (mountedRef.current && asyncEpochRef.current === epoch) {
        setSdpBusy(false);
      }
    }
  };

  const handleAcceptManualAnswer = async (): Promise<void> => {
    const epoch = asyncEpochRef.current;
    setSdpBusy(true);
    clearLocalFeedback();
    try {
      await onAcceptManualAnswer(sdpAnswerIn);
      if (!mountedRef.current || asyncEpochRef.current !== epoch) return;
      setLocalStatus("Answer accepted. Waiting for data channel to open...");
    } catch (err) {
      if (mountedRef.current && asyncEpochRef.current === epoch) {
        setLocalError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (mountedRef.current && asyncEpochRef.current === epoch) {
        setSdpBusy(false);
      }
    }
  };

  const handleStartMatch = (): void => {
    clearLocalFeedback();
    onStartMatch(parseSeed(matchSeedInput, defaultSeed), fogOfWar);
  };

  const handleCommitTurn = (): void => {
    clearLocalFeedback();
    onCommitTurn();
  };

  const handleVoteBotTakeover = (factionId: FactionId): void => {
    clearLocalFeedback();
    onVoteBotTakeover(factionId);
  };

  const handleRequestResync = (): void => {
    clearLocalFeedback();
    onRequestResync();
  };

  const handleClearQueuedCommands = (): void => {
    clearLocalFeedback();
    onClearQueuedCommands?.();
  };

  const handleLeaveRoom = (): void => {
    asyncEpochRef.current += 1;
    setIsJoining(false);
    setSdpBusy(false);
    clearSdpTokens();
    clearLocalFeedback();
    onLeaveRoom();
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

  const totalHumanSlots = session
    ? session.slots.filter((s) => s.controller === "HUMAN").length
    : 0;
  const nonTargetHumanCount = Math.max(1, totalHumanSlots - 1);
  const connectedRemotePeers = session
    ? session.slots.filter(
        (s) =>
          s.peerId !== null &&
          s.peerId !== session.localPeerId &&
          s.connectionState === "CONNECTED"
      ).length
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
  const botTakeoverVotesNeeded = Math.floor(nonTargetHumanCount / 2) + 1;

  const bannerError = localError || snapshot.errorMessage;
  const bannerStatus = bannerError ? "" : localStatus || snapshot.statusMessage;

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
              Play directly with other browsers. Each turn waits for every player and is checked.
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
                Manual connection (copy codes)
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

        <div
          className={bannerError ? "hud-save-status mp-status-banner err" : "mp-live-empty"}
          role="alert"
          aria-live="assertive"
          aria-atomic="true"
          data-testid={bannerError ? "mp-status" : undefined}
        >
          {bannerError}
        </div>
        <div
          className={bannerStatus ? "hud-save-status mp-status-banner ok" : "mp-live-empty"}
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-testid={bannerStatus ? "mp-status" : undefined}
        >
          {bannerStatus}
        </div>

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
                      placeholder={DEFAULT_PLAYER_NAME}
                    />
                  </div>

                  <div className="dip-select-group mp-form-span-full">
                    <label htmlFor="mp-relay-enabled-input" className="metric-label">
                      <input
                        id="mp-relay-enabled-input"
                        type="checkbox"
                        data-testid="mp-relay-enabled"
                        checked={relayEnabled}
                        onChange={(ev) => setRelayEnabled(ev.target.checked)}
                      />{" "}
                      Use WebSocket signaling relay
                    </label>
                    <label htmlFor="mp-relay-url-input" className="metric-label">
                      Relay URL override
                    </label>
                    <input
                      id="mp-relay-url-input"
                      type="text"
                      className="dip-select map-select-input mp-input"
                      data-testid="mp-relay-url"
                      value={relayUrlInput}
                      disabled={!relayEnabled}
                      onChange={(ev) => setRelayUrlInput(ev.target.value)}
                      placeholder={`Blank = ${DEFAULT_RELAY_URL}`}
                    />
                    <p className="hud-muted mp-helper-text">
                      Google and Cloudflare STUN servers see your IP address. The relay
                      operator sees your IP candidates.
                    </p>
                  </div>
                </div>

                <div className="hud-chip-row mp-action-row">
                  <button
                    type="button"
                    className="hud-btn"
                    data-testid="mp-join-room-btn"
                    disabled={isJoining}
                    onClick={() => {
                      void handleJoinRoom();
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
                        max={MAX_SEED}
                        step={1}
                        onChange={(ev) => setMatchSeedInput(ev.target.value)}
                        onBlur={() =>
                          setMatchSeedInput(String(parseSeed(matchSeedInput, defaultSeed)))
                        }
                      />
                    </div>

                    {snapshot.isLocalCoordinator ? (
                      <label className="setup-fog-option">
                        <input
                          type="checkbox"
                          data-testid="mp-fog-of-war"
                          checked={fogOfWar}
                          onChange={(ev) => setFogOfWar(ev.target.checked)}
                        />
                        Fog of war
                      </label>
                    ) : (
                      <p className="hud-muted">Fog of war: set by host</p>
                    )}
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
                      onClick={handleStartMatch}
                    >
                      Start Multiplayer Match
                    </button>
                    <button
                      type="button"
                      className="hud-btn-secondary"
                      data-testid="mp-leave-room-btn"
                      onClick={handleLeaveRoom}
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
                      const showBotVote = slot.controller === "HUMAN" && !isLocal;
                      const canVoteBot =
                        showBotVote &&
                        localIsConnectedHuman &&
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
                                onClick={() => handleVoteBotTakeover(slot.factionId)}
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
                      disabled={
                        !localIsConnectedHuman ||
                        snapshot.localCommittedThisTurn ||
                        session.phase === "DESYNCED"
                      }
                      onClick={handleCommitTurn}
                    >
                      {!localIsConnectedHuman
                        ? "Bot / Disconnected"
                        : snapshot.localCommittedThisTurn
                          ? "Turn Committed"
                          : `Commit / Ready Turn${snapshot.queuedCommandCount > 0 ? ` (${snapshot.queuedCommandCount})` : ""}`}
                    </button>
                    {snapshot.queuedCommandCount > 0 &&
                      !snapshot.localCommittedThisTurn &&
                      onClearQueuedCommands && (
                        <button
                          type="button"
                          className="hud-btn-secondary"
                          data-testid="mp-modal-clear-queue-btn"
                          onClick={handleClearQueuedCommands}
                        >
                          Clear Queued Orders ({snapshot.queuedCommandCount})
                        </button>
                      )}
                    <button
                      type="button"
                      className="hud-btn-secondary"
                      data-testid="mp-resync-btn"
                      disabled={
                        !(
                          session.phase === "DESYNCED" ||
                          connectedRemotePeers > 0 ||
                          (Boolean(snapshot.coordinatorPeerId) && !snapshot.isLocalCoordinator)
                        )
                      }
                      onClick={handleRequestResync}
                    >
                      Request Resync
                    </button>
                    <button
                      type="button"
                      className="hud-btn-secondary"
                      data-testid="mp-leave-room-btn"
                      onClick={handleLeaveRoom}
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
              <div className="hud-section-title">Step 1 — Host: Create invite code</div>
              <p className="hud-muted">
                Create an invite code and send it to your partner by chat or clipboard.
              </p>
              <div className="hud-chip-row">
                <button
                  type="button"
                  className="hud-btn"
                  data-testid="mp-sdp-create-offer"
                  disabled={sdpBusy}
                  onClick={() => {
                    void handleCreateManualOffer();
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
                placeholder="Your invite code appears here..."
                aria-label="Generated invite code"
              />
            </section>

            <section className="settlement-section mp-sdp-step">
              <div className="hud-section-title">Step 2 — Guest: Accept invite &amp; create reply</div>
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
                aria-label="Invite code from your partner"
              />
              <div className="hud-chip-row">
                <button
                  type="button"
                  className="hud-btn-secondary"
                  data-testid="mp-sdp-accept-offer"
                  disabled={sdpBusy || sdpOfferIn.trim().length === 0}
                  onClick={() => {
                    void handleAcceptManualOffer();
                  }}
                >
                  Accept invite &amp; create reply
                </button>
              </div>
              <textarea
                className="map-editor-textarea mp-sdp-textarea"
                data-testid="mp-sdp-answer-out"
                readOnly
                rows={3}
                value={sdpAnswerOut}
                placeholder="Generated answer token will appear here..."
                aria-label="Reply code for your partner"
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
                aria-label="Reply code from your partner"
              />
              <div className="hud-chip-row">
                <button
                  type="button"
                  className="hud-btn"
                  data-testid="mp-sdp-accept-answer"
                  disabled={sdpBusy || sdpAnswerIn.trim().length === 0}
                  onClick={() => {
                    void handleAcceptManualAnswer();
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
