<script lang="ts">
  import { onMount, tick } from 'svelte';
  import Icon from './Icon.svelte';
  import Toggle from './Toggle.svelte';
  import { LEVELS, getLevel } from '../game/levels';
  import { GameRuntime } from '../game/runtime';
  import {
    STORAGE_KEY,
    defaultSave,
    isUnlocked,
    loadSave,
    parseSave,
    persistSave,
    recordAttempt,
    recordBest,
    recordCompletion,
    resetProgress,
    storageStatus,
  } from '../game/storage';
  import type { GameSettings, Level, RunResult, RuntimeSnapshot } from '../game/types';

  let canvas: HTMLCanvasElement;
  let runtime: GameRuntime | undefined;
  let save = defaultSave();
  let selectedId = LEVELS[0].id;
  let practice = false;
  let showSettings = false;
  let showHelp = false;
  let resetArmed = false;
  let announcement = '';
  let completion: RunResult | null = null;
  let activePointer: number | null = null;
  let ready = false;
  let storageHealthy = true;
  let snapshot: RuntimeSnapshot = {
    status: 'menu',
    levelId: LEVELS[0].id,
    progress: 0,
    attempt: 1,
    shards: 0,
    practice: false,
    hasCheckpoint: false,
    elapsed: 0,
  };

  $: selectedLevel = getLevel(selectedId);
  $: selectedProgress = save.levels[selectedId];
  $: clearedCount = LEVELS.filter((level) => save.levels[level.id]?.completed).length;
  $: shardCount = LEVELS.reduce((total, level) => total + (save.levels[level.id]?.shards.length ?? 0), 0);
  $: nextLevel = LEVELS[selectedLevel.number] as Level | undefined;
  $: storageHealthy = save && storageStatus.available;

  onMount(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    save = loadSave(reducedMotion);
    storageHealthy = storageStatus.available;
    const suggested = LEVELS.find((level) => isUnlocked(save, level.id) && !save.levels[level.id]?.completed);
    if (suggested) selectedId = suggested.id;

    runtime = new GameRuntime(canvas, getLevel(selectedId), save.settings, {
      onSnapshot: (value) => (snapshot = value),
      onAttempt: (levelId) => (save = recordAttempt(save, levelId)),
      onBest: (levelId, progress) => (save = recordBest(save, levelId, progress)),
      onComplete: (result) => {
        completion = result;
        save = recordCompletion(save, result);
      },
      onAnnounce: (message) => (announcement = message),
    });

    ready = true;
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', releaseInput);
    window.addEventListener('storage', syncExternalSave);

    return () => {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', releaseInput);
      window.removeEventListener('storage', syncExternalSave);
      runtime?.destroy();
    };
  });

  function syncExternalSave(event: StorageEvent) {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    save = parseSave(event.newValue, reducedMotion);
    storageHealthy = storageStatus.available;
    runtime?.updateSettings(save.settings);
    if (snapshot.status === 'menu' && !isUnlocked(save, selectedId)) {
      selectedId = LEVELS[0].id;
      runtime?.selectLevel(LEVELS[0]);
    }
  }

  function chooseLevel(level: Level) {
    if (!isUnlocked(save, level.id)) return;
    selectedId = level.id;
    runtime?.selectLevel(level);
    runtime?.playClick();
  }

  function startGame(level: Level = selectedLevel) {
    if (!runtime || !isUnlocked(save, level.id)) return;
    completion = null;
    showSettings = false;
    showHelp = false;
    runtime.start(level, practice);
    focusGameSurface();
  }

  async function focusGameSurface() {
    await tick();
    if (snapshot.status === 'playing' || snapshot.status === 'dead') canvas?.focus({ preventScroll: true });
  }

  function resumeGame() {
    runtime?.resume();
    focusGameSurface();
  }

  function goMenu() {
    if (!runtime) return;
    activePointer = null;
    completion = null;
    practice = false;
    showSettings = false;
    runtime.toMenu();
  }

  function restart() {
    completion = null;
    runtime?.restart();
    focusGameSurface();
  }

  function startNextLevel() {
    if (!nextLevel || !isUnlocked(save, nextLevel.id) || !runtime) return;
    runtime.toMenu();
    selectedId = nextLevel.id;
    runtime.selectLevel(nextLevel);
    practice = false;
    startGame(nextLevel);
  }

  function toggleSetting(key: keyof GameSettings, value: boolean) {
    save.settings[key] = value;
    save = persistSave(save);
    runtime?.updateSettings(save.settings);
    if (key === 'sound' && value) runtime?.playClick();
  }

  function confirmReset() {
    if (!resetArmed) {
      resetArmed = true;
      return;
    }
    save = resetProgress(save);
    selectedId = LEVELS[0].id;
    runtime?.toMenu();
    runtime?.selectLevel(LEVELS[0]);
    resetArmed = false;
    announcement = storageStatus.available ? 'Local progress reset.' : 'Progress reset for this session only. Browser storage is unavailable.';
  }

  function keyDown(event: KeyboardEvent) {
    if (event.code === 'Escape' && (showSettings || showHelp)) {
      showSettings = false;
      showHelp = false;
      resetArmed = false;
      return;
    }
    if (showSettings || showHelp || !runtime) return;

    const target = event.target as HTMLElement | null;
    const isControl = target?.closest('button, a, input, select, textarea');
    const jumpKey = event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyW';

    if (jumpKey && !isControl) {
      event.preventDefault();
      if (event.repeat) return;
      if (snapshot.status === 'menu') startGame();
      else if (snapshot.status === 'paused') resumeGame();
      else runtime.press();
    } else if ((event.code === 'Escape' || event.code === 'KeyP') && !event.repeat) {
      if (snapshot.status === 'playing') runtime.pause();
      else if (snapshot.status === 'paused') resumeGame();
    } else if (event.code === 'KeyR' && snapshot.status !== 'menu' && !event.repeat) {
      restart();
    } else if (event.code === 'KeyC' && snapshot.practice && !event.repeat) {
      runtime.dropCheckpoint();
    }
  }

  function keyUp(event: KeyboardEvent) {
    if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'KeyW') runtime?.release();
  }

  function pointerDown(event: PointerEvent) {
    if (!runtime || activePointer !== null || (snapshot.status !== 'playing' && snapshot.status !== 'dead')) return;
    event.preventDefault();
    activePointer = event.pointerId;
    canvas.setPointerCapture?.(event.pointerId);
    runtime.press();
  }

  function pointerUp(event: PointerEvent) {
    if (activePointer !== event.pointerId) return;
    activePointer = null;
    runtime?.release();
  }

  function releaseInput() {
    activePointer = null;
    runtime?.release();
  }

  function dialogFocus(node: HTMLElement) {
    const previous = document.activeElement as HTMLElement | null;
    const focusableSelector = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const getFocusable = () => Array.from(node.querySelectorAll<HTMLElement>(focusableSelector))
      .filter((element) => !element.closest('[inert]') && element.getClientRects().length > 0);

    const initialFocusable = getFocusable();
    if (initialFocusable.length) initialFocusable[0].focus({ preventScroll: true });
    else {
      node.tabIndex = -1;
      node.focus({ preventScroll: true });
    }

    const trapTab = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (!focusable.length) {
        event.preventDefault();
        node.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      const outsideDialog = active === node || !node.contains(active);
      if (event.shiftKey && (active === first || outsideDialog)) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && (active === last || outsideDialog)) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };

    node.addEventListener('keydown', trapTab);
    return {
      destroy: () => {
        node.removeEventListener('keydown', trapTab);
        if (previous?.isConnected) previous.focus({ preventScroll: true });
      },
    };
  }

  const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
