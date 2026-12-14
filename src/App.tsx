import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { BASE_FOV, PHYSICS, WEAPONS } from '../shared/constants.ts';
import { clamp, getEyePosition, getLookDirection } from '../shared/physics.ts';
import type {
  BotDifficulty,
  DiscoveredLanServer,
  EntityState,
  RoomSettings,
  WeaponId
} from '../shared/types.ts';
import { GameHUD, type KillFeedItem } from './components/GameHUD.tsx';
import { LobbyModal } from './components/LobbyModal.tsx';
import { AmmoPickupManager } from './engine/AmmoPickups.ts';
import { EffectsManager } from './engine/Effects.ts';
import { buildIndustrialArena } from './engine/MapBuilder.ts';
import { GameRenderer, type QualityPreset } from './engine/Renderer.ts';
import { RemoteAvatar } from './game/RemoteAvatar.ts';
import { SpatialAudio } from './game/SpatialAudio.ts';
import { ViewModel } from './game/ViewModel.ts';
import { discoverLanServers, rememberLanHost } from './network/LanScanner.ts';
import { NetClient } from './network/NetClient.ts';

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const [connected, setConnected] = useState(false);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomSettings | null>(null);
  const [lanUrls, setLanUrls] = useState<string[]>([`http://${window.location.host}`]);
  const [discoveredServers, setDiscoveredServers] = useState<DiscoveredLanServer[]>([]);
  const [scanningLan, setScanningLan] = useState(false);
  const [inMatch, setInMatch] = useState(false);
  const [showLobby, setShowLobby] = useState(true);
  const [contextLost, setContextLost] = useState(false);

  const [nickname, setNickname] = useState('Operador_01');
  const [serverHost, setServerHost] = useState(window.location.host);
  const [botCount, setBotCount] = useState(4);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>('normal');
  const [sensitivity, setSensitivity] = useState(1.0);
  const [quality, setQuality] = useState<QualityPreset>('high');

  const [localEntity, setLocalEntity] = useState<EntityState | undefined>(undefined);
  const [allEntities, setAllEntities] = useState<EntityState[]>([]);
  const [pingMs, setPingMs] = useState(0);
  const [crosshairGap, setCrosshairGap] = useState(8);
  const [adsActive, setAdsActive] = useState(false);
  const [hitmarkerActive, setHitmarkerActive] = useState(false);
  const [hitmarkerCrit, setHitmarkerCrit] = useState(false);
  const [hitmarkerKill, setHitmarkerKill] = useState(false);
  const [damageFlash, setDamageFlash] = useState(false);
  const [damageDirDeg, setDamageDirDeg] = useState<number | null>(null);
  const [killBannerText, setKillBannerText] = useState('');
  const [ammoPickupText, setAmmoPickupText] = useState('');
  const [killfeed, setKillfeed] = useState<KillFeedItem[]>([]);
  const [scoreboardPinned, setScoreboardPinned] = useState(false);
  const [tabHeld, setTabHeld] = useState(false);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [lastKillerName, setLastKillerName] = useState('');

  const rendererRef = useRef<GameRenderer | null>(null);
  const controlsRef = useRef<PointerLockControls | null>(null);
  const netRef = useRef<NetClient | null>(null);
  const audioRef = useRef<SpatialAudio | null>(null);
  const viewModelRef = useRef<ViewModel | null>(null);
  const effectsRef = useRef<EffectsManager | null>(null);
  const inMatchRef = useRef(false);
  const showLobbyRef = useRef(true);
  const connectedRef = useRef(false);
  const sensRef = useRef(1.0);
  const pendingStartAfterJoinRef = useRef(false);
  const botConfigRef = useRef({ count: 4, difficulty: 'normal' as BotDifficulty });
  const spawnOrientationSetRef = useRef(false);

  const inputSeqRef = useRef(0);
  const fireCooldownRef = useRef(0);
  const recoilAccumRef = useRef(0);
  const recoilPitchRef = useRef(0);
  const recoilYawRef = useRef(0);
  const localWeaponRef = useRef<WeaponId>('rifle');
  const localEquipTimerRef = useRef(0);
  const triggerHeldRef = useRef(false);
  const semiFireConsumedRef = useRef(false);
  const adsHeldRef = useRef(false);
  const hitmarkerTimerRef = useRef(0);
  const damageTimerRef = useRef(0);
  const damageDirTimerRef = useRef(0);
  const killBannerTimerRef = useRef(0);
  const ammoPickupTimerRef = useRef(0);
  const fireSprintSuppressRef = useRef(0);
  const localReloadRef = useRef<{
    active: boolean;
    elapsed: number;
    duration: number;
    weapon: WeaponId;
  }>({ active: false, elapsed: 0, duration: 1.55, weapon: 'rifle' });

  useEffect(() => {
    inMatchRef.current = inMatch;
  }, [inMatch]);

  useEffect(() => {
    showLobbyRef.current = showLobby;
  }, [showLobby]);

  useEffect(() => {
    connectedRef.current = connected;
  }, [connected]);

  useEffect(() => {
    sensRef.current = sensitivity;
    if (controlsRef.current) {
      controlsRef.current.pointerSpeed = sensitivity;
    }
  }, [sensitivity]);

  useEffect(() => {
    botConfigRef.current = { count: botCount, difficulty: botDifficulty };
  }, [botCount, botDifficulty]);

  useEffect(() => {
    if (rendererRef.current) {
      rendererRef.current.setQuality(quality);
    }
  }, [quality]);

  const scanLan = useCallback(async (activeSweep: boolean) => {
    setScanningLan(true);
    try {
      const servers = await discoverLanServers(activeSweep);
      setDiscoveredServers(servers);
      if (servers.length > 0 && !connectedRef.current) {
        const preferred = servers.find((s) => !s.isCurrentServer) ?? servers[0];
        setServerHost((prev) => {
          if (servers.some((s) => s.connectHost === prev)) return prev;
          return preferred ? preferred.connectHost : prev;
        });
      }
    } finally {
      setScanningLan(false);
    }
  }, []);

  useEffect(() => {
    fetch('/api/room-info')
      .then((r) => r.json())
      .then((info: RoomSettings) => {
        if (info.serverLanUrls?.length) {
          setLanUrls(info.serverLanUrls);
        }
      })
      .catch(() => {
        // Fallback already populated
      });
  }, []);

  useEffect(() => {
    if (showLobby) {
      void scanLan(false);
    }
  }, [showLobby, scanLan]);

  const requestLockSafe = useCallback(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;
    mountEl.focus();
    window.focus();
    try {
      const maybePromise = mountEl.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {});
      }
    } catch {
      // Fallback drag/key camera control handles sandboxed iframes
    }
  }, []);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const gameRenderer = new GameRenderer(mountEl, (lost) => setContextLost(lost));
    rendererRef.current = gameRenderer;
    if (gameRenderer.isSoftwareGl) {
      setQuality('low');
    }

    buildIndustrialArena(gameRenderer.scene, gameRenderer.getMaxAnisotropy());
    const ammoPickups = new AmmoPickupManager(gameRenderer.scene);
    const effects = new EffectsManager(gameRenderer.scene);
    effectsRef.current = effects;
    const viewModel = new ViewModel(gameRenderer.camera);
    viewModelRef.current = viewModel;
    const audio = new SpatialAudio();
    audioRef.current = audio;

    gameRenderer.precompile();

    const controls = new PointerLockControls(gameRenderer.camera, mountEl);
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI - 0.12;
    controls.pointerSpeed = sensRef.current;
    controlsRef.current = controls;

    const remoteAvatars = new Map<string, RemoteAvatar>();
    const remoteReloading = new Set<string>();
    const keys = new Set<string>();
    let footstepTimer = 0;
    let sprintStridePhase = 0;
    let wasLocalAlive = true;
    let wasGrounded = true;
    let lastAirVelY = 0;
    let landCameraDip = 0;
    let visualEyeOffset: number = PHYSICS.STAND_EYE_HEIGHT;
    let localDeathTime = 0;
    let localDeathRoll = 1;
    let localDeathStartY = 1.62;
    let localDeathStartYaw = 0;
    let localDeathStartPitch = 0;
    let dragLookActive = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let lastDragX = 0;
    let lastDragY = 0;
    let dragMovedDist = 0;

    const net = new NetClient({
      onWelcome: (id, r) => {
        setConnected(true);
        setPlayerId(id);
        setRoom(r);
        spawnOrientationSetRef.current = false;
        if (pendingStartAfterJoinRef.current) {
          pendingStartAfterJoinRef.current = false;
          net.send({
            type: 'bot_config',
            botConfig: botConfigRef.current,
            startMatch: true
          });
          setInMatch(true);
          setShowLobby(false);
          requestAnimationFrame(() => requestLockSafe());
        } else if (r.phase === 'playing') {
          setInMatch(true);
          setShowLobby(false);
          requestAnimationFrame(() => requestLockSafe());
        }
      },
      onStateSync: (r) => {
        setRoom(r);
        if (r.phase === 'playing' && !inMatchRef.current && !showLobbyRef.current) {
          setInMatch(true);
        }
      },
      onAmmoPickupEvent: (ev) => {
        if (ev.playerId === net.playerId) {
          audio.playAmmoPickup();
          ammoPickupTimerRef.current = 2.0;
          setAmmoPickupText(
            `+${ev.rifleAdded} M41 · +${ev.pistolAdded} P9`
          );
        }
      },
      onShootEvent: (ev) => {
        if (ev.shooterId !== net.playerId) {
          effects.spawnMuzzleFlash(ev.origin);
          effects.spawnTracer(ev.origin, ev.endPoint);
          audio.playGunshot(ev.weaponId, ev.origin);
        }
        if (ev.hitSurface && ev.hitNormal) {
          effects.spawnImpact(ev.endPoint, ev.hitNormal, ev.hitSurface);
          audio.playImpact(ev.hitSurface, ev.endPoint);
        }
      },
      onHitEvent: (ev) => {
        effects.spawnImpact(ev.hitPoint, { x: 0, y: 1, z: 0 }, 'flesh');
        audio.playImpact('flesh', ev.hitPoint);
        remoteAvatars.get(ev.victimId)?.triggerHitFlinch(ev.zone);
        if (ev.attackerId === net.playerId) {
          hitmarkerTimerRef.current = 0.17;
          setHitmarkerActive(true);
          setHitmarkerCrit(ev.zone === 'head');
          setHitmarkerKill(false);
          audio.playHitConfirm(ev.zone === 'head');
        }
        if (ev.victimId === net.playerId) {
          damageTimerRef.current = 0.28;
          setDamageFlash(true);
          viewModel.triggerDamageFlinch();
          recoilPitchRef.current += 0.011;
          recoilYawRef.current += (Math.random() - 0.5) * 0.014;

          const attacker = net.getAllEntities().find((e) => e.id === ev.attackerId);
          if (attacker) {
            _euler.setFromQuaternion(gameRenderer.camera.quaternion);
            const dx = attacker.pos.x - net.localPhysics.pos.x;
            const dz = attacker.pos.z - net.localPhysics.pos.z;
            const fDot = -Math.sin(_euler.y) * dx - Math.cos(_euler.y) * dz;
            const rDot = Math.cos(_euler.y) * dx - Math.sin(_euler.y) * dz;
            const deg = (Math.atan2(rDot, fDot) * 180) / Math.PI;
            setDamageDirDeg(deg);
            damageDirTimerRef.current = 0.85;
          }
          audio.playDamageTaken();
        }
      },
      onKillEvent: (ev) => {
        const uid = `${ev.timestamp}_${Math.random().toString(36).slice(2, 7)}`;
        setKillfeed((prev) => [{ ...ev, uid }, ...prev].slice(0, 5));
        window.setTimeout(() => {
          setKillfeed((prev) => prev.filter((item) => item.uid !== uid));
        }, 5500);

        const victim =
          ev.victimId === net.playerId
            ? undefined
            : net.getAllEntities().find((e) => e.id === ev.victimId);
        audio.playDeath(victim?.pos);

        if (ev.killerId === net.playerId) {
          audio.playKillConfirm();
          hitmarkerTimerRef.current = 0.25;
          setHitmarkerActive(true);
          setHitmarkerCrit(true);
          setHitmarkerKill(true);
          killBannerTimerRef.current = 1.45;
          setKillBannerText(ev.headshot ? '+150 BAJA CRÍTICA' : '+100 BAJA');
        }
        if (ev.victimId === net.playerId) {
          setLastKillerName(ev.killerName);
          spawnOrientationSetRef.current = false;
          if (document.pointerLockElement) {
            document.exitPointerLock();
          }
        }
      },
      onDisconnect: () => {
        setConnected(false);
        setPlayerId(null);
        setInMatch(false);
        setShowLobby(true);
        spawnOrientationSetRef.current = false;
        if (document.pointerLockElement) {
          document.exitPointerLock();
        }
      }
    });
    netRef.current = net;

    const attemptLocalShoot = () => {
      const local = net.getLocalEntity();
      if (
        !local ||
        !local.alive ||
        local.reloading ||
        localEquipTimerRef.current > 0 ||
        fireCooldownRef.current > 0
      ) {
        return;
      }

      const wid = localWeaponRef.current;
      const spec = WEAPONS[wid];
      if (!spec.automatic && semiFireConsumedRef.current) return;
      if (local.weapons[wid].mag <= 0) {
        if (!local.reloading && local.weapons[wid].reserve > 0) {
          net.send({ type: 'reload' });
          audio.playReload(wid);
          localReloadRef.current = {
            active: true,
            elapsed: 0,
            duration: WEAPONS[wid].reloadTime,
            weapon: wid
          };
        } else {
          audio.playDryFire();
        }
        fireCooldownRef.current = 0.3;
        return;
      }

      semiFireConsumedRef.current = true;
      fireCooldownRef.current = spec.fireInterval;

      const horizSpeed = Math.hypot(net.localPhysics.vel.x, net.localPhysics.vel.z);
      const moveFactor = clamp(horizSpeed / PHYSICS.SPRINT_SPEED, 0, 1);
      let spread = spec.baseSpread * (1 + moveFactor * spec.moveSpreadMultiplier);
      if (!net.localPhysics.grounded) spread *= 2.0;
      if (adsHeldRef.current) spread *= spec.adsSpreadMultiplier;
      spread += recoilAccumRef.current * 0.14;

      _euler.setFromQuaternion(gameRenderer.camera.quaternion);
      const yaw = _euler.y + (Math.random() * 2 - 1) * spread;
      const pitch = clamp(_euler.x + (Math.random() * 2 - 1) * spread, -1.48, 1.48);

      const eye = getEyePosition(net.localPhysics.pos, net.localPhysics.crouching);
      const dir = getLookDirection(yaw, pitch);

      inputSeqRef.current += 1;
      net.sendShoot(wid, eye, dir, adsHeldRef.current, inputSeqRef.current);

      audio.playGunshot(wid);
      viewModel.triggerFire();
      fireSprintSuppressRef.current = 0.42;
      const muzzlePos = viewModel.getWorldMuzzlePosition();
      const isAds = adsHeldRef.current;
      effects.spawnMuzzleFlash(muzzlePos, isAds);
      const tracerStart = isAds
        ? {
            x: eye.x + dir.x * 2.4,
            y: eye.y + dir.y * 2.4 - 0.03,
            z: eye.z + dir.z * 2.4
          }
        : muzzlePos;
      effects.spawnTracer(
        tracerStart,
        {
          x: eye.x + dir.x * 55,
          y: eye.y + dir.y * 55,
          z: eye.z + dir.z * 55
        },
        isAds
      );

      recoilAccumRef.current = Math.min(0.18, recoilAccumRef.current + spec.recoilPitch);
      recoilPitchRef.current += spec.recoilPitch;
      recoilYawRef.current += (Math.random() * 2 - 1) * spec.recoilYaw;
    };

    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === mountEl;
      setPointerLocked(locked);
      if (!locked) {
        triggerHeldRef.current = false;
        adsHeldRef.current = false;
        setAdsActive(false);
      }
    };

    const onPointerLockError = () => {
      setPointerLocked(false);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (!inMatchRef.current || showLobbyRef.current) return;
      audio.unlock();
      mountEl.focus();

      const local = net.getLocalEntity();
      if (!local?.alive) return;

      const target = e.target as HTMLElement;
      if (target.closest('button')) return;

      if (document.pointerLockElement !== mountEl) {
        requestLockSafe();
        if (e.button === 0) {
          dragLookActive = true;
          dragStartX = e.clientX;
          dragStartY = e.clientY;
          lastDragX = e.clientX;
          lastDragY = e.clientY;
          dragMovedDist = 0;
        } else if (e.button === 2) {
          adsHeldRef.current = true;
          setAdsActive(true);
        }
        return;
      }

      if (e.button === 0) {
        triggerHeldRef.current = true;
        semiFireConsumedRef.current = false;
      } else if (e.button === 2) {
        adsHeldRef.current = true;
        setAdsActive(true);
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (
        inMatchRef.current &&
        !showLobbyRef.current &&
        dragLookActive &&
        document.pointerLockElement !== mountEl
      ) {
        const dx = e.clientX - lastDragX;
        const dy = e.clientY - lastDragY;
        lastDragX = e.clientX;
        lastDragY = e.clientY;
        dragMovedDist += Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);

        _euler.setFromQuaternion(gameRenderer.camera.quaternion);
        _euler.y -= dx * 0.004 * sensRef.current;
        _euler.x = clamp(_euler.x - dy * 0.004 * sensRef.current, -1.45, 1.45);
        gameRenderer.camera.quaternion.setFromEuler(_euler);
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        if (
          dragLookActive &&
          document.pointerLockElement !== mountEl &&
          dragMovedDist < 8 &&
          inMatchRef.current &&
          !showLobbyRef.current
        ) {
          semiFireConsumedRef.current = false;
          attemptLocalShoot();
        }
        dragLookActive = false;
        triggerHeldRef.current = false;
        semiFireConsumedRef.current = false;
      } else if (e.button === 2) {
        adsHeldRef.current = false;
        setAdsActive(false);
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (inMatchRef.current && !showLobbyRef.current) {
        e.preventDefault();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (showLobbyRef.current && document.activeElement?.tagName === 'INPUT') {
        return;
      }
      keys.add(e.code);

      if (e.code === 'Tab' && inMatchRef.current) {
        e.preventDefault();
        setTabHeld(true);
      }
      if (!inMatchRef.current || showLobbyRef.current) return;

      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      if (e.code === 'Escape') {
        if (document.pointerLockElement) {
          document.exitPointerLock();
        }
        setShowLobby(true);
        return;
      }

      if (e.code === 'KeyF') {
        triggerHeldRef.current = true;
        semiFireConsumedRef.current = false;
      } else if (e.code === 'KeyR') {
        const local = net.getLocalEntity();
        const wid = localWeaponRef.current;
        if (
          local &&
          local.alive &&
          !local.reloading &&
          !localReloadRef.current.active &&
          local.weapons[wid].mag < WEAPONS[wid].magSize &&
          local.weapons[wid].reserve > 0
        ) {
          net.send({ type: 'reload' });
          audio.playReload(wid);
          localReloadRef.current = {
            active: true,
            elapsed: 0,
            duration: WEAPONS[wid].reloadTime,
            weapon: wid
          };
        }
      } else if (e.code === 'Digit1' && localWeaponRef.current !== 'rifle') {
        localWeaponRef.current = 'rifle';
        localEquipTimerRef.current = WEAPONS.rifle.equipTime;
        localReloadRef.current.active = false;
        audio.playEquip('rifle');
        net.send({ type: 'weapon_switch', weaponId: 'rifle' });
      } else if (e.code === 'Digit2' && localWeaponRef.current !== 'pistol') {
        localWeaponRef.current = 'pistol';
        localEquipTimerRef.current = WEAPONS.pistol.equipTime;
        localReloadRef.current.active = false;
        audio.playEquip('pistol');
        net.send({ type: 'weapon_switch', weaponId: 'pistol' });
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
      if (e.code === 'Tab') {
        setTabHeld(false);
      }
      if (e.code === 'KeyF') {
        triggerHeldRef.current = false;
        semiFireConsumedRef.current = false;
      }
    };

    const onWindowBlur = () => {
      keys.clear();
      triggerHeldRef.current = false;
      adsHeldRef.current = false;
      dragLookActive = false;
      setAdsActive(false);
    };

    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    document.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    let prevTime = performance.now();
    let physicsAcc = 0;
    let hudSyncAcc = 0;
    let lobbyOrbitAngle = 0;
    const FIXED_DT = 1 / 60;
    const scheduleRef = { id: 0 };
    let unmounted = false;

    const tick = () => {
      if (unmounted) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      effects.update(dt);
      ammoPickups.update(dt, net.getAmmoPickups());
      audio.updateListener(gameRenderer.camera);

      if (hitmarkerTimerRef.current > 0) {
        hitmarkerTimerRef.current -= dt;
        if (hitmarkerTimerRef.current <= 0) {
          setHitmarkerActive(false);
          setHitmarkerKill(false);
        }
      }
      if (damageTimerRef.current > 0) {
        damageTimerRef.current -= dt;
        if (damageTimerRef.current <= 0) setDamageFlash(false);
      }
      if (damageDirTimerRef.current > 0) {
        damageDirTimerRef.current -= dt;
        if (damageDirTimerRef.current <= 0) setDamageDirDeg(null);
      }
      if (killBannerTimerRef.current > 0) {
        killBannerTimerRef.current -= dt;
        if (killBannerTimerRef.current <= 0) setKillBannerText('');
      }
      if (ammoPickupTimerRef.current > 0) {
        ammoPickupTimerRef.current -= dt;
        if (ammoPickupTimerRef.current <= 0) setAmmoPickupText('');
      }

      if (!inMatchRef.current || showLobbyRef.current) {
        lobbyOrbitAngle += dt * 0.14;
        gameRenderer.camera.position.set(
          Math.cos(lobbyOrbitAngle) * 16.5,
          5.8,
          Math.sin(lobbyOrbitAngle) * 16.5
        );
        gameRenderer.camera.lookAt(0, 1.8, 0);
      } else {
        if (fireCooldownRef.current > 0) {
          fireCooldownRef.current = Math.max(0, fireCooldownRef.current - dt);
        }
        if (localEquipTimerRef.current > 0) {
          localEquipTimerRef.current = Math.max(0, localEquipTimerRef.current - dt);
        }
        if (fireSprintSuppressRef.current > 0) {
          fireSprintSuppressRef.current = Math.max(0, fireSprintSuppressRef.current - dt);
        }

        if (recoilPitchRef.current > 0.0001 || Math.abs(recoilYawRef.current) > 0.0001) {
          _euler.setFromQuaternion(gameRenderer.camera.quaternion);
          const recoverP = recoilPitchRef.current * Math.min(1, dt * 10);
          const recoverY = recoilYawRef.current * Math.min(1, dt * 10);
          _euler.x = clamp(_euler.x + recoverP * 0.25, -1.45, 1.45);
          _euler.y += recoverY * 0.25;
          gameRenderer.camera.quaternion.setFromEuler(_euler);
          recoilPitchRef.current -= recoverP;
          recoilYawRef.current -= recoverY;
        }
        recoilAccumRef.current = Math.max(0, recoilAccumRef.current - dt * 0.11);

        const local = net.getLocalEntity();
        if (local) {
          localWeaponRef.current = local.activeWeapon;
        }

        if (local?.alive) {
          if (!wasLocalAlive) {
            wasLocalAlive = true;
            viewModel.setVisible(true);
          }

          // Initialize camera facing arena center on first spawn/respawn
          if (!spawnOrientationSetRef.current) {
            spawnOrientationSetRef.current = true;
            const spawnYaw = Math.atan2(net.localPhysics.pos.x, net.localPhysics.pos.z);
            _euler.set(0, spawnYaw, 0, 'YXZ');
            gameRenderer.camera.quaternion.setFromEuler(_euler);
          }

          // Optional Q/E keyboard yaw turning when pointer lock is unavailable
          const keyTurn = (keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyE') ? 1 : 0);
          if (keyTurn !== 0) {
            _euler.setFromQuaternion(gameRenderer.camera.quaternion);
            _euler.y += keyTurn * 2.2 * sensRef.current * dt;
            gameRenderer.camera.quaternion.setFromEuler(_euler);
          }

          const forward =
            (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
            (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
          const strafe =
            (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
            (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
          const jump = keys.has('Space');
          const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
          const crouch = keys.has('KeyC') || keys.has('ControlLeft');
          const firingRecently = triggerHeldRef.current || fireSprintSuppressRef.current > 0;

          _euler.setFromQuaternion(gameRenderer.camera.quaternion);

          physicsAcc += dt;
          while (physicsAcc >= FIXED_DT) {
            inputSeqRef.current += 1;
            net.predictAndSendInput({
              seq: inputSeqRef.current,
              dt: FIXED_DT,
              forward,
              strafe,
              yaw: _euler.y,
              pitch: _euler.x,
              jump,
              sprint: sprint && !firingRecently,
              crouch,
              ads: adsHeldRef.current,
              fire: triggerHeldRef.current
            });
            physicsAcc -= FIXED_DT;
          }

          if (triggerHeldRef.current) {
            attemptLocalShoot();
          }

          if (!net.localPhysics.grounded) {
            lastAirVelY = net.localPhysics.vel.y;
          } else if (!wasGrounded && lastAirVelY < -3.0) {
            const impact = clamp((-lastAirVelY - 3.0) / 10.0, 0.16, 1.0);
            landCameraDip = impact * 0.11;
            viewModel.triggerLand(impact);
            audio.playFootstep(undefined, impact > 0.45);
            lastAirVelY = 0;
          }
          wasGrounded = net.localPhysics.grounded;
          landCameraDip = THREE.MathUtils.damp(landCameraDip, 0, 14, dt);

          const targetEyeOffset = net.localPhysics.crouching
            ? PHYSICS.CROUCH_EYE_HEIGHT
            : PHYSICS.STAND_EYE_HEIGHT;
          visualEyeOffset = THREE.MathUtils.damp(visualEyeOffset, targetEyeOffset, 18, dt);

          const horizSpeed = Math.hypot(net.localPhysics.vel.x, net.localPhysics.vel.z);

          if (net.localPhysics.grounded && horizSpeed > 1.2) {
            sprintStridePhase += dt * (net.localPhysics.sprinting ? 10.1 : 5.2);
            footstepTimer -= dt;
            if (footstepTimer <= 0) {
              audio.playFootstep(undefined, net.localPhysics.sprinting);
              footstepTimer = net.localPhysics.sprinting ? 0.31 : 0.45;
            }
          }
          const strideBobY =
            net.localPhysics.grounded &&
            net.localPhysics.sprinting &&
            !adsHeldRef.current &&
            !firingRecently
              ? Math.abs(Math.sin(sprintStridePhase)) * 0.032 * Math.min(1, horizSpeed / 16)
              : 0;
          gameRenderer.camera.position.set(
            net.localPhysics.pos.x,
            net.localPhysics.pos.y + visualEyeOffset + strideBobY - landCameraDip,
            net.localPhysics.pos.z
          );

          // Smooth 60+ FPS local reload interpolation synced with server state
          const rState = localReloadRef.current;
          if (local.reloading && !rState.active) {
            rState.active = true;
            rState.weapon = local.activeWeapon;
            rState.duration = WEAPONS[local.activeWeapon].reloadTime;
            rState.elapsed = local.reloadProgress * rState.duration;
          }
          if (rState.active) {
            rState.elapsed += dt;
            if (
              rState.weapon !== local.activeWeapon ||
              (!local.reloading && rState.elapsed > 0.25) ||
              rState.elapsed >= rState.duration + 0.15
            ) {
              rState.active = false;
            }
          }
          const smoothReloading = local.reloading || rState.active;
          const smoothReloadProgress = rState.active
            ? Math.min(1, rState.elapsed / rState.duration)
            : local.reloadProgress;

          viewModel.update(
            dt,
            gameRenderer.camera,
            localWeaponRef.current,
            adsHeldRef.current,
            net.localPhysics.sprinting && !firingRecently,
            horizSpeed,
            net.localPhysics.grounded,
            smoothReloading,
            smoothReloadProgress,
            localEquipTimerRef.current,
            firingRecently,
            strafe
          );

          hudSyncAcc += dt;
          if (hudSyncAcc >= 0.05) {
            hudSyncAcc = 0;
            const gap =
              (adsHeldRef.current ? 4 : 8) +
              (horizSpeed / PHYSICS.SPRINT_SPEED) * 14 +
              recoilAccumRef.current * 90;
            setCrosshairGap(gap);
            setLocalEntity({ ...local });
            setAllEntities(net.getAllEntities());
            setPingMs(net.pingMs);
          }
        } else {
          if (local && !local.alive) {
            if (wasLocalAlive) {
              wasLocalAlive = false;
              localReloadRef.current.active = false;
              localDeathTime = 0;
              localDeathRoll = Math.random() < 0.5 ? -1 : 1;
              localDeathStartY = gameRenderer.camera.position.y;
              _euler.setFromQuaternion(gameRenderer.camera.quaternion);
              localDeathStartYaw = _euler.y;
              localDeathStartPitch = _euler.x;
              viewModel.setVisible(false);
            }
            localDeathTime += dt;
            const t = Math.min(1, localDeathTime / 0.52);
            const fall =
              t < 0.85
                ? Math.pow(t / 0.85, 1.9)
                : 1 - Math.sin(((t - 0.85) / 0.15) * Math.PI) * 0.04;
            const floorEyeY = local.pos.y + 0.28;
            gameRenderer.camera.position.set(
              local.pos.x,
              localDeathStartY + (floorEyeY - localDeathStartY) * fall,
              local.pos.z
            );
            _euler.set(
              clamp(localDeathStartPitch + fall * 0.35, -1.2, 1.1),
              localDeathStartYaw + fall * localDeathRoll * 0.25,
              localDeathRoll * fall * 0.72,
              'YXZ'
            );
            gameRenderer.camera.quaternion.setFromEuler(_euler);

            if (Math.abs(gameRenderer.camera.fov - BASE_FOV) > 0.1) {
              gameRenderer.camera.fov = THREE.MathUtils.damp(
                gameRenderer.camera.fov,
                BASE_FOV,
                10,
                dt
              );
              gameRenderer.camera.updateProjectionMatrix();
            }
          }

          hudSyncAcc += dt;
          if (hudSyncAcc >= 0.08) {
            hudSyncAcc = 0;
            setLocalEntity(local ? { ...local } : undefined);
            setAllEntities(net.getAllEntities());
            setPingMs(net.pingMs);
          }
        }

        const remotes = net.getInterpolatedRemoteEntities();
        const activeIds = new Set<string>();
        for (const r of remotes) {
          activeIds.add(r.id);
          let avatar = remoteAvatars.get(r.id);
          if (!avatar) {
            avatar = new RemoteAvatar(r.isBot, remoteAvatars.size);
            remoteAvatars.set(r.id, avatar);
            gameRenderer.scene.add(avatar.group);
          }
          avatar.applyState(r, dt);
          if (r.reloading && !remoteReloading.has(r.id)) {
            audio.playReload(r.activeWeapon, r.pos);
          }
          if (r.reloading) remoteReloading.add(r.id);
          else remoteReloading.delete(r.id);
        }
        for (const [id, avatar] of remoteAvatars.entries()) {
          if (!activeIds.has(id)) {
            gameRenderer.scene.remove(avatar.group);
            remoteAvatars.delete(id);
          }
        }
      }

      gameRenderer.render();
      if (gameRenderer.isSoftwareGl) {
        gameRenderer.afterDraw(tick, scheduleRef);
      } else {
        scheduleRef.id = requestAnimationFrame(tick);
      }
    };

    if (gameRenderer.isSoftwareGl) {
      gameRenderer.afterDraw(tick, scheduleRef);
    } else {
      scheduleRef.id = requestAnimationFrame(tick);
    }

    return () => {
      unmounted = true;
      cancelAnimationFrame(scheduleRef.id);
      clearTimeout(scheduleRef.id);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      document.removeEventListener('pointerlockerror', onPointerLockError);
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      document.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      controls.dispose();
      net.disconnect();
      effects.dispose();
      gameRenderer.dispose();
      mountEl.innerHTML = '';
    };
  }, [requestLockSafe]);

  const handleConnect = useCallback(() => {
    audioRef.current?.unlock();
    rememberLanHost(serverHost);
    pendingStartAfterJoinRef.current = false;
    netRef.current?.connect(serverHost, nickname, {
      count: botCount,
      difficulty: botDifficulty
    });
  }, [serverHost, nickname, botCount, botDifficulty]);

  const handleStartMatch = useCallback(() => {
    audioRef.current?.unlock();
    spawnOrientationSetRef.current = false;
    netRef.current?.send({
      type: 'bot_config',
      botConfig: { count: botCount, difficulty: botDifficulty },
      startMatch: true
    });
    setInMatch(true);
    setShowLobby(false);
    requestAnimationFrame(() => requestLockSafe());
  }, [botCount, botDifficulty, requestLockSafe]);

  const handleQuickPlay = useCallback(() => {
    audioRef.current?.unlock();
    rememberLanHost(serverHost);
    spawnOrientationSetRef.current = false;
    pendingStartAfterJoinRef.current = true;
    netRef.current?.connect(serverHost, nickname, {
      count: botCount,
      difficulty: botDifficulty
    });
  }, [serverHost, nickname, botCount, botDifficulty]);

  const handleSelectLanServer = useCallback(
    (srv: DiscoveredLanServer, autoConnect?: boolean) => {
      setServerHost(srv.connectHost);
      rememberLanHost(srv.connectHost);
      if (autoConnect) {
        audioRef.current?.unlock();
        spawnOrientationSetRef.current = false;
        pendingStartAfterJoinRef.current = true;
        netRef.current?.connect(srv.connectHost, nickname, {
          count: botCount,
          difficulty: botDifficulty
        });
      }
    },
    [nickname, botCount, botDifficulty]
  );

  const handleRespawnClick = useCallback(() => {
    spawnOrientationSetRef.current = false;
    netRef.current?.send({ type: 'respawn_request' });
  }, []);

  const handleSwitchWeapon = useCallback((weaponId: WeaponId) => {
    localWeaponRef.current = weaponId;
    localEquipTimerRef.current = WEAPONS[weaponId].equipTime;
    localReloadRef.current.active = false;
    audioRef.current?.playEquip(weaponId);
    netRef.current?.send({ type: 'weapon_switch', weaponId });
  }, []);

  const handleOpenLobby = useCallback(() => {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    setShowLobby(true);
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090d12]">
      <div ref={canvasMountRef} tabIndex={0} className="fixed inset-0 z-0 outline-none" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090d12]/90 text-sm text-slate-300">
          Restaurando contexto gráfico WebGL...
        </div>
      )}

      {showLobby && (
        <LobbyModal
          connected={connected}
          playerId={playerId}
          room={room}
          lanUrls={lanUrls}
          discoveredServers={discoveredServers}
          scanningLan={scanningLan}
          onScanLan={() => void scanLan(true)}
          onSelectLanServer={handleSelectLanServer}
          nickname={nickname}
          setNickname={setNickname}
          serverHost={serverHost}
          setServerHost={setServerHost}
          botCount={botCount}
          setBotCount={setBotCount}
          botDifficulty={botDifficulty}
          setBotDifficulty={setBotDifficulty}
          sensitivity={sensitivity}
          setSensitivity={setSensitivity}
          quality={quality}
          setQuality={setQuality}
          onConnect={handleConnect}
          onStartMatch={handleStartMatch}
          onQuickPlay={handleQuickPlay}
        />
      )}

      {inMatch && !showLobby && (
        <GameHUD
          localEntity={localEntity}
          allEntities={allEntities}
          pingMs={pingMs}
          crosshairGapPx={crosshairGap}
          ads={adsActive}
          hitmarkerActive={hitmarkerActive}
          hitmarkerCrit={hitmarkerCrit}
          hitmarkerKill={hitmarkerKill}
          damageFlash={damageFlash}
          damageDirDeg={damageDirDeg}
          killBannerText={killBannerText}
          ammoPickupText={ammoPickupText}
          killfeed={killfeed}
          scoreboardOpen={tabHeld || scoreboardPinned}
          onToggleScoreboard={() => setScoreboardPinned((p) => !p)}
          onOpenLobby={handleOpenLobby}
          onRespawnClick={handleRespawnClick}
          onSwitchWeapon={handleSwitchWeapon}
          pointerLocked={pointerLocked}
          lastKillerName={lastKillerName}
        />
      )}
    </div>
  );
}
