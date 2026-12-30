import { describe, expect, it } from "vitest";
import { decodePolyline } from "../polyline";

describe("decodePolyline", () => {
  // The example in the description of the format.
  it("gives the points of the line", () => {
    expect(decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@")).toEqual([
      [38.5, -120.2],
      [40.7, -120.95],
      [43.252, -126.453],
    ]);
  });

  it("reads one below the equator", () => {
    const [from] = decodePolyline("pmhk@s{doT|oNjlC");
    expect(from[0]).toBeCloseTo(-7.25737, 5);
    expect(from[1]).toBeCloseTo(112.7521, 5);
  });

  it("reads one with six digits, as directions have", () => {
    expect(decodePolyline("_izlhA~rlgdF_{geC~ywl@", 6)).toEqual([
      [38.5, -120.2],
      [40.7, -120.95],
    ]);
  });

  it("gives nothing for nothing", () => {
    expect(decodePolyline("")).toEqual([]);
  });

  it("leaves out a point that was cut off", () => {
    expect(decodePolyline("_p~iF~ps|U_ulL")).toEqual([[38.5, -120.2]]);
  });
});
