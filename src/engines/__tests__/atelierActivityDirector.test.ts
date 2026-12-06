import { describe, expect, it } from 'vitest';
import {
  ATELIER_PHASE_ORDER,
  ATELIER_PHASE_SPECS,
  DEFAULT_PHASE_DURATION_SEC,
  advanceAtelierDirector,
  createInitialAtelierDirectorState,
  getAtelierPhaseBadge,
  getAtelierPhaseLabel,
  getAtelierPhaseSpec,
  getNextAtelierPhase,
  getPrevAtelierPhase,
  interpolateWatchmakerPose,
  selectAtelierPhase,
  toggleAtelierAutoCycle,
} from '../atelierActivityDirector';

describe('Geneva Atelier Living World Activity Director', () => {
  it('1. exposes all 4 sequential haute-horlogerie choreography phases', () => {
    expect(ATELIER_PHASE_ORDER).toEqual([
      'loupe-inspect',
      'regulate-beat',
      'gauss-shield',
      'geneva-seal',
    ]);
    ATELIER_PHASE_ORDER.forEach((id, idx) => {
      const spec = getAtelierPhaseSpec(id);
      expect(spec.stepIndex).toBe(idx + 1);
      expect(spec.labelEn.length).toBeGreaterThan(3);
      expect(spec.labelVi.length).toBeGreaterThan(3);
    });
  });

  it('2. initializes in loupe-inspect with autoCycle enabled and valid duration', () => {
    const state = createInitialAtelierDirectorState();
    expect(state.activePhase).toBe('loupe-inspect');
    expect(state.autoCycle).toBe(true);
    expect(state.phaseElapsedSec).toBe(0);
    expect(state.phaseDurationSec).toBe(DEFAULT_PHASE_DURATION_SEC);
    expect(state.cycleCount).toBe(0);

    const custom = createInitialAtelierDirectorState({
      activePhase: 'regulate-beat',
      autoCycle: false,
      phaseDurationSec: 0.5, // clamped to min 2.0s
    });
    expect(custom.activePhase).toBe('regulate-beat');
    expect(custom.autoCycle).toBe(false);
    expect(custom.phaseDurationSec).toBe(2.0);
  });

  it('3. switches immediately on manual phase selection and pauses auto-cycle by default', () => {
    let state = createInitialAtelierDirectorState({ phaseElapsedSec: 4.2 });
    state = selectAtelierPhase(state, 'regulate-beat');

    expect(state.activePhase).toBe('regulate-beat');
    expect(state.autoCycle).toBe(false);
    expect(state.phaseElapsedSec).toBe(0);

    const preserved = selectAtelierPhase(
      createInitialAtelierDirectorState({ autoCycle: true, phaseElapsedSec: 3.1 }),
      'gauss-shield',
      { preserveAutoCycle: true },
    );
    expect(preserved.activePhase).toBe('gauss-shield');
    expect(preserved.autoCycle).toBe(true);
    expect(preserved.phaseElapsedSec).toBe(0);
  });

  it('4. toggles Auto-Cycle cleanly and resets elapsed clock when re-enabling', () => {
    let state = createInitialAtelierDirectorState({ autoCycle: true, phaseElapsedSec: 5.0 });
    state = toggleAtelierAutoCycle(state);
    expect(state.autoCycle).toBe(false);
    expect(state.phaseElapsedSec).toBe(5.0);

    state = toggleAtelierAutoCycle(state);
    expect(state.autoCycle).toBe(true);
    expect(state.phaseElapsedSec).toBe(0);
  });

  it('5. advances smoothly through all 4 phases under Auto-Cycle and increments cycleCount on wrap', () => {
    let state = createInitialAtelierDirectorState({
      autoCycle: true,
      phaseDurationSec: 2.0,
    });

    const tickSeconds = (totalSec: number) => {
      const steps = Math.round(totalSec / 0.2);
      for (let i = 0; i < steps; i += 1) {
        state = advanceAtelierDirector(state, 0.2);
      }
    };

    tickSeconds(2.0);
    expect(state.activePhase).toBe('regulate-beat');
    expect(state.cycleCount).toBe(0);

    tickSeconds(2.0);
    expect(state.activePhase).toBe('gauss-shield');

    tickSeconds(2.0);
    expect(state.activePhase).toBe('geneva-seal');

    tickSeconds(2.0);
    expect(state.activePhase).toBe('loupe-inspect');
    expect(state.cycleCount).toBe(1);
  });

  it('6. ignores time advance when autoCycle is false and safely clamps extreme or invalid dt', () => {
    const locked = createInitialAtelierDirectorState({
      activePhase: 'regulate-beat',
      autoCycle: false,
      phaseDurationSec: 2.0,
    });
    expect(advanceAtelierDirector(locked, 0.2)).toBe(locked);

    const running = createInitialAtelierDirectorState({ autoCycle: true, phaseDurationSec: 4.0 });
    expect(advanceAtelierDirector(running, -2)).toBe(running);
    expect(advanceAtelierDirector(running, Number.NaN)).toBe(running);

    const clamped = advanceAtelierDirector(running, 5.0);
    expect(clamped.phaseElapsedSec).toBeCloseTo(0.25, 5);
    expect(clamped.activePhase).toBe('loupe-inspect');
  });

  it('7. wraps next and previous phase selectors cyclically', () => {
    expect(getNextAtelierPhase('loupe-inspect')).toBe('regulate-beat');
    expect(getNextAtelierPhase('geneva-seal')).toBe('loupe-inspect');
    expect(getPrevAtelierPhase('loupe-inspect')).toBe('geneva-seal');
    expect(getPrevAtelierPhase('gauss-shield')).toBe('regulate-beat');
  });

  it('8. encodes distinct physical choreography targets for each horological phase', () => {
    const loupe = ATELIER_PHASE_SPECS['loupe-inspect'];
    const regulate = ATELIER_PHASE_SPECS['regulate-beat'];
    const gauss = ATELIER_PHASE_SPECS['gauss-shield'];
    const seal = ATELIER_PHASE_SPECS['geneva-seal'];

    // Regulate Beat reaches closest to balance bridge and achieves +0.2 s/d
    expect(regulate.pose.rightArmReach).toBeGreaterThan(loupe.pose.rightArmReach);
    expect(regulate.pose.beatRingStrength).toBe(1.0);
    expect(regulate.rateDisplayText).toBe('+0.2 s/d');

    // Gauss Shield maximizes protective sapphire flux rings and turns to Witschi console
    expect(gauss.pose.gaussRingStrength).toBe(1.0);
    expect(gauss.pose.leftArmConsole).toBe(1.0);
    expect(gauss.pose.loupeFlipRad).toBeLessThan(0);

    // Geneva Seal flips ocular loupe cleanly up and activates warm champagne hallmark halo
    expect(seal.pose.sealHaloStrength).toBe(1.0);
    expect(seal.pose.loupeFlipRad).toBeLessThan(-1.0);
    expect(seal.pose.torsoLeanX).toBeLessThan(loupe.pose.torsoLeanX);
  });

  it('9. interpolates watchmaker actor poses cleanly with alpha clamping', () => {
    const a = ATELIER_PHASE_SPECS['loupe-inspect'].pose;
    const b = ATELIER_PHASE_SPECS['regulate-beat'].pose;

    const mid = interpolateWatchmakerPose(a, b, 0.5);
    expect(mid.rightArmReach).toBeCloseTo((a.rightArmReach + b.rightArmReach) / 2, 5);
    expect(mid.beatRingStrength).toBeCloseTo((a.beatRingStrength + b.beatRingStrength) / 2, 5);

    const end = interpolateWatchmakerPose(a, b, 2.5);
    expect(end.rightArmReach).toBe(b.rightArmReach);
    expect(end.loupeFlipRad).toBe(b.loupeFlipRad);

    const start = interpolateWatchmakerPose(a, b, -1.0);
    expect(start.rightArmReach).toBe(a.rightArmReach);
  });

  it('10. provides clean EN/VI bilingual labels & badges with zero UI emojis', () => {
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    expect(getAtelierPhaseLabel('loupe-inspect', 'en')).toBe('Loupe Inspect');
    expect(getAtelierPhaseLabel('loupe-inspect', 'vi')).toBe('Soi K\u00ednh L\u00fap');
    expect(getAtelierPhaseLabel('regulate-beat', 'en')).toBe('Regulate Beat');
    expect(getAtelierPhaseLabel('regulate-beat', 'vi')).toBe('Ch\u1ec9nh Nh\u1ecbp C\u00e2n B\u1eb1ng');
    expect(getAtelierPhaseLabel('gauss-shield', 'en')).toBe('Gauss Shield');
    expect(getAtelierPhaseLabel('gauss-shield', 'vi')).toBe('Th\u1eed Kh\u00e1ng T\u1eeb');
    expect(getAtelierPhaseLabel('geneva-seal', 'en')).toBe('Geneva Seal');
    expect(getAtelierPhaseLabel('geneva-seal', 'vi')).toBe('Ch\u1ee9ng Nh\u1eadn Poin\u00e7on');

    for (const id of ATELIER_PHASE_ORDER) {
      expect(getAtelierPhaseBadge(id, 'en').length).toBeGreaterThan(3);
      expect(getAtelierPhaseBadge(id, 'vi').length).toBeGreaterThan(3);
    }
    expect(emojiRegex.test(JSON.stringify(ATELIER_PHASE_SPECS))).toBe(false);
  });
});
