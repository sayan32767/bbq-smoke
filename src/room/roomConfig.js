// Layout for the 3D bedroom view.
// Units are metres. x runs left (-) to right (+). z runs back wall (-) to the open front (+).
// The scene is built from the reference photo of the room. Update these values if the real room changes.

export const ROOM = {
  width: 3.6, // room width, left wall to right wall
  depth: 4.1, // room depth, back wall to the front wall (pushed out for wider bed & showcase)
  zCenter: -0.25, // back wall at -2.3, front wall at +1.8
  height: 2.9, // floor to ceiling
  wallThickness: 0.12,
};

// Colours from the reference photo.
export const COLORS = {
  yellowWall: 0xe6c44e, // left wall
  greenWall: 0xadd236, // back wall (gaming side)
  rightWall: 0xe6c44e, // right wall, same yellow as the left wall
  ceiling: 0xf6f3ec,
  trim: 0xf3d9d2,
  marble: 0xe9e6e0,
  bedWood: 0x6e3b22,
  bedSheet: 0xf3e6d8,
  curtainRed: 0xb5342c,
  curtainRod: 0xb9b3a6,
  cabinetBlue: 0x2f5fa8,
  cabinetPink: 0xe37f82,
  coverCream: 0xefe4cc,
  doorYellow: 0xe8c44f,
  cupboardRed: 0x8a1f2e,
  wood: 0x7b4a2c,
  woodDark: 0x4a2c1a,
  deskTop: 0x3a2a22,
  dark: 0x22232a,
  red: 0xc7282e,
  brass: 0xc79a3a,
};

// Furniture positions on the floor (centre point, x and z).
export const LAYOUT = {
  bed: { x: -0.56, z: 0.97 }, // headboard on the left wall, bed runs toward the exit door
  ac: { y: 2.32, z: 0.42 }, // air conditioner on the left wall, shifted right toward the window
  window: { y: 1.08, z: -0.34 }, // window on the left wall, extends behind the bed arch
  tubeLight: { x: -1.75, y: 2.32, z: -0.71 }, // tube light on the yellow wall, runs to the end of the window
  sideCabinet: { x: -1.49, z: -0.48 }, // blue and pink cabinet beside the bed, on the yellow wall
  temple: { x: -1.51, z: -1.74 }, // fills the corner space between the back wall and cabinet
  gamingDesk: { x: -0.325, z: -2.04 }, // shorter gaming desk, nearer the door
  gamingChair: { x: -0.32, z: -1.22 },
  sideChair: { x: 0.45, z: -1.72 }, // wooden chair, back edge to the left edge of the door
  door: { x: 1.17, z: -2.27 }, // yellow door on the green back wall
  photo: { x: 1.17, y: 2.36, z: -2.27 },
  cupboard: { x: 1.57, z: -0.58 }, // red cupboard on the right wall
  dressing: { x: 1.63, z: 0.78 }, // Bengali-style showcase, clear of the exit door
};

// Furniture that a guest can click in the 3D room.
export const FURNITURE_INFO = [
  {
    id: 'gaming-desk',
    label: 'Gaming desk',
    kind: 'gaming',
    description: 'The gaming desk. Click it to book a one-hour gaming slot.',
  },
  {
    id: 'gaming-pc',
    label: 'Gaming PC',
    kind: 'gaming',
    description: 'The gaming PC. Click it to book a one-hour gaming slot.',
  },
  {
    id: 'bed',
    label: 'Bed',
    kind: 'info',
    description: 'The host’s bed. Please do not jump on it.',
  },
  {
    id: 'wardrobe',
    label: 'Cupboard and mirror',
    kind: 'info',
    description: 'The host’s red cupboard and the dressing unit with the arch mirror.',
  },
  {
    id: 'temple',
    label: 'Temple cabinet',
    kind: 'info',
    description: 'The small temple cabinet with the god idols.',
  },
];
