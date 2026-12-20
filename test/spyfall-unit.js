'use strict';
const assert = require('assert');
const spyfall = require('../src/spyfall');
const seats = Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, name: `Player ${i + 1}` }));
const make = now => spyfall.createGame({ seats }, now);

for (let i = 0; i < 100; i++) {
  const g = make(1000);
  assert.equal(g.seats.length, 5);
  assert.equal(Object.values(g.secrets).filter(x => x.isSpy).length, 1);
  assert.equal(Object.values(g.secrets).filter(x => !x.isSpy).length, 4);
  const view = spyfall.publicState(g, g.spyId, false);
  assert.equal(view.isSpy, true);
  assert.equal(view.location, null, 'spy never receives location');
  const civilian = seats.find(x => x.id !== g.spyId);
  const civilianView = spyfall.publicState(g, civilian.id, false);
  assert.equal(civilianView.location, g.location);
  assert.equal(civilianView.isSpy, false);
  assert.equal(civilianView.localRoles, null, 'online state never leaks everyone roles');
  const localView = spyfall.publicState(g, seats[0].id, true);
  assert.equal(Object.keys(localView.localRoles).length, seats.length);
  assert.equal(localView.localRoles[g.spyId].isSpy, true);
}

{
  const g = make(2000), speaker = spyfall.activeId(g), target = g.seats.find(x => x.id !== speaker).id;
  const wrongSpeaker = g.seats.find(x => x.id !== speaker).id;
  assert.equal(spyfall.apply(g, wrongSpeaker, { t: 'ask', target, question: 'What is the weather like?' }, 2100).ok, false);
  assert.equal(spyfall.apply(g, speaker, { t: 'ask', target, question: 'What is the weather like?' }, 2200).ok, true);
  assert.equal(spyfall.apply(g, speaker, { t: 'ask', target, question: 'Another question?' }, 2300).ok, false);
  assert.equal(spyfall.apply(g, target, { t: 'answer', answer: 'Sunny and warm.' }, 2400).ok, true);
  assert.equal(g.history.length, 1);
  assert.equal(g.history[0].answer, 'Sunny and warm.');
  assert.equal(g.speakerIdx, g.seats.findIndex(x => x.id === target));
}
{
  const g = make(3000), spy = g.spyId;
  assert.equal(spyfall.apply(g, spy, { t: 'guess', location: g.location }, 3100).ok, true);
  assert.equal(g.phase, 'over'); assert.equal(g.winner, 'spy');
  assert.ok(spyfall.publicState(g, seats[0].id).revealed);
}
{
  const g = make(4000), spy = g.spyId, location = spyfall.LOCATIONS.find(x => x.name !== g.location).name;
  assert.equal(spyfall.apply(g, spy, { t: 'guess', location }, 4100).ok, true);
  assert.equal(g.phase, 'over'); assert.equal(g.winner, 'players');
}
{
  const g = make(5000), spy = g.spyId, accuser = g.seats.find(x => x.id !== spy).id;
  const wrong = g.seats.find(x => x.id !== spy && x.id !== accuser).id;
  assert.equal(spyfall.apply(g, accuser, { t: 'accuse', target: wrong }, 5100).ok, true);
  assert.equal(g.winner, 'spy');
}
{
  const g = make(10000);
  assert.equal(spyfall.checkTimeout(g, 10000 + spyfall.ROUND_MS), true);
  assert.equal(g.phase, 'over'); assert.equal(g.winner, 'spy');
}
assert.throws(() => spyfall.createGame({ seats: seats.slice(0, 2) }), /3 to 8/);
assert.throws(() => spyfall.createGame({ seats: seats.concat({ id: 'p5', name: 'Six' }, { id: 'p6', name: 'Seven' }, { id: 'p7', name: 'Eight' }, { id: 'p8', name: 'Nine' }) }), /3 to 8/);
console.log('Spyfall unit tests passed.');