</script>

<div
  class:reduce-motion={save.settings.reducedMotion}
  class="game-shell"
  style={`--accent:${selectedLevel.palette.primary};--accent-secondary:${selectedLevel.palette.secondary};--danger:${selectedLevel.palette.danger}`}
>
  <canvas
    bind:this={canvas}
    class:active={snapshot.status === 'playing' || snapshot.status === 'dead'}
    class="game-canvas"
    tabindex="0"
    inert={snapshot.status === 'menu' || snapshot.status === 'paused' || snapshot.status === 'complete' || showSettings || showHelp}
    aria-label="Bopvolt game surface. Tap, click, or press Space to jump."
    on:pointerdown={pointerDown}
    on:pointerup={pointerUp}
    on:pointercancel={pointerUp}
    on:lostpointercapture={pointerUp}
    on:contextmenu={(event) => event.preventDefault()}
  >
    Bopvolt needs Canvas 2D support. Use the track menu and keyboard controls in a current browser to play.
  </canvas>
  <div class="edge-shade" aria-hidden="true"></div>

  {#if snapshot.status === 'menu'}
    <main class="menu-screen" inert={showSettings || showHelp}>
      <header class="topbar">
        <div class="brand" aria-label="Bopvolt home">
          <span class="brand-mark"><Icon name="bolt" size={18} /></span>
          <span>BOPVOLT</span>
          <small>WEB MIX / 001</small>
        </div>
        <nav aria-label="Game options">
          <button class="text-button help-button" aria-label="How to play" disabled={!ready} on:click={() => (showHelp = true)}><Icon name="help" size={18} /><span>How to play</span></button>
          <button class="icon-button" aria-label="Open settings" disabled={!ready} on:click={() => (showSettings = true)}><Icon name="settings" /></button>
        </nav>
      </header>

      <div class="menu-layout">
        <section class="hero" aria-labelledby="game-title">
          <div class="eyebrow"><span></span> ONE BUTTON / FULL VOLTAGE</div>
          <h1 id="game-title">BOP<span>VOLT</span></h1>
          <p class="hero-copy">Catch the rhythm. Clear the static.<br />Three short tracks. One more try.</p>
          <div class="control-hints" aria-label="Main controls">
            <span><kbd>SPACE</kbd> or tap to jump</span>
            <span><i></i> Hold for height</span>
          </div>
          <div class="lifetime-stats">
            <div><strong>{clearedCount}<small>/3</small></strong><span>Tracks clear</span></div>
            <div><strong>{shardCount}<small>/9</small></strong><span>Shards found</span></div>
          </div>
        </section>

        <section class="track-panel" aria-labelledby="track-heading">
          <div class="panel-heading">
            <div><span class="section-index">01</span><h2 id="track-heading">SELECT TRACK</h2></div>
            <span class:warning={!storageHealthy} class="save-status"><i></i> {storageHealthy ? 'LOCAL SAVE' : 'SESSION ONLY'}</span>
          </div>

          <div class="track-list" role="group" aria-label="Available tracks">
            {#each LEVELS as level}
              {@const unlocked = isUnlocked(save, level.id)}
              {@const progress = save.levels[level.id]}
              <button
                class:selected={selectedId === level.id}
                class:locked={!unlocked}
                class="track-card"
                style={`--track-color:${level.palette.primary}`}
                aria-pressed={selectedId === level.id}
                aria-label={`${level.name}, ${unlocked ? (progress.completed ? 'cleared' : level.difficulty) : 'locked'}`}
                disabled={!ready || !unlocked}
                on:click={() => chooseLevel(level)}
              >
                <span class="track-number">{String(level.number).padStart(2, '0')}</span>
                {#if !unlocked}
                  <span class="track-state"><Icon name="lock" size={15} /></span>
                {:else if progress.completed}
                  <span class="track-state complete"><Icon name="check" size={16} /></span>
                {:else}
                  <span class="difficulty" aria-hidden="true">{#each [1, 2, 3] as rank}<i class:on={rank <= level.difficultyRank}></i>{/each}</span>
                {/if}
                <strong>{level.name}</strong>
                <small>{unlocked ? (progress.completed ? 'CLEARED' : progress.best > 0 ? `${progress.best}% BEST` : `${level.bpm} BPM`) : 'CLEAR PREVIOUS'}</small>
              </button>
            {/each}
          </div>

          <div class="selected-track">
            <div class="selected-copy">
              <span class="track-kicker">TRACK {String(selectedLevel.number).padStart(2, '0')} <i></i> {selectedLevel.difficulty.toUpperCase()}</span>
              <h3>{selectedLevel.name}</h3>
              <p>{selectedLevel.subtitle}</p>
              <div class="track-meta">
                <span>{Math.round(selectedLevel.duration)} SEC</span>
                <span>{selectedLevel.bpm} BPM</span>
                <span>{selectedProgress?.bestTime ? `BEST ${formatTime(selectedProgress.bestTime)}` : `${selectedProgress?.shards.length ?? 0}/3 SHARDS`}</span>
              </div>
            </div>
            <div class="start-actions">
              <button class="practice-toggle" role="switch" aria-checked={practice} disabled={!ready} on:click={() => (practice = !practice)}>
                <Icon name="flag" size={16} /><span>Practice</span><b>{practice ? 'ON' : 'OFF'}</b>
              </button>
              <button class="primary-button start-button" disabled={!ready} on:click={() => startGame()}>
                <span class="play-disc"><Icon name="play" size={17} /></span>
                <span>{practice ? 'Start practice' : 'Start run'}<small>{practice ? 'Checkpoints enabled' : 'Make it to the finish'}</small></span>
                <kbd>SPACE</kbd>
              </button>
            </div>
          </div>
          <p class="practice-note">{practice ? 'Practice runs use checkpoints and do not update records.' : 'Find 3 hidden energy shards in every track.'}</p>
          {#if !storageHealthy}<p class="storage-warning" role="status">Browser storage is unavailable. Progress will last for this session only.</p>{/if}
        </section>
      </div>

      <footer class="menu-footer">
        <span>NO DOWNLOADS <i></i> NO ACCOUNT <i></i> JUST ONE MORE TRY</span>
        <button class="sound-pill" disabled={!ready} on:click={() => toggleSetting('music', !save.settings.music)} aria-label={save.settings.music ? 'Mute music' : 'Enable music'}>
          <Icon name={save.settings.music ? 'music' : 'mute'} size={15} /> {save.settings.music ? 'MUSIC ON' : 'MUSIC OFF'}
        </button>
      </footer>
    </main>
  {:else}
    <main class="game-ui" aria-label={`${selectedLevel.name} run`} inert={showSettings || showHelp}>
      <header class="hud" inert={snapshot.status === 'paused' || snapshot.status === 'complete'}>
        <div class="hud-track">
          <span>TRACK {String(selectedLevel.number).padStart(2, '0')} {snapshot.practice ? '/ PRACTICE' : ''}</span>
          <strong>{selectedLevel.name}</strong>
          <small>ATTEMPT {snapshot.attempt} <i></i> {snapshot.shards}/{selectedLevel.shards.length} SHARDS</small>
        </div>
        <div class="hud-progress">
          <div class="progress-label"><span>{snapshot.practice ? 'CHECKPOINT RUN' : 'TRACK PROGRESS'}</span><strong>{Math.floor(snapshot.progress * 100)}%</strong></div>
          <div class="progress-track" role="progressbar" aria-label="Track progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(snapshot.progress * 100)}>
            <span style={`width:${snapshot.progress * 100}%`}></span>
          </div>
        </div>
        <div class="hud-actions">
          <button class="icon-button" aria-label={save.settings.sound ? 'Mute sound effects' : 'Enable sound effects'} on:click={() => toggleSetting('sound', !save.settings.sound)}><Icon name={save.settings.sound ? 'sound' : 'mute'} /></button>
          <button class="icon-button pause-button" aria-label="Pause game" on:click={() => runtime?.pause()}><Icon name="pause" /></button>
        </div>
      </header>

      {#if snapshot.status === 'playing'}
        <div class="play-hint" aria-hidden="true"><span>TAP ANYWHERE</span><i></i><span>HOLD FOR HEIGHT</span></div>
      {:else if snapshot.status === 'dead'}
        <div class="death-toast" aria-live="polite">
          <span>SIGNAL LOST</span>
          <strong>{Math.floor(snapshot.progress * 100)}%</strong>
          <small>{snapshot.practice && snapshot.hasCheckpoint ? 'BACK TO CHECKPOINT' : 'RETRYING'} <i></i> TAP TO SKIP</small>
        </div>
      {/if}

      {#if snapshot.status === 'paused'}
        <div class="modal-layer game-modal">
          <div class="modal-scrim static"></div>
          <dialog open class="modal pause-modal" aria-modal="true" aria-labelledby="pause-title" use:dialogFocus>
            <span class="modal-kicker">RUN SUSPENDED</span>
            <h2 id="pause-title">Take a breath.</h2>
            <p>{selectedLevel.name} <span>•</span> {Math.floor(snapshot.progress * 100)}% <span>•</span> Attempt {snapshot.attempt}</p>
            <div class="modal-actions">
              <button class="primary-button" on:click={resumeGame}><Icon name="play" size={17} /> Resume run <kbd>SPACE</kbd></button>
              <button class="secondary-button" on:click={restart}><Icon name="restart" size={18} /> {snapshot.practice && snapshot.hasCheckpoint ? 'Restart checkpoint' : 'Restart track'}</button>
              {#if snapshot.practice}
                <button class="secondary-button" on:click={() => runtime?.dropCheckpoint()}><Icon name="flag" size={18} /> Drop checkpoint <kbd>C</kbd></button>
              {/if}
              <button class="secondary-button" on:click={() => (showSettings = true)}><Icon name="settings" size={18} /> Settings</button>
              <button class="quiet-button" on:click={goMenu}><Icon name="home" size={17} /> Back to tracks</button>
            </div>
          </dialog>
        </div>
      {:else if snapshot.status === 'complete'}
        <div class="modal-layer game-modal">
          <div class="modal-scrim static"></div>
          <dialog open class="modal complete-modal" aria-modal="true" aria-labelledby="complete-title" use:dialogFocus>
            <div class="clear-badge"><Icon name={snapshot.practice ? 'flag' : 'check'} size={25} /></div>
            <span class="modal-kicker">{snapshot.practice ? 'PRACTICE COMPLETE' : 'TRACK CLEARED'}</span>
            <h2 id="complete-title">{selectedLevel.name}</h2>
            <p>{snapshot.practice ? 'You found the line. Now try a full run.' : nextLevel ? 'A new frequency is waiting.' : 'Every track is yours. Chase the shards.'}</p>
            <div class="result-stats">
              <div><strong>{formatTime(completion?.time ?? snapshot.elapsed)}</strong><span>Run time</span></div>
              <div><strong>{completion?.attempts ?? snapshot.attempt}</strong><span>Attempts</span></div>
              <div><strong>{completion?.shards.length ?? snapshot.shards}<small>/3</small></strong><span>Shards</span></div>
            </div>
            <div class="modal-actions horizontal-actions">
              {#if nextLevel && isUnlocked(save, nextLevel.id)}
                <button class="primary-button" on:click={startNextLevel}>Next track <Icon name="next" size={18} /></button>
              {:else}
                <button class="primary-button" on:click={goMenu}>Track select <Icon name="next" size={18} /></button>
              {/if}
              <button class="secondary-button" aria-label="Replay track" on:click={restart}><Icon name="restart" size={18} /> Replay</button>
            </div>
            <button class="quiet-button" on:click={goMenu}><Icon name="home" size={16} /> Back to tracks</button>
          </dialog>
        </div>
      {/if}
    </main>
  {/if}

  {#if showSettings}
    <div class="modal-layer settings-layer">
      <button class="modal-scrim" tabindex="-1" aria-label="Close settings" on:click={() => { showSettings = false; resetArmed = false; }}></button>
      <dialog open class="modal settings-modal" aria-modal="true" aria-labelledby="settings-title" use:dialogFocus>
        <header class="modal-header"><div><span class="modal-kicker">TUNE YOUR SIGNAL</span><h2 id="settings-title">Settings</h2></div><button class="icon-button" aria-label="Close settings" on:click={() => { showSettings = false; resetArmed = false; }}><Icon name="close" /></button></header>
        <div class="settings-list">
          <Toggle checked={save.settings.music} label="Music" description="Procedural synth soundtrack" icon="music" onchange={(value) => toggleSetting('music', value)} />
          <Toggle checked={save.settings.sound} label="Sound effects" description="Jumps, shards, and feedback" icon="sound" onchange={(value) => toggleSetting('sound', value)} />
          <Toggle checked={save.settings.reducedMotion} label="Reduced motion" description="Removes trails, particles, and parallax" icon="motion" onchange={(value) => toggleSetting('reducedMotion', value)} />
          <Toggle checked={save.settings.screenShake} label="Screen shake" description="Impact response on a missed jump" icon="shake" onchange={(value) => toggleSetting('screenShake', value)} />
          <Toggle checked={save.settings.haptics} label="Haptics" description="Vibration on supported devices" icon="haptics" onchange={(value) => toggleSetting('haptics', value)} />
        </div>
        <div class="reset-row"><div><strong>Local progress</strong><small>Records and unlocks on this device</small></div><button class:danger={resetArmed} on:click={confirmReset}><Icon name="trash" size={15} /> {resetArmed ? 'Confirm reset' : 'Reset'}</button></div>
      </dialog>
    </div>
  {/if}

  {#if showHelp}
    <div class="modal-layer help-layer">
      <button class="modal-scrim" tabindex="-1" aria-label="Close instructions" on:click={() => (showHelp = false)}></button>
      <dialog open class="modal help-modal" aria-modal="true" aria-labelledby="help-title" use:dialogFocus>
        <header class="modal-header"><div><span class="modal-kicker">THE ONLY RULE IS TIMING</span><h2 id="help-title">How to play</h2></div><button class="icon-button" aria-label="Close instructions" on:click={() => (showHelp = false)}><Icon name="close" /></button></header>
        <div class="lesson"><span>01</span><div><h3>Jump the static</h3><p>Tap, click, or press <kbd>SPACE</kbd>, <kbd>W</kbd>, or <kbd>↑</kbd>. Hold for a higher jump. Release early for a short one.</p></div></div>
        <div class="lesson"><span>02</span><div><h3>Use rings and launch pads</h3><p>Launch pads fire on contact. Tap while close to a glowing ring for another boost in midair.</p></div></div>
        <div class="lesson"><span>03</span><div><h3>Learn the line</h3><p>Practice mode saves safe checkpoints automatically. Press <kbd>C</kbd> to drop one while grounded. Practice does not change records.</p></div></div>
        <div class="lesson"><span>04</span><div><h3>Take the scenic route</h3><p>Each track hides three energy shards. They are optional, but some sit above the safest line.</p></div></div>
        <div class="key-row"><span><kbd>P</kbd> Pause</span><span><kbd>R</kbd> Restart</span><span><kbd>ESC</kbd> Pause / close</span></div>
        <button class="primary-button" on:click={() => (showHelp = false)}>Got it <Icon name="next" size={17} /></button>
      </dialog>
    </div>
  {/if}

  <div class="sr-only" aria-live="polite" aria-atomic="true">{announcement}</div>
</div>
