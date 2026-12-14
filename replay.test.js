const test = require('node:test');
const assert = require('node:assert/strict');
const { replay, scenarios } = require('./engine');
test('stable input adapts without review', () => {
 const frames = replay(scenarios.steady);
 assert.ok(frames.every(f => !f.held));
 assert.equal(frames[1].baseline, 0.2);
});
test('drift freezes learning before review', () => {
 const held = replay(scenarios.drift).filter(f => f.held);
 assert.deepEqual(held.slice(0,3).map(f=>f.status), ['Watching','Watching','Review trend']);
 assert.ok(held.every(f=>f.baseline === held[0].baseline));
});
test('missing contact breaks a streak and recovery resumes learning', () => {
 const frames = replay([4,4,null,4,1]);
 assert.equal(frames[2].status,'Check contact');
 assert.equal(frames[3].streak,1);
 assert.equal(frames[4].held,false);
});
test('fixed reference blocks slow drift even with a close adaptive baseline', () => {
 const last = replay([...Array(20).fill(1),...Array(20).fill(2),3]).at(-1);
 assert.ok(last.value - last.baseline < 2 && last.held);
});
