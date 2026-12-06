/* Scenarios: each is a partial config merged over RUSim.DEFAULTS (see engine.js for every lever).
 * Add your own here; run with `node engine/analysis/run.js <name>` or pick it in index.html. */
const SCENARIOS = {
  baseline: {
    description: 'Fall 2026 Wednesday timetable (TripShot GTFS), schedule-based holding at timepoints',
    config: {},
  },
  no_control: {
    description: 'Drivers never hold after leaving the depot (shows what the timetable holding buys)',
    config: { control: { rule: 'none' } },
  },
  headway_control: {
    description: 'Headway-based dispatch at trip starts: hold until 85% of the scheduled headway, max 4 min',
    config: { control: { rule: 'headway', headwayRatio: 0.85, maxHoldSec: 240, controlStops: 'tripStarts' } },
  },
  headway_control_timepoints: {
    description: 'Headway-based holding at every timepoint',
    config: { control: { rule: 'headway', headwayRatio: 0.85, maxHoldSec: 180, controlStops: 'timepoints' } },
  },
  all_door_boarding: {
    description: 'Board through both doors (halves boarding time)',
    config: { dwell: { boardAllDoors: true } },
  },
  lx_b_more: {
    description: 'LX and B run 25% more often (headways x 0.8), rebuilt from their own patterns',
    config: { network: { headwayScale: { LX: 0.8, B: 0.8 } } },
  },
  rex_more: {
    description: 'REXB and REXL (the low-frequency non-College-Ave links) run twice as often',
    config: { network: { headwayScale: { REXB: 0.5, REXL: 0.5 } } },
  },
  passing_period_plus10: {
    description: 'Every class starts 10 min later than now but ends at the same time it does now (longer passing periods, shorter classes)',
    config: { demand: { classTransform: (s, e) => [s + 10, e] } },
  },
  livingston_busch_direct: {
    description: 'Network change example: new peak shuttle Livingston Plaza <-> Allison Road every 6 min, 8:00-18:00',
    config: { network: { customRoutes: [{
      name: 'LBX', stops: ['Livingston Plaza', 'Livingston Student Center', 'Allison Road Classrooms', 'Hill Center (NB)', 'Livingston Plaza'],
      bands: [{ from: '08:00', to: '18:00', headway: 6 }],
    }] } },
  },
  diag_unlimited_capacity: {
    description: 'Diagnostic: buses never fill up (separates capacity shortfall from timing)',
    config: { vehicle: { capacity: 100000 } },
  },
  diag_perfect_service: {
    description: 'Diagnostic: buses run exactly to timetable with unlimited room (lateness left is from the timetable and class schedules themselves)',
    config: { vehicle: { capacity: 100000 }, runTime: { tripCV: 0, segmentCV: 0 }, dwell: { doorSec: 0, boardSec: 0, alightSec: 0, schedDwellSec: 0 } },
  },
  attendance_100: {
    description: 'Sensitivity: every student attends every class (default is 80%)',
    config: { demand: { attendance: 1.0 } },
  },
  no_other_riders: {
    description: 'Sensitivity: only students going to class ride (default adds 10% other riders)',
    config: { demand: { otherRiders: 0 } },
  },
  housing_ignores_classes: {
    description: 'Sensitivity: residents are housed without regard to where their classes are',
    config: { demand: { hubHousingWeight: 1 } },
  },
  demand_plus20: {
    description: 'Demand stress test: 20% more students',
    config: { demand: { scale: 1.2 } },
  },
};
if (typeof module !== 'undefined') module.exports = SCENARIOS;
