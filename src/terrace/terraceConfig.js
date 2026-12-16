// Layout for the 3D terrace view (placeholder MVP).
// Units are metres. x runs left (-) to right (+). z runs back wall (-) to the open front (+).
// Change TERRACE and LAYOUT to match the real terrace. The 3D scene reads these values.

export const TERRACE = {
  width: 6.4, // terrace width, left side to right side
  depth: 4.8, // terrace depth, back wall to the front railing
  height: 2.8, // back wall height
  parapet: 1.0, // side and front wall height
  tile: 0.8, // floor tile size
};

// Item positions on the floor (centre point, x and z).
export const LAYOUT = {
  grill: { x: -1.7, z: -1.55 },
  prepTable: { x: 0.25, z: -1.9 },
  speaker: { x: 2.7, z: -1.95 },
  dining: { x: 1.5, z: 0.7 },
};
