'use strict';
const assert=require('assert');
const mafia=require('../src/mafia');
const mk=(n=5)=>mafia.createGame({seats:Array.from({length:n},(_,i)=>({id:`p${i+1}`,name:`Player ${i+1}`}))},1000);
const roleFixture=()=>{const g=mk(5);g.roles={p1:'werewolf',p2:'seer',p3:'doctor',p4:'villager',p5:'villager'};g.seats.forEach(p=>p.role=g.roles[p.id]);return g;};
for(let n=5;n<=12;n++){
 const g=mk(n),counts={};Object.values(g.roles).forEach(r=>counts[r]=(counts[r]||0)+1);
 assert.equal(g.seats.length,n);assert.equal(counts.werewolf,n>=10?3:n>=7?2:1);assert.equal(counts.seer,1);assert.equal(counts.doctor,1);assert.equal(counts.villager,n-counts.werewolf-2);
 const villager=g.seats.find(p=>g.roles[p.id]==='villager');const view=mafia.publicState(g,villager.id,false);
 assert.equal(view.role,'villager');assert.equal(view.localRoles,undefined);assert.ok(view.seats.every(p=>p.role===null),'living secret roles stay hidden');
 const wolf=g.seats.find(p=>g.roles[p.id]==='werewolf'),wolfView=mafia.publicState(g,wolf.id,false);
 assert.equal(wolfView.wolfMates.length,counts.werewolf-1,'only wolves learn their pack');
 const local=mafia.publicState(g,g.seats[0].id,true);assert.equal(Object.keys(local.localRoles).length,n);
}
{
 const g=roleFixture();
 assert.equal(mafia.apply(g,'p4',{t:'nightAction',target:'p5'}).ok,false,'villager has no night action');
 assert.equal(mafia.apply(g,'p1',{t:'nightAction',target:'p4'}).ok,true);
 assert.equal(g.phase,'night','night stays private until required roles act');
 assert.equal(mafia.apply(g,'p1',{t:'nightAction',target:'p5'}).ok,false,'no duplicate wolf action');
 assert.equal(mafia.apply(g,'p2',{t:'nightAction',target:'p1'}).ok,true);
 assert.equal(g.phase,'night');
 assert.equal(mafia.publicState(g,'p2').privateVision[0].alignment,'werewolf','seer vision is private and accurate');
 assert.equal(mafia.apply(g,'p3',{t:'nightAction',target:'p5'}).ok,true);
 assert.equal(g.phase,'day');assert.equal(g.day,1);assert.equal(g.seats.find(p=>p.id==='p4').alive,false,'unprotected victim is eliminated');
 assert.equal(g.seats.find(p=>p.id==='p5').alive,true,'doctor can protect a different player');
 assert.equal(mafia.publicState(g,'p1').lastNight.protected,undefined,'doctor save status stays secret to protect role information');
 assert.equal(mafia.publicState(g,'p1').seats.find(p=>p.id==='p4').role,'villager','dead role is publicly revealed');
}
{
 const g=roleFixture();g.seats.find(p=>p.id==='p4').alive=false;g.phase='day';g.day=1;
 for(const id of ['p1','p2','p3'])assert.equal(mafia.apply(g,id,{t:'vote',target:id==='p1'?'p2':'p1'}).ok,true);
 assert.equal(g.phase,'day','ballot stays hidden until everyone casts it');
 assert.equal(mafia.publicState(g,'p1').voteSubmitted,true);
 assert.equal(mafia.apply(g,'p1',{t:'vote',target:'p3'}).ok,false,'duplicate ballot rejected');
 assert.equal(mafia.apply(g,'p5',{t:'vote',target:'p1'}).ok,true);
 assert.equal(g.phase,'over');assert.equal(g.winner,'village','eliminating the final werewolf wins for the village');
 assert.equal(g.lastVote.eliminated,'p1');assert.equal(mafia.publicState(g,'p3').revealedRoles.p1,'werewolf');
}
{
 const g=roleFixture();g.phase='day';g.day=1;
 for(const id of ['p1','p2','p3','p4','p5'])mafia.apply(g,id,{t:'vote',target:id==='p1'?'p2':id==='p2'?'p1':'abstain'});
 assert.equal(g.lastVote.eliminated,null,'abstentions can prevent a minority plurality elimination');
 assert.equal(g.lastVote.abstentions,3);assert.equal(g.phase,'night');
}
{
 const g=roleFixture();
 assert.equal(mafia.nextLocalActor(g), 'p1');
 mafia.apply(g,'p1',{t:'nightAction',target:'p4'});assert.equal(mafia.nextLocalActor(g),'p2');
 mafia.apply(g,'p2',{t:'nightAction',target:'p1'});assert.equal(mafia.nextLocalActor(g),'p3');
 mafia.apply(g,'p3',{t:'nightAction',target:'p5'});assert.equal(g.phase,'day');assert.equal(mafia.nextLocalActor(g),'p1');
}
{
 const g=roleFixture();g.seats.find(p=>p.id==='p4').alive=false;g.seats.find(p=>p.id==='p5').alive=false;g.phase='day';g.day=1;
 for(const id of ['p1','p2','p3'])mafia.apply(g,id,{t:'vote',target:id==='p2'?'p1':'p2'});
 assert.equal(g.winner,'werewolves','pack wins when it reaches parity with the village');
}
assert.throws(()=>mafia.createGame({seats:[{id:'a'},{id:'b'},{id:'c'},{id:'d'}]}),/5 to 12/);
assert.throws(()=>mk(13),/5 to 12/);
console.log('Mafia / Werewolf unit tests passed.');
