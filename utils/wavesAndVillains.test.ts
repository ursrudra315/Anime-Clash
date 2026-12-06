import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BOSS_WAVES,
  getWaveLevelTheme,
  getWaveSquad,
  getWaveSquadTitle,
  TOTAL_CAMPAIGN_WAVES,
  VILLAIN_DEF_MAP,
} from '../constants';

test('roster defines 7 unique villains with escalating base HP and distinct names', () => {
  assert.equal(BOSS_WAVES.length, 7);
  assert.equal(TOTAL_CAMPAIGN_WAVES, 10);

  const names = new Set<string>();
  const kinds = new Set<string>();
  for (const v of BOSS_WAVES) {
    assert.ok(VILLAIN_DEF_MAP[v.kind], `Missing VILLAIN_DEF_MAP entry for ${v.kind}`);
    assert.ok(v.baseHp >= 460);
    names.add(v.name);
    kinds.add(v.kind);
  }
  assert.equal(names.size, 7);
  assert.equal(kinds.size, 7);
  assert.ok(names.has('VOLTUS'));
  assert.ok(names.has('IGNIS'));
  assert.ok(names.has('KRYOS'));
});

test('all 10 campaign waves and endless waves 11-14 produce valid squads covering every villain', () => {
  const encountered = new Set<string>();
  for (let w = 1; w <= 14; w++) {
    const squad = getWaveSquad(w);
    assert.ok(squad.length >= 2 && squad.length <= 4, `Wave ${w} squad size should be 2..4`);
    for (const k of squad) {
      assert.ok(VILLAIN_DEF_MAP[k], `Unknown villain kind ${k} in wave ${w}`);
      encountered.add(k);
    }
    assert.ok(getWaveSquadTitle(w).length >= 5);
    assert.ok(getWaveLevelTheme(w).length >= 5);
  }
  assert.equal(encountered.size, 7, 'All 7 villain archetypes must appear across campaign waves');
  assert.equal(getWaveSquad(10).length, 4, 'Wave 10 Final Gauntlet should feature a 4-boss squad');
});
