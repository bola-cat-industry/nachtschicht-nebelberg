import {
  ROOMS,
  ROOM_MAP,
  DOORWAYS,
  HIDING_SPOTS,
  getRoomCenter,
  getRoomAt,
  findPath,
  hasLineOfSight,
  getFloorFromY,
  getFloorY,
} from '../shared/mapData.js';
import {
  ENTITY_META,
  ENEMY_DMG_MUL,
  ENEMY_HP_MUL,
  ENEMY_SPEED_MUL,
  ENEMY_WEAPONS,
  JESTER_MAX_TEMPO,
  JESTER_MIN_TEMPO,
} from '../shared/constants.js';
import { MSG } from '../shared/protocol.js';
import { hasFate } from './fates.js';

const SPAWN_ROOMS = ROOMS.filter(
  (r) => !r.id.startsWith('stair_') && !['lobby', 'security', 'eg_north_hall', 'pharmacy', 'secret_study', 'secret_passage', 'secret_crypt'].includes(r.id)
).map((r) => r.id);

const PATROL_ROOMS = ROOMS.filter(
  (r) => !['lobby', 'secret_study', 'secret_passage', 'secret_crypt'].includes(r.id)
).map((r) => r.id);

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export class EntityManager {
  constructor(room) {
    this.room = room;
    this.entities = [];
    this.noiseEvents = [];
    this.runnerSeq = 1;
  }

  emitNoise(x, y, z, radius, level = 1.0, sourceId = null) {
    this.noiseEvents.push({ x, y, z, radius, level, sourceId, ttl: 2.2 });
  }

  createEntity(id, type, spawnRoom) {
    const meta = ENTITY_META[type] || { code: 'TYPE-XX', title: type.toUpperCase(), hp: 120, boss: false };
    const pos = typeof spawnRoom === 'string' ? getRoomCenter(spawnRoom) : spawnRoom;
    return {
      id,
      type,
      code: meta.code,
      title: meta.title,
      boss: meta.boss,
      hp: Math.round(meta.hp * ENEMY_HP_MUL * this.hpMul()),
      maxHp: Math.round(meta.hp * ENEMY_HP_MUL * this.hpMul()),
      x: pos.x,
      y: pos.y,
      z: pos.z,
      yaw: 0,
      state: 'patrol', // patrol | hunt | frozen | stunned | dead
      targetPos: null,
      path: [],
      pathTimer: 0,
      stunTimer: 0,
      respawnTimer: 0,
      actionCooldown: 4 + Math.random() * 5,
      attackCooldown: 0,
      frozen: false,
      introduced: false,
      disguise: null, // { playerId, name, color, hat, role, revealed }
      speakingTimer: 0,
      recentHitVictimAt: 0,
      lastAttackerId: null,
      oilSlowTimer: 0,
      isRunner: type === 'kreischer',
      throwCooldown: 3 + Math.random() * 4,
      windupTimer: 0,
      // Springteufel
      tempo: JESTER_MIN_TEMPO,
      popped: false,
      popTimer: 0,
    };
  }

  syncForAct(act) {
    // Monsters start in a random room each match, never right next to the lobby.
    const ensure = (type) => {
      if (this.entities.some((e) => e.type === type)) return;
      this.entities.push(this.createEntity(`ent_${type}`, type, pick(SPAWN_ROOMS)));
    };

    if (act >= 1) {
      ensure('horcher', 'boiler');
      ensure('portier', 'corridor_og');
      ensure('doppelgaenger', 'morgue');
    }
    if (act >= 2) {
      ensure('puppe', 'attic_play');
      ensure('kreischer', 'dining');
    }
    if (act >= 3) {
      ensure('schlaechter', 'operating');
    }
    if (act >= 4) {
      ensure('direktor', 'ballroom');
    }

    // The Springteufel is rare: a first chance from act 2, a second from act 4.
    for (const [fromAct, flag, base] of [[2, 'jesterRoll2', 0.35], [4, 'jesterRoll4', 0.25]]) {
      if (act >= fromAct && !this[flag]) {
        this[flag] = true;
        const moon = this.room.spellState?.moon?.id;
        const chance = base + (moon === 'blood' ? 0.2 : 0) + (this.bigGroup ? 0.1 : 0);
        if (!this.entities.some((e) => e.type === 'jester') && Math.random() < chance) {
          this.entities.push(this.createEntity('ent_jester', 'jester', pick(['attic_play', 'ballroom', 'greenhouse', 'laundry', 'cemetery'])));
        }
      }
    }

    // Big groups (7+ players) get company: an extra Kreischer from the start
    // and a second Puppe from act 2, so ten people do not walk through the house.
    if (this.bigGroup) {
      const ensureExtra = (id, type, spawnRoom) => {
        if (this.entities.some((e) => e.id === id)) return;
        this.entities.push(this.createEntity(id, type, spawnRoom));
      };
      if (act >= 1) ensureExtra('ent_kreischer_big', 'kreischer', 'boiler');
      if (act >= 2) ensureExtra('ent_puppe_big', 'puppe', 'morgue');
    }
  }

  spawnRunnerNear(pos) {
    const activeRunners = this.entities.filter((e) => e.type === 'kreischer' && e.hp > 0);
    if (activeRunners.length >= (this.bigGroup ? 5 : 3)) return;
    const rm = pick(PATROL_ROOMS);
    const spawn = getRoomCenter(rm);
    const e = this.createEntity(`ent_runner_${this.runnerSeq++}`, 'kreischer', spawn);
    e.targetPos = { x: pos.x, y: pos.y, z: pos.z };
    e.state = 'hunt';
    this.entities.push(e);
  }

  stunNear(x, y, z, radius, duration = 4.5, filterFn = null) {
    let hit = 0;
    for (const e of this.entities) {
      if (e.hp <= 0) continue;
      const dist = Math.hypot(e.x - x, (e.y - y) * 1.3, e.z - z);
      if (dist <= radius && (!filterFn || filterFn(e))) {
        e.stunTimer = Math.max(e.stunTimer, duration);
        e.state = 'stunned';
        if (e.disguise && !e.disguise.revealed) {
          this.revealDoppelganger(e);
        }
        hit++;
      }
    }
    return hit;
  }

  lobbyIsSafe() {
    return !this.room.quests.unlockedFlags.finalSyncActive && !this.room.settings?.modifiers?.noSafeLobby;
  }

  hpMul() {
    const d = this.room.settings?.difficulty;
    return d === 'easy' ? 0.8 : d === 'nightmare' ? 1.3 : 1;
  }

  // Klon: looks and talks like a real player. It keeps a few steps ahead and
  // asks people to follow it. Whoever stays right behind it for 1.5 s gets hit
  // hard, then the clone vanishes.
  spawnClone(original) {
    if (this.entities.some((e) => e.type === 'klon' && e.hp > 0)) return null;
    this.entities = this.entities.filter((e) => !(e.type === 'klon' && e.hp <= 0));
    const far = PATROL_ROOMS.filter((id) => {
      const c = getRoomCenter(id);
      return [...this.room.players.values()].every((p) => Math.hypot(p.x - c.x, (p.y - c.y) * 2, p.z - c.z) > 22);
    });
    const e = this.createEntity(`ent_klon_${this.runnerSeq++}`, 'klon', pick(far.length ? far : PATROL_ROOMS));
    e.disguise = { playerId: original.id, name: original.name, color: original.color, hat: original.hat, role: original.role, revealed: false };
    e.followTimer = 0;
    e.speakTimer = 2;
    this.entities.push(e);
    return e;
  }

  updateClone(e, livingPlayers, doorsState, dt) {
    if (e.despawnTimer > 0) {
      e.despawnTimer -= dt;
      if (e.despawnTimer <= 0) {
        e.hp = 0;
        e.respawnTimer = 9999;
        e.despawn = true;
      }
      return 0;
    }
    const near = livingPlayers
      .map((p) => ({ p, d: Math.hypot(p.x - e.x, (p.y - e.y) * 1.6, p.z - e.z) }))
      .sort((a, b) => a.d - b.d)[0];
    e.state = 'patrol';
    if (!near || near.d > 26) {
      e.followTimer = 0;
      return 2.2;
    }

    e.speakTimer -= dt;
    if (e.speakTimer <= 0 && near.d < 18) {
      e.speakTimer = 5 + Math.random() * 3;
      this.room.cloneSpeak(e);
    }

    if (near.d < 3.0) {
      e.followTimer += dt;
      if (e.followTimer >= 1.5) {
        this.cloneStrike(e, near.p);
        return 0;
      }
    } else {
      e.followTimer = Math.max(0, e.followTimer - dt * 0.5);
    }

    // Keep a few steps ahead: walk away when someone comes close, wait otherwise.
    if (near.d < 7) {
      if (!e.leadTarget || Math.hypot(e.leadTarget.x - e.x, e.leadTarget.z - e.z) < 1.5) {
        const far = PATROL_ROOMS.map((id) => getRoomCenter(id)).filter((c) => Math.abs(c.y - e.y) < 1 && Math.hypot(c.x - near.p.x, c.z - near.p.z) > 14);
        e.leadTarget = far.length ? pick(far) : getRoomCenter(pick(PATROL_ROOMS));
        e.path = [];
      }
      e.targetPos = e.leadTarget;
      return 3.9;
    }
    e.yaw = Math.atan2(-(near.p.x - e.x), -(near.p.z - e.z));
    e.targetPos = { x: e.x, y: e.y, z: e.z };
    return 0;
  }

  cloneStrike(e, victim) {
    e.disguise.revealed = true;
    e.despawnTimer = 1.6;
    this.room.damagePlayer(victim, Math.round(70 * ENEMY_DMG_MUL), e);
    this.room.broadcastSound('jester_pop', e.x, e.y, e.z, 30);
    this.room.broadcastFeed(`Das war nicht ${e.disguise.name}! ${victim.name} ist einem Klon gefolgt.`, 'danger');
  }

  // Springteufel: crawls as a box while its tune speeds up, then pops out and hunts.
  updateJester(e, livingPlayers, doorsState, dt) {
    e._target = this.findDetectablePlayer(e, livingPlayers, e.popped ? 34 : 26, doorsState);
    if (e.popped) {
      e.popTimer -= dt;
      e.state = 'hunt';
      if (e.popTimer <= 0) {
        e.popped = false;
        e.tempo = JESTER_MIN_TEMPO;
        this.room.broadcastSound('jester_close', e.x, e.y, e.z, 30);
      }
      return e._target ? 6.0 : 4.2;
    }
    e.state = e._target ? 'hunt' : 'patrol';
    const near = e._target && Math.hypot(e._target.x - e.x, e._target.z - e.z) < 9;
    e.tempo += dt * (near ? 0.05 : 0.022);
    if (e.tempo >= JESTER_MAX_TEMPO) {
      e.tempo = JESTER_MAX_TEMPO;
      e.popped = true;
      e.popTimer = 16;
      e.attackCooldown = 0.6;
      this.room.broadcastSound('jester_pop', e.x, e.y, e.z, 48);
      this.emitNoise(e.x, e.y, e.z, 30, 1.8, null);
      this.room.broadcastFeed('POP! DER SPRINGTEUFEL IST AUS SEINER KISTE!', 'danger');
    }
    return e._target ? 1.9 : 1.3;
  }

  throwWeapon(e, weapon, livingPlayers) {
    if (!weapon || e.hp <= 0) return;
    const t = livingPlayers.find((p) => p.id === e.throwTargetId);
    if (!t) return;
    const dx = t.x - e.x;
    const dz = t.z - e.z;
    const len = Math.hypot(dx, dz) || 1;
    e.yaw = Math.atan2(-dx, -dz);
    this.room.projectiles.push({
      id: `proj_${this.room.projectileSeq++}`,
      kind: weapon.kind,
      label: weapon.label,
      ownerType: e.type,
      x: e.x + (dx / len) * 0.6,
      y: e.y + 1.35,
      z: e.z + (dz / len) * 0.6,
      vx: (dx / len) * weapon.speed,
      vz: (dz / len) * weapon.speed,
      ttl: weapon.range / weapon.speed + 0.4,
      dmg: Math.round(weapon.dmg * ENEMY_DMG_MUL),
    });
    this.room.broadcastSound('throw', e.x, e.y, e.z, 18);
  }

  revealDoppelganger(e) {
    if (!e.disguise || e.disguise.revealed) return;
    if (e.type === 'klon') {
      e.disguise.revealed = true;
      this.room.broadcastFeed(`Getroffen! Das war nur ein Klon von ${e.disguise.name}.`, 'good');
      return;
    }
    e.disguise.revealed = true;
    e.stunTimer = 0.7;
    this.room.broadcastSound('jumpscare', e.x, e.y, e.z, 22, { variant: 'mimic_reveal' });
    this.room.broadcastFeed(
      `WARNUNG: Das war gar nicht ${e.disguise.name}! DER VERSCHLINGER enttarnt sich!`,
      'danger'
    );
    for (const p of this.room.players.values()) {
      if (p.alive && Math.hypot(p.x - e.x, (p.y - e.y) * 1.4, p.z - e.z) < 12) {
        this.room.sendTo(p.id, MSG.SCARE_EVENT, { kind: 'mimic_reveal', label: e.disguise.name });
      }
    }
  }

  damageEntity(e, baseDmg, isHeadshot, attacker, opts = {}) {
    if (!e || e.hp <= 0) return { killed: false, dmg: 0 };
    const meta = ENTITY_META[e.type] || { hp: 140 };
    let mult = isHeadshot ? opts.headshotMult || 1.8 : 1.0;
    // The closed jester box is armoured, and hitting it makes the crank spin faster.
    if (e.type === 'jester' && !e.popped) {
      mult = 0.3;
      e.tempo = Math.min(JESTER_MAX_TEMPO, e.tempo + 0.12);
    }
    const dmg = Math.round(baseDmg * mult);
    e.hp = Math.max(0, e.hp - dmg);
    e.lastAttackerId = attacker?.id || null;

    if (e.disguise && !e.disguise.revealed) {
      this.revealDoppelganger(e);
    }

    if (opts.stunSec) {
      e.stunTimer = Math.max(e.stunTimer, opts.stunSec);
      e.state = 'stunned';
    } else if (opts.knockback || isHeadshot) {
      e.stunTimer = Math.max(e.stunTimer, 0.7);
    }

    if (attacker) {
      if (isHeadshot) attacker.stats.headshots = (attacker.stats.headshots || 0) + 1;
      this.room.awardScore(attacker, isHeadshot ? 100 : 30, isHeadshot);
    }

    // HOTD2 "KOLLEGE GERETTET!" rescue bonus if entity recently hit someone else
    if (
      attacker &&
      e.recentHitVictimAt > 0 &&
      Date.now() - e.recentHitVictimAt < 4500 &&
      (e.hp <= 0 || isHeadshot || opts.stunSec)
    ) {
      e.recentHitVictimAt = 0;
      attacker.coins += 35;
      attacker.stats.coinsEarned += 35;
      this.room.awardScore(attacker, 350, true);
      this.room.broadcast(MSG.EVENT_FEED, {
        text: `KOLLEGE GERETTET! ${attacker.name} rettet das Team! (+35 Trinkgeld / +350 Pkt)`,
        level: 'good',
      });
      this.room.broadcastSound('rescue_fanfare', e.x, e.y, e.z, 18);
    }

    if (e.hp <= 0) {
      e.state = 'dead';
      e.respawnTimer = e.isRunner || e.type === 'klon' ? 9999 : e.type === 'jester' ? 150 : e.boss ? 38 : 24;
      e.popped = false;
      e.tempo = JESTER_MIN_TEMPO;
      e.windupTimer = 0;
      this.room.broadcastSound('crate_smash', e.x, e.y, e.z, 16);
      if (attacker) {
        const reward = e.boss ? 45 : 20;
        attacker.coins += reward;
        attacker.stats.coinsEarned += reward;
        this.room.awardScore(attacker, e.boss ? 600 : 250, true);
        this.room.tryRescueCivilianByCombat(e, attacker);
      }

      // If Doppelgänger dies while carrying a friend's disguise, drop a free Defibrillator!
      if (e.type === 'doppelgaenger' && e.disguise) {
        this.room.spawnDroppedItem('defib', e.x, e.y, e.z);
        this.room.broadcastFeed(
          `Der Verschlinger wurde besiegt und hat einen Defibrillator fallen lassen!`,
          'good'
        );
        e.disguise = null;
      } else {
        this.room.broadcastFeed(`${e.title} vorerst zurückgedrängt!`, 'good');
      }

      // Always drop positive OR cursed Monster-Kill Loot!
      this.room.spawnMonsterKillLoot(e);

      if (e.isRunner || e.type === 'daemon') {
        this.entities = this.entities.filter((x) => x.id !== e.id);
      }
      return { killed: true, dmg };
    }

    return { killed: false, dmg };
  }

  spawnDaemonNear(pos) {
    const existing = this.entities.find((e) => e.type === 'daemon' && e.hp > 0);
    if (existing) return existing;
    const rm = pick(PATROL_ROOMS);
    const sp = getRoomCenter(rm);
    const d = this.createEntity(`ent_daemon_${this.runnerSeq++}`, 'daemon', sp);
    d.targetPos = { x: pos.x, y: pos.y, z: pos.z };
    d.state = 'hunt';
    this.entities.push(d);
    this.room.broadcast(MSG.BOSS_INTRO, {
      code: d.code,
      title: d.title,
      boss: true,
      weakpoint: 'HÖRNER / GLÜHENDES HERZ',
    });
    return d;
  }

  update(dt, players, doorsState, saltPatches, flares = [], oilPuddles = []) {
    for (let i = this.noiseEvents.length - 1; i >= 0; i--) {
      this.noiseEvents[i].ttl -= dt;
      if (this.noiseEvents[i].ttl <= 0) this.noiseEvents.splice(i, 1);
    }

    const livingPlayers = players.filter((p) => p.alive && !p.disconnected);

    for (const e of this.entities) {
      if (e.speakingTimer > 0) e.speakingTimer = Math.max(0, e.speakingTimer - dt);
      if (e.sayTimer > 0) e.sayTimer = Math.max(0, e.sayTimer - dt);
      if (e.oilSlowTimer > 0) e.oilSlowTimer = Math.max(0, e.oilSlowTimer - dt);
      if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      if (e.actionCooldown > 0) e.actionCooldown = Math.max(0, e.actionCooldown - dt);

      // Respawn banished entities in another wing
      if (e.hp <= 0) {
        e.respawnTimer -= dt;
        if (e.respawnTimer <= 0) {
          const rm = pick(PATROL_ROOMS);
          const sp = getRoomCenter(rm);
          e.x = sp.x;
          e.y = sp.y;
          e.z = sp.z;
          e.hp = e.maxHp;
          e.state = 'patrol';
          e.targetPos = null;
          e.path = [];
          e.disguise = null;
        }
        continue;
      }

      if (e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
        e.frozen = true;
        continue;
      }
      e.frozen = false;

      // Oil puddle slip check
      if (e.oilSlowTimer <= 0) {
        const hitOil = oilPuddles.find(
          (o) => Math.hypot(o.x - e.x, o.z - e.z) < 1.2 && Math.abs(o.y - e.y) < 1.5
        );
        if (hitOil) {
          e.oilSlowTimer = 3.5;
          this.room.broadcastSound('oil_slip', e.x, e.y, e.z, 12);
        }
      }

      // Active Flare blinds shadow entities nearby
      const hitFlare = flares.find(
        (f) => Math.hypot(f.x - e.x, f.z - e.z) < 3.6 && Math.abs(f.y - e.y) < 2.0
      );
      if (hitFlare && (e.type === 'portier' || e.type === 'direktor')) {
        e.stunTimer = 1.6;
        continue;
      }

      // Salt barrier check
      if (e.type === 'direktor' || e.type === 'doppelgaenger' || e.type === 'schlaechter') {
        const hitSalt = saltPatches.find(
          (s) => Math.hypot(s.x - e.x, s.z - e.z) < 1.35 && Math.abs(s.y - e.y) < 1.5
        );
        if (hitSalt) {
          e.stunTimer = 3.2;
          hitSalt.charges--;
          this.room.broadcastSound('salt_sizzle', e.x, e.y, e.z, 12);
          continue;
        }
      }

      // First-sight HOTD2 Boss / Type Intro trigger (never for a clone: the card would give it away)
      if (!e.introduced && e.type !== 'klon') {
        for (const p of livingPlayers) {
          if (!p.hidingSpotId && Math.hypot(p.x - e.x, (p.y - e.y) * 1.4, p.z - e.z) < 13 && hasLineOfSight(p, e, doorsState)) {
            e.introduced = true;
            const meta = ENTITY_META[e.type] || {};
            this.room.broadcast(MSG.BOSS_INTRO, {
              code: e.code,
              title: e.title,
              boss: e.boss,
              weakpoint: meta.weakpoint || 'KOPF',
            });
            break;
          }
        }
      }

      // 1) DER SCHATTEN-PORTIER: freezes if ANY visible living player looks at him
      if (e.type === 'portier') {
        let watched = false;
        for (const p of livingPlayers) {
          if (p.hidingSpotId) continue;
          const dx = e.x - p.x;
          const dz = e.z - p.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 18 && Math.abs(e.y - p.y) < 2.2) {
            const toEntYaw = Math.atan2(-dx, -dz);
            // Smallest angle between the two directions, without a loop.
            let diff = Math.abs(toEntYaw - p.yaw) % (Math.PI * 2);
            if (diff > Math.PI) diff = Math.PI * 2 - diff;
            if (diff < 0.72 && hasLineOfSight(p, e, doorsState)) {
              watched = true;
              break;
            }
          }
        }
        if (watched) {
          e.frozen = true;
          e.state = 'frozen';
          continue;
        }
      }

      // Choose target (respecting hiding spots!)
      let targetPlayer = null;
      let moveSpeed = 2.4;

      if (e.type === 'horcher') {
        let loudest = null;
        let bestScore = 0.25;
        for (const p of livingPlayers) {
          const dist = Math.hypot(p.x - e.x, (p.y - e.y) * 1.4, p.z - e.z);
          if (p.hidingSpotId && p.voiceLevel <= 0.32) continue;
          const noise = Math.max(p.voiceLevel * 1.5, p.sprinting ? (p.charId === 'reinigung' ? 0.25 : 0.85) : 0, p.talkingRadio ? 0.45 : 0);
          const score = noise * Math.max(0, 1 - dist / 24);
          if (score > bestScore) {
            bestScore = score;
            loudest = p;
          }
        }
        for (const n of this.noiseEvents) {
          const dist = Math.hypot(n.x - e.x, (n.y - e.y) * 1.4, n.z - e.z);
          if (dist < n.radius) {
            const score = n.level * (1 - dist / n.radius);
            if (score > bestScore) {
              bestScore = score;
              e.targetPos = { x: n.x, y: n.y, z: n.z };
              e.state = 'hunt';
            }
          }
        }
        if (loudest) {
          targetPlayer = loudest;
          e.state = 'hunt';
          moveSpeed = 4.6;
        } else {
          e.state = e.targetPos ? 'hunt' : 'patrol';
          moveSpeed = e.targetPos ? 3.8 : 2.1;
        }
      } else if (e.type === 'doppelgaenger') {
        targetPlayer = this.findDetectablePlayer(e, livingPlayers, 25, doorsState);
        if (e.disguise && !e.disguise.revealed) {
          moveSpeed = targetPlayer ? 3.85 : 2.7;
          e.state = 'hunt';
          if (targetPlayer && e.actionCooldown <= 0) {
            e.actionCooldown = 5.5 + Math.random() * 3.5;
            e.speakingTimer = 2.4;
            this.room.triggerDoppelgangerVoice(e, e.disguise.playerId, e.disguise.name);
          }
          if (targetPlayer && Math.hypot(targetPlayer.x - e.x, targetPlayer.z - e.z) < 2.3 && Math.abs(targetPlayer.y - e.y) < 1.5) {
            this.revealDoppelganger(e);
          }
        } else {
          e.state = targetPlayer ? 'hunt' : 'patrol';
          moveSpeed = targetPlayer ? 4.8 : 2.8;
          if (!e.disguise && targetPlayer && e.actionCooldown <= 0) {
            e.actionCooldown = 11 + Math.random() * 6;
            e.speakingTimer = 2.2;
            this.room.triggerVoiceMimic(e, targetPlayer);
          }
        }
      } else if (e.type === 'portier') {
        targetPlayer = this.findDetectablePlayer(e, livingPlayers, 20, doorsState);
        e.state = targetPlayer ? 'hunt' : 'patrol';
        moveSpeed = targetPlayer ? 5.6 : 3.2;
      } else if (e.type === 'puppe') {
        targetPlayer = this.findDetectablePlayer(e, livingPlayers, 16, doorsState);
        e.state = targetPlayer ? 'hunt' : 'patrol';
        moveSpeed = this.room.pinkNightmareTimer > 0 ? 5.4 : targetPlayer ? 4.4 : 3.1;
        if (e.actionCooldown <= 0) {
          e.actionCooldown = 9 + Math.random() * 7;
          this.slamNearbyDoor(e, doorsState);
        }
      } else if (e.type === 'daemon') {
        targetPlayer = this.findDetectablePlayer(e, livingPlayers, 28, doorsState);
        e.state = targetPlayer ? 'hunt' : 'patrol';
        moveSpeed = targetPlayer ? 4.4 : 3.0;
      } else if (e.type === 'kreischer') {
        targetPlayer = this.findDetectablePlayer(e, livingPlayers, 28, doorsState);
        e.state = 'hunt';
        moveSpeed = targetPlayer ? 5.3 : 4.2;
      } else if (e.type === 'schlaechter') {
        targetPlayer = this.findDetectablePlayer(e, livingPlayers, 20, doorsState);
        e.state = targetPlayer ? 'hunt' : 'patrol';
        moveSpeed = targetPlayer ? 3.45 : 2.2;
        if (e.actionCooldown <= 0) {
          e.actionCooldown = 20 + Math.random() * 12;
          const rm = getRoomAt(e.x, e.y, e.z);
          if (rm && rm.id !== 'lobby') {
            this.room.tripRoomPower(rm.id, 16);
          }
        }
      } else if (e.type === 'direktor') {
        targetPlayer = this.findDetectablePlayer(e, livingPlayers, 28, doorsState);
        e.state = targetPlayer ? 'hunt' : 'patrol';
        moveSpeed = this.room.quests.unlockedFlags.finalSyncActive ? 4.5 : 3.8;
      } else if (e.type === 'jester') {
        moveSpeed = this.updateJester(e, livingPlayers, doorsState, dt);
        targetPlayer = e._target;
      } else if (e.type === 'klon') {
        moveSpeed = this.updateClone(e, livingPlayers, doorsState, dt);
        if (e.despawn) continue;
      }

      moveSpeed *= ENEMY_SPEED_MUL;

      // Thrown weapons: stop, wind up for half a second, then throw.
      const weapon = ENEMY_WEAPONS[e.type];
      if (e.windupTimer > 0) {
        e.windupTimer -= dt;
        moveSpeed = 0;
        if (e.windupTimer <= 0) this.throwWeapon(e, weapon, livingPlayers);
      } else if (weapon && targetPlayer && !(e.disguise && !e.disguise.revealed)) {
        e.throwCooldown -= dt;
        if (e.throwCooldown <= 0) {
          const d = Math.hypot(targetPlayer.x - e.x, targetPlayer.z - e.z);
          const tRoom = getRoomAt(targetPlayer.x, targetPlayer.y, targetPlayer.z);
          const safeLobby = tRoom?.id === 'lobby' && this.lobbyIsSafe();
          if (
            d >= 4 &&
            d <= weapon.range &&
            Math.abs(targetPlayer.y - e.y) < 1.5 &&
            !targetPlayer.hidingSpotId &&
            !safeLobby &&
            hasLineOfSight(e, targetPlayer, doorsState)
          ) {
            e.windupTimer = 0.5;
            e.throwTargetId = targetPlayer.id;
            e.throwCooldown = weapon.cooldown[0] + Math.random() * (weapon.cooldown[1] - weapon.cooldown[0]);
          } else {
            e.throwCooldown = 0.6;
          }
        }
      }

      if (e.oilSlowTimer > 0) moveSpeed *= 0.48;

      // Durchsage (Rezeption): the monster walks to the announced room and ignores players on the way.
      if (e.lureTimer > 0) {
        e.lureTimer -= dt;
        targetPlayer = null;
        e.targetPos = e.lure;
        moveSpeed = Math.max(moveSpeed, 3.5);
      }

      if (targetPlayer) {
        e.targetPos = { x: targetPlayer.x, y: targetPlayer.y, z: targetPlayer.z };
      } else if (!e.targetPos) {
        const rm = pick(PATROL_ROOMS);
        e.targetPos = getRoomCenter(rm);
      }

      // Pathfind (respecting locked/breachable doors!)
      e.pathTimer -= dt;
      if (e.pathTimer <= 0 || e.path.length === 0) {
        e.pathTimer = targetPlayer ? 0.5 : 1.7;
        e.path = findPath(e, e.targetPos, doorsState);
      }

      if (e.path.length > 0) {
        const wp = e.path[0];
        const dx = wp.x - e.x;
        const dy = wp.y - e.y;
        const dz = wp.z - e.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.45 && Math.abs(dy) < 1.2) {
          e.path.shift();
          if (e.path.length === 0) e.targetPos = null;
        } else {
          const step = Math.min(dist, moveSpeed * dt);
          if (dist > 0.001) {
            e.x += (dx / dist) * step;
            e.z += (dz / dist) * step;
            e.yaw = Math.atan2(-dx, -dz);
          }
          const yDiff = wp.y - e.y;
          e.y += Math.sign(yDiff) * Math.min(Math.abs(yDiff), moveSpeed * 0.9 * dt);
        }
      }

      this.openBlockingDoor(e, doorsState);

      // Attack / Locker-Rip / Doppelgänger Devour check
      for (const p of livingPlayers) {
        const d = Math.hypot(p.x - e.x, (p.y - e.y) * 1.4, p.z - e.z);
        if (d < 1.45 && e.attackCooldown <= 0 && !(e.type === 'jester' && !e.popped) && e.type !== 'klon') {
          // Hidden players are safe unless spotted or loud!
          if (p.hidingSpotId && !p.spottedWhileHiding && p.voiceLevel <= 0.32) {
            continue;
          }

          const pRoom = getRoomAt(p.x, p.y, p.z);
          if (pRoom && pRoom.id === 'lobby' && this.lobbyIsSafe() && e.type !== 'puppe') {
            continue;
          }

          // Rip player out of locker!
          if (p.hidingSpotId) {
            const hs = HIDING_SPOTS.find((h) => h.id === p.hidingSpotId);
            p.hidingSpotId = null;
            p.spottedWhileHiding = false;
            if (hs) {
              p.x = hs.exitPos[0];
              p.y = hs.exitPos[1];
              p.z = hs.exitPos[2];
            }
            this.room.sendTo(p.id, MSG.SCARE_EVENT, { kind: 'locker_rip', entityType: e.type });
          }

          e.attackCooldown = e.type === 'puppe' ? 4.2 : 3.0;
          e.recentHitVictimAt = Date.now();

          const dmg = Math.round(ENEMY_DMG_MUL * (e.type === 'jester'
            ? 48
            : e.type === 'puppe'
              ? 18
              : e.type === 'kreischer'
              ? 24
              : e.type === 'direktor'
              ? 48
              : e.type === 'schlaechter'
              ? 44
              : 34));

          const willKill = p.hp - dmg <= 0;
          this.room.damagePlayer(p, dmg, e);

          // If Doppelgänger finishes a player, devour & wear their exact identity + voice!
          if (e.type === 'doppelgaenger' && (willKill || !p.alive)) {
            e.disguise = {
              playerId: p.id,
              name: p.name,
              color: p.color,
              hat: p.hat,
              role: p.role,
              revealed: false,
            };
            e.hp = e.maxHp;
            this.room.sendTo(p.id, MSG.SCARE_EVENT, { kind: 'devour', entityType: e.type });
            // Teleport disguised doppelgänger slightly away so it stalks the others naturally
            const nextRm = pick(PATROL_ROOMS);
            const np = getRoomCenter(nextRm);
            e.x = np.x;
            e.y = np.y;
            e.z = np.z;
            e.targetPos = null;
            e.path = [];
            this.room.broadcastFeed(
              `Irgendetwas in der Dunkelheit ruft jetzt mit der Stimme von ${p.name}…`,
              'warn'
            );
          }

          if (e.type === 'puppe') e.stunTimer = 2.4;
        }
      }
    }
  }

  findDetectablePlayer(e, players, maxRange, doorsState) {
    let best = null;
    let bestDist = maxRange;
    for (const p of players) {
      const rm = getRoomAt(p.x, p.y, p.z);
      if (rm && rm.id === 'lobby' && this.lobbyIsSafe()) continue;
      if (p.hidingSpotId) {
        const loudInLocker = p.voiceLevel > 0.32 && Math.hypot(p.x - e.x, p.z - e.z) < 12;
        if (!p.spottedWhileHiding && !loudInLocker) continue;
      }
      const d = Math.hypot(p.x - e.x, (p.y - e.y) * 1.6, p.z - e.z);
      // Rats are small and quick: monsters only notice them up close.
      if (p.isRat && d > maxRange * 0.4) continue;
      if (p.perks?.includes('sneaky') && d > maxRange * 0.8) continue;
      // Monster magnet (fate): noticed from further away and preferred as prey.
      const magnet = hasFate(this.room, p, 'magnet');
      if (magnet && d > maxRange * 1.6) continue;
      const score = magnet ? d * 0.35 : d;
      if (!magnet && d > maxRange) continue;
      if (score < bestDist) {
        bestDist = score;
        best = p;
      }
    }
    return best;
  }

  openBlockingDoor(e, doorsState) {
    const floor = getFloorFromY(e.y);
    for (const d of DOORWAYS) {
      if (d.type === 'open' || d.type === 'locked' || d.type === 'secret' || d.type === 'breachable') continue;
      const ra = ROOM_MAP[d.a];
      if (!ra || ra.floor !== floor) continue;
      const st = doorsState[d.id];
      if (!st || st.open || st.locked || st.lockdownUntil) continue;
      const dx = d.axis === 'x' ? d.pos : d.center;
      const dz = d.axis === 'z' ? d.pos : d.center;
      if (Math.hypot(e.x - dx, e.z - dz) < 1.2) {
        st.open = true;
        this.room.broadcastSound('door_creak', dx, e.y, dz, 12);
      }
    }
  }

  slamNearbyDoor(e, doorsState) {
    const floor = getFloorFromY(e.y);
    for (const d of DOORWAYS) {
      if (d.type !== 'door') continue;
      const ra = ROOM_MAP[d.a];
      if (!ra || ra.floor !== floor) continue;
      const dx = d.axis === 'x' ? d.pos : d.center;
      const dz = d.axis === 'z' ? d.pos : d.center;
      if (Math.hypot(e.x - dx, e.z - dz) < 5.0 && doorsState[d.id]?.open) {
        doorsState[d.id].open = false;
        this.room.broadcastSound('door_slam', dx, e.y, dz, 18);
        return;
      }
    }
  }
}
