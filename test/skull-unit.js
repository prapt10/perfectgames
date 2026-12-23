'use strict';
const assert=require('assert');const skull=require('../src/skull');
const players=['p1','p2','p3'].map((id,i)=>({id,name:`Player ${i+1}`}));
const make=()=>{const g=skull.createGame({seats:players},1);g.turn='p1';g.hands={p1:['skull','rose','rose','rose'],p2:['rose','rose','rose','skull'],p3:['rose','rose','rose','skull']};return g;};
{
 for(const n of [3,4,5,6]){const g=skull.createGame({seats:Array.from({length:n},(_,i)=>({id:`x${i}`,name:`X${i}`}))},1);assert.equal(g.seats.length,n);for(const p of g.seats){assert.equal(g.hands[p.id].filter(c=>c==='rose').length,3);assert.equal(g.hands[p.id].filter(c=>c==='skull').length,1);}}
 const view=skull.publicState(make(),'p1');assert.deepEqual(view.ownCards,['skull','rose','rose','rose']);assert.equal(view.localHands,undefined);assert.ok(!('ownCards' in view.seats[1]));
 assert.throws(()=>skull.createGame({seats:players.slice(0,2)}),/3 to 6/);assert.throws(()=>skull.createGame({seats:players.concat([{id:'p4'},{id:'p5'},{id:'p6'},{id:'p7'}])}),/3 to 6/);
}
{
 const g=make();assert.equal(skull.apply(g,'p1',{t:'play',card:'moon'}).ok,false,'rejects unknown disc types');
 assert.equal(skull.apply(g,'p1',{t:'play',card:'skull'}).ok,true);assert.equal(skull.apply(g,'p2',{t:'play',card:'rose'}).ok,true);assert.equal(skull.apply(g,'p3',{t:'play',card:'rose'}).ok,true);
 assert.equal(g.turn,'p1');assert.equal(skull.tableCount(g),3);assert.equal(skull.apply(g,'p1',{t:'bid',amount:4}).ok,false,'bid cannot exceed cards on table');
 assert.equal(skull.apply(g,'p1',{t:'bid',amount:2}).ok,true);assert.equal(g.phase,'bidding');assert.equal(g.bidTurn,'p2');
 assert.equal(skull.apply(g,'p3',{t:'pass'}).ok,false,'only the current bidder may act');
 assert.equal(skull.apply(g,'p2',{t:'raise',amount:3}).ok,true);assert.equal(g.highBid,3);assert.equal(g.bidder,'p2');assert.equal(g.bidTurn,'p3');
 assert.equal(skull.apply(g,'p3',{t:'pass'}).ok,true);assert.equal(g.bidTurn,'p1');assert.equal(skull.apply(g,'p1',{t:'pass'}).ok,true);assert.equal(g.phase,'reveal');assert.equal(g.bidder,'p2');
 assert.equal(skull.localActor(g),'p2');assert.equal(skull.apply(g,'p2',{t:'flip'}).ok,true);assert.equal(g.roseCount,1);
 assert.equal(skull.apply(g,'p2',{t:'flip',target:'p1'}).ok,true);assert.equal(g.phase,'penalty');assert.equal(g.penaltyChooser,'p1');assert.equal(g.penaltyVictim,'p2');
 assert.equal(g.hands.p2.length,4,'all cards return before penalty selection');assert.equal(skull.publicState(g,'p1').ownCards.length,4,'other players only see their own hand');
 assert.equal(skull.apply(g,'p1',{t:'discard',index:0}).ok,true);assert.equal(g.phase,'placement');assert.equal(g.hands.p2.length,3);assert.equal(g.seats.find(p=>p.id==='p2').score,0);assert.equal(g.turn,'p2','the player who lost a disc starts the next round');assert.equal(g.round,2);
}
{
 const g=make();g.hands.p1=['rose','rose','rose','skull'];g.hands.p2=['rose','rose','rose','skull'];g.hands.p3=['rose','rose','rose','skull'];
 skull.apply(g,'p1',{t:'play',card:'rose'});skull.apply(g,'p2',{t:'play',card:'rose'});skull.apply(g,'p3',{t:'play',card:'rose'});skull.apply(g,'p1',{t:'bid',amount:2});skull.apply(g,'p2',{t:'pass'});skull.apply(g,'p3',{t:'pass'});
 assert.equal(g.phase,'reveal');assert.equal(g.bidder,'p1');skull.apply(g,'p1',{t:'flip'});assert.equal(g.phase,'reveal');assert.equal(g.roseCount,1);skull.apply(g,'p1',{t:'flip',target:'p2'});assert.equal(g.phase,'placement');assert.equal(g.seats.find(p=>p.id==='p1').score,1);assert.equal(g.turn,'p1');assert.equal(g.round,2);assert.equal(g.lastChallenge.success,true);
 g.seats.find(p=>p.id==='p1').score=1;g.turn='p1';skull.apply(g,'p1',{t:'play',card:'rose'});skull.apply(g,'p2',{t:'play',card:'rose'});skull.apply(g,'p3',{t:'play',card:'rose'});skull.apply(g,'p1',{t:'bid',amount:2});skull.apply(g,'p2',{t:'pass'});skull.apply(g,'p3',{t:'pass'});skull.apply(g,'p1',{t:'flip'});skull.apply(g,'p1',{t:'flip',target:'p2'});assert.equal(g.phase,'over');assert.equal(g.winner,'p1');assert.equal(Object.keys(skull.publicState(g,'p2').winnerCards).length,3,'final hands are revealed');
}
{
 const g=make();g.phase='reveal';g.bidder='p2';g.highBid=2;g.piles={p1:['skull'],p2:['rose'],p3:[]};g.hands={p1:['rose','rose','rose'],p2:[],p3:['rose','rose','rose','skull']};g.seats.find(p=>p.id==='p3').alive=false;
 skull.apply(g,'p2',{t:'flip'});skull.apply(g,'p2',{t:'flip',target:'p1'});assert.equal(g.phase,'penalty');skull.apply(g,'p1',{t:'discard',index:0});assert.equal(g.phase,'over');assert.equal(g.winner,'p1');assert.equal(g.seats.find(p=>p.id==='p2').alive,false);
}
{
 const g=make();assert.equal(skull.localActor(g),'p1');skull.apply(g,'p1',{t:'play',card:'rose'});assert.equal(skull.localActor(g),'p2');const v=skull.publicState(g,'p1',true);assert.equal(v.localActor,'p2');assert.equal(Object.keys(v.localHands).length,3);
}
console.log('Skull unit tests passed.');
