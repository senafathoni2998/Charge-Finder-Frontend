/**
 * The points of a line that a routing engine drew. Each is written as how far it is from
 * the one before, in hundred-thousandths of a degree, or in millionths with six `digits`.
 * https://developers.google.com/maps/documentation/utilities/polylinealgorithm
 */
export const decodePolyline = (line: string, digits = 5): [number, number][] => {
  const whole = 10 ** digits;
  const points: [number, number][] = [];
  const at = [0, 0];
  let axis = 0;
  let value = 0;
  let shift = 0;
  for (const letter of line) {
    const bits = letter.charCodeAt(0) - 63;
    value |= (bits & 0x1f) << shift;
    shift += 5;
    // More of the same number follows.
    if (bits & 0x20) continue;
    at[axis] += value & 1 ? ~(value >> 1) : value >> 1;
    if (axis === 1) points.push([at[0] / whole, at[1] / whole]);
    axis = 1 - axis;
    value = 0;
    shift = 0;
  }
  return points;
};
