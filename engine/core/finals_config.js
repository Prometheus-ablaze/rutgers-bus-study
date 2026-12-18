/* Exam-day behaviour, merged over RUSim.DEFAULTS when the engine runs the finals bundle (rutgers_data_finals.js).
 * Shared by engine/build/make_finals.js (seed 1 and the replay) and engine/analysis/run_batch.js (the many-seed range).
 * All ASSUMPTIONS, listed on the Finals tab. */
const FINALS_CFG = {
  demand: {
    attendance: 0.97,          // ASSUMPTION: almost nobody skips a final
    arriveBufferMin: 10,       // ASSUMPTION: on average students aim to be 10 minutes early for an exam (5 for a class), spread as on a class day
    otherRiders: 0.10,         // ASSUMPTION: same share of non-exam trips (library, dining) as on a class day
  },
};
if (typeof module !== 'undefined') module.exports = FINALS_CFG;
