import { CM_PER_INCH, INCHES_PER_FOOT, LB_PER_KG, ML_PER_FL_OZ } from './constants';

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function kgToLb(kg: number, decimals = 1): number {
  if (!Number.isFinite(kg) || kg < 0) {
    throw new RangeError('Weight in kg must be a non-negative finite number');
  }
  return roundTo(kg * LB_PER_KG, decimals);
}

export function lbToKg(lb: number, decimals = 2): number {
  if (!Number.isFinite(lb) || lb < 0) {
    throw new RangeError('Weight in lb must be a non-negative finite number');
  }
  return roundTo(lb / LB_PER_KG, decimals);
}

export function cmToFtIn(cm: number): { feet: number; inches: number } {
  if (!Number.isFinite(cm) || cm < 0) {
    throw new RangeError('Height in cm must be a non-negative finite number');
  }
  const totalInches = Math.round(cm / CM_PER_INCH);
  const feet = Math.floor(totalInches / INCHES_PER_FOOT);
  const inches = totalInches % INCHES_PER_FOOT;
  return { feet, inches };
}

export function ftInToCm(feet: number, inches: number, decimals = 1): number {
  if (!Number.isFinite(feet) || !Number.isFinite(inches) || feet < 0 || inches < 0) {
    throw new RangeError('Feet and inches must be non-negative finite numbers');
  }
  const totalInches = feet * INCHES_PER_FOOT + inches;
  return roundTo(totalInches * CM_PER_INCH, decimals);
}

export function mlToFlOz(ml: number, decimals = 0): number {
  if (!Number.isFinite(ml) || ml < 0) {
    throw new RangeError('Volume in ml must be a non-negative finite number');
  }
  return roundTo(ml / ML_PER_FL_OZ, decimals);
}

export function flOzToMl(flOz: number, decimals = 0): number {
  if (!Number.isFinite(flOz) || flOz < 0) {
    throw new RangeError('Volume in fl oz must be a non-negative finite number');
  }
  return roundTo(flOz * ML_PER_FL_OZ, decimals);
}

export function cmToIn(cm: number, decimals = 1): number {
  if (!Number.isFinite(cm) || cm < 0) {
    throw new RangeError('Length in cm must be a non-negative finite number');
  }
  return roundTo(cm / CM_PER_INCH, decimals);
}

export function inToCm(inches: number, decimals = 1): number {
  if (!Number.isFinite(inches) || inches < 0) {
    throw new RangeError('Length in inches must be a non-negative finite number');
  }
  return roundTo(inches * CM_PER_INCH, decimals);
}
