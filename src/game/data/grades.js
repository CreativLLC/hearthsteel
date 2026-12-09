// Grades from the overall quality 0..1. min = threshold, mult = price multiplier, letter = stamp.
export const GRADES = [
  { id: 'crude', label: 'Crude', letter: 'D', min: 0, mult: 0.5, stars: 1, color: '#8a7a68' },
  { id: 'common', label: 'Common', letter: 'C', min: 0.3, mult: 1.0, stars: 1, color: '#c9b48a' },
  { id: 'fine', label: 'Fine', letter: 'B', min: 0.55, mult: 1.4, stars: 2, color: '#9fd18a' },
  { id: 'superior', label: 'Superior', letter: 'A', min: 0.72, mult: 1.9, stars: 3, color: '#7fb8ff' },
  { id: 'masterwork', label: 'Masterwork', letter: 'S', min: 0.92, mult: 2.6, stars: 3, color: '#f3c25a' },
  { id: 'legendary', label: 'Legendary', letter: 'L', min: 0.97, mult: 3.5, stars: 4, color: '#ff9a4a' },
];
export const GRADE_INDEX = Object.fromEntries(GRADES.map((g, i) => [g.id, i]));

// Letter for a single step score (result cards).
export function letterFor(score) {
  if (score >= 0.95) return 'S';
  if (score >= 0.8) return 'A';
  if (score >= 0.62) return 'B';
  if (score >= 0.42) return 'C';
  return 'D';
}
