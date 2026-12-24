// The race simulation, in parts. Import from here, not from the parts.
export { STEP, GAITS, type Gait, SPEED, FOOT_SPEED, STAMINA_MAX, type RaceInput, createInput, type Circle, type RiderMode, type JumpTiming, type RaceState, createRace, startSpot, isWrongWay, pastFinish, type OtherHorse, MODE_RIDE, MODE_FOOT, MODE_DOUBLE, MODE_THROWN, modeCode } from './state';
export { PENALTY_MISSED, REFUSE_SPEED } from './fences';
export { KICK_REACH, KICK_COOLDOWN, kickAnimal, bumpHorses, canKick, kickTarget, kicked, canAttack, attackTarget, inReach, sendBlow } from './collisions';
export { ANIMAL_RANGE, throwOff, wounded } from './animals';
export { MOUNT_REACH, MOUNT_MAX_SPEED, canDismount, dismount, nearOwnHorse, mountOwn, joinDouble, leaveDouble, takeHorse, loseHorse, FALL_OUT } from './foot';
export { step } from './ride';
export { wrapAngle } from '../math';
