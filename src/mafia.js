'use strict';
/* Mafia / Werewolf: hidden teams, simultaneous private night actions, secret ballots. */
const MIN_PLAYERS = 5, MAX_PLAYERS = 12;
const shuffle = a => { const b = a.slice(); for (let i=b.length-1;i>0;i--) { const j=Math.random()*(i+1)|0; [b[i],b[j]]=[b[j],b[i]]; } return b; };
const roleFor = n => n >= 10 ? { wolves: 3 } : n >= 7 ? { wolves: 2 } : { wolves: 1 };
const roleLabel = role => ({ werewolf:'Werewolf', seer:'Seer', doctor:'Doctor', villager:'Villager' }[role] || role);
function createGame({seats}, now=Date.now()) {
 if (!Array.isArray(seats) || seats.length<MIN_PLAYERS || seats.length>MAX_PLAYERS) throw new Error(`Mafia needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
 const players=seats.map((p,i)=>({id:p.id,name:p.name,alive:true,seat:i,isBot:!!p.isBot}));
 const setup=roleFor(players.length), roleList=Array(setup.wolves).fill('werewolf').concat(['seer','doctor'],Array(players.length-setup.wolves-2).fill('villager'));
 shuffle(roleList).forEach((role,i)=>{ players[i].role=role; });
 return {phase:'night',night:1,day:0,seats:players,roles:Object.fromEntries(players.map(p=>[p.id,p.role])),nightActions:{},votes:{},lastNight:null,lastVote:null,visions:Object.fromEntries(players.map(p=>[p.id,[]])),winner:null,winReason:null,startedAt:now,moveNo:0,log:[]};
}
const alive = s => s.seats.filter(p=>p.alive);
const byId = (s,id) => s.seats.find(p=>p.id===id);
const wolves = s => alive(s).filter(p=>s.roles[p.id]==='werewolf');
const requiredNightActors = s => alive(s).filter(p=>['werewolf','seer','doctor'].includes(s.roles[p.id]));
function finish(s,winner,reason) { s.phase='over';s.winner=winner;s.winReason=reason;s.moveNo++; }
function checkWin(s) {
 const living=alive(s), wolfCount=living.filter(p=>s.roles[p.id]==='werewolf').length, townCount=living.length-wolfCount;
 if (!wolfCount) { finish(s,'village','The village has eliminated every werewolf.'); return true; }
 if (wolfCount>=townCount) { finish(s,'werewolves','The werewolves now control the village.'); return true; }
 return false;
}
function allNightDone(s) { return requiredNightActors(s).every(p=>s.nightActions[p.id]); }
function resolveNight(s) {
 const activeWolves=wolves(s), counts={};
 activeWolves.forEach(p=>{const target=s.nightActions[p.id]?.target;if(target)counts[target]=(counts[target]||0)+1;});
 let victim=null;
 if(Object.keys(counts).length){const high=Math.max(...Object.values(counts));const picks=Object.keys(counts).filter(id=>counts[id]===high);victim=picks[Math.random()*picks.length|0];}
 const doctor=alive(s).find(p=>s.roles[p.id]==='doctor');
 const protectedId=doctor?s.nightActions[doctor.id]?.target:null;
 let killed=null;
 if(victim&&victim!==protectedId){const p=byId(s,victim);if(p?.alive){p.alive=false;killed=p.id;}}
 const fallen=killed?byId(s,killed):null;
 s.lastNight={night:s.night,killed,protected:!!(victim&&victim===protectedId),role:killed?s.roles[killed]:null};
 s.nightActions={};s.votes={};
 if(checkWin(s)) return;
 s.phase='day';s.day++;s.moveNo++;
}
function apply(s,seatId,a={}) {
 if(s.phase==='over')return{ok:false,error:'This game has ended.'};
 const p=byId(s,seatId);if(!p||!p.alive)return{ok:false,error:'Only living players may act.'};
 if(s.phase==='night'){
  if(a.t!=='nightAction')return{ok:false,error:'Night actions are only available during the night.'};
  const role=s.roles[seatId];if(!['werewolf','seer','doctor'].includes(role))return{ok:false,error:'Your role has no action tonight.'};
  if(s.nightActions[seatId])return{ok:false,error:'You have already acted this night.'};
  const target=byId(s,String(a.target||''));if(!target||!target.alive)return{ok:false,error:'Choose a living player.'};
  if(role==='werewolf'&&s.roles[target.id]==='werewolf')return{ok:false,error:'Werewolves must choose someone outside their pack.'};
  if(role==='seer'&&target.id===seatId)return{ok:false,error:'Choose another player to investigate.'};
  s.nightActions[seatId]={target:target.id};
  if(role==='seer')s.visions[seatId].push({night:s.night,id:target.id,name:target.name,alignment:s.roles[target.id]==='werewolf'?'werewolf':'village'});
  s.moveNo++;
  if(allNightDone(s))resolveNight(s);
  return{ok:true};
 }
 if(s.phase==='day'){
  if(a.t!=='vote')return{ok:false,error:'Cast your ballot during the day.'};
  if(s.votes[seatId]!==undefined)return{ok:false,error:'You have already voted today.'};
  const target=a.target==null||a.target==='abstain'?null:byId(s,String(a.target));
  if(a.target!=null&&a.target!=='abstain'&&(!target||!target.alive||target.id===seatId))return{ok:false,error:'Vote for another living player, or abstain.'};
  s.votes[seatId]=target?.id||null;s.moveNo++;
  if(alive(s).every(x=>s.votes[x.id]!==undefined))resolveDay(s);
  return{ok:true};
 }
 return{ok:false,error:'Unknown phase.'};
}
function resolveDay(s) {
 const totals={};Object.values(s.votes).forEach(id=>{if(id)totals[id]=(totals[id]||0)+1;});
 const max=Object.keys(totals).length?Math.max(...Object.values(totals)):0;
 const top=max?Object.keys(totals).filter(id=>totals[id]===max):[];
 const abstentions=Object.values(s.votes).filter(x=>!x).length;
 const eliminated=top.length===1&&max>abstentions?top[0]:null;
 if(eliminated){byId(s,eliminated).alive=false;}
 const tally=Object.fromEntries(Object.entries(totals).map(([id,count])=>[id,{name:byId(s,id)?.name||'Player',count}]));
 s.lastVote={eliminated,tie:top.length>1||(max>0&&max===abstentions),tally,abstentions,role:eliminated?s.roles[eliminated]:null};
 s.votes={};
 if(checkWin(s))return;
 s.phase='night';s.night++;s.moveNo++;
}
function nextLocalActor(s) {
 if(s.phase==='night')return requiredNightActors(s).find(p=>!s.nightActions[p.id])?.id||null;
 if(s.phase==='day')return alive(s).find(p=>s.votes[p.id]===undefined)?.id||null;
 return null;
}
function publicState(s,viewerId,local=false) {
 const me=byId(s,viewerId),role=me?s.roles[viewerId]:null;
 const revealedRoles={};s.seats.forEach(p=>{if(!p.alive||s.phase==='over')revealedRoles[p.id]=s.roles[p.id];});
 const result={phase:s.phase,night:s.night,day:s.day,seats:s.seats.map(p=>({id:p.id,name:p.name,alive:p.alive,role:revealedRoles[p.id]||null})),you:viewerId,aliveCount:alive(s).length,
  role:role||null,alignment:role==='werewolf'?'werewolf':role?'village':null,alive:!!me?.alive,nightActionSubmitted:!!s.nightActions[viewerId],voteSubmitted:s.votes[viewerId]!==undefined,
  lastNight:s.lastNight?{night:s.lastNight.night,killed:s.lastNight.killed,role:s.lastNight.role}:null,lastVote:s.lastVote?{...s.lastVote}:null,privateVision:s.visions[viewerId]?.slice()||[],wolfMates:role==='werewolf'?wolves(s).filter(p=>p.id!==viewerId).map(p=>({id:p.id,name:p.name})):[],
  winner:s.winner,winReason:s.winReason,revealedRoles:s.phase==='over'?{...s.roles}:revealedRoles,moveNo:s.moveNo};
 if(local){result.localRoles=Object.fromEntries(s.seats.map(p=>[p.id,{role:s.roles[p.id],alignment:s.roles[p.id]==='werewolf'?'werewolf':'village',alive:p.alive,vision:s.visions[p.id]?.slice()||[]} ]));result.localActor=nextLocalActor(s);result.nightProgress=Object.keys(s.nightActions).length;result.voteProgress=Object.keys(s.votes).length;}
 if(s.phase==='day'&&s.lastVote)result.lastVote={...s.lastVote,tally:{...s.lastVote.tally}};
 return result;
}
module.exports={MIN_PLAYERS,MAX_PLAYERS,createGame,apply,publicState,checkWin,resolveNight,resolveDay,nextLocalActor,roleLabel};
