// Dimensionless, invented signals for demonstrating state transitions only.
const scenarios = {
  steady: [0,1,0,-1,0,1,0,1,1,0,0,-1],
  drift: [0,0,1,0,1,2,3,4,5,6,7,8],
  noise: [0,1,0,-1,0,1,null,null,1,0,0,1]
};
function replay(values, anchor = 0) {
  let baseline = anchor, streak = 0;
  return values.map((value, index) => {
    const offset = value === null ? null : value - baseline;
    const held = offset === null || Math.abs(offset) >= 2 || Math.abs(value - anchor) >= 3;
    streak = held && value !== null ? streak + 1 : 0;
    if (!held) baseline = 0.8 * baseline + 0.2 * value;
    const status = value === null ? 'Check contact' : streak >= 3 ? 'Review trend' : held ? 'Watching' : 'Tracking';
    return {index, value, baseline, held, streak, status};
  });
}
if (typeof module !== 'undefined') module.exports = {replay, scenarios};
