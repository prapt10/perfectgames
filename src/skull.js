'use strict';
/* Skull-inspired bluffing game: hidden rose/skull discs, auction, reveal and bust. */
const MIN_PLAYERS=3,MAX_PLAYERS=6,ROSES=3,SKULLS=1,TARGET_WINS=2;
const shuffle=a=>{const b=a.slice();for(let i=b.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[b[i],b[j]]=[b[j],b[i]];}return b;};
const player=(p,i)=>({id:p.id,name:p.name,alive:true,seat:i,score:0});
function createGame({seats},now=Date.now()){
 if(!Array.isArray(seats)||seats.length<MIN_PLAYERS||seats.length>MAX_PLAYERS)throw new Error(`Skull needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
 const players=seats.map(player),hands=Object.fromEntries(players.map(p=>[p.id,shuffle([...Array(ROSES).fill('rose'),...Array(SKULLS).fill('skull')])])),turn=players[Math.random()*players.length|0].id;
 return{phase:'placement',round:1,seats:players,hands,piles:Object.fromEntries(players.map(p=>[p.id,[]])),turn,bidder:null,highBid:0,bidTurn:null,passed:{},revealed:[],roseCount:0,penaltyChooser:null,penaltyVictim:null,lastChallenge:null,privateLosses:{},winner:null,winReason:null,startedAt:now,moveNo:0};
}
const seat=(s,id)=>s.seats.find(p=>p.id===id);
const live=s=>s.seats.filter(p=>p.alive);
const tableCount=s=>Object.values(s.piles).reduce((n,p)=>n+p.length,0);
function nextLive(s,id){const i=s.seats.findIndex(p=>p.id===id);for(let d=1;d<=s.seats.length;d++){const p=s.seats[(i+d+s.seats.length)%s.seats.length];if(p.alive)return p.id;}return null;}
function nextBidder(s,from){const i=s.seats.findIndex(p=>p.id===from);for(let d=1;d<=s.seats.length;d++){const p=s.seats[(i+d+s.seats.length)%s.seats.length];if(p.alive&&p.id!==s.bidder&&!s.passed[p.id])return p.id;}return null;}
function restoreTable(s){for(const p of s.seats){const pile=s.piles[p.id]||[];s.hands[p.id].push(...pile);s.piles[p.id]=[];}for(const c of s.revealed)s.hands[c.ownerId].push(c.card);}
function challengeRecord(s,success,hit=null){return{round:s.round,bid:s.highBid,bidder:s.bidder,bidderName:seat(s,s.bidder)?.name||'Player',success,hit:hit?{ownerId:hit.ownerId,ownerName:seat(s,hit.ownerId)?.name||'Player',card:hit.card}:null,revealed:s.revealed.map(c=>({ownerId:c.ownerId,ownerName:seat(s,c.ownerId)?.name||'Player',card:c.card}))};}
function beginNext(s,starter){s.round++;s.phase='placement';s.turn=starter;s.bidder=null;s.highBid=0;s.bidTurn=null;s.passed={};s.revealed=[];s.roseCount=0;s.penaltyChooser=null;s.penaltyVictim=null;s.piles=Object.fromEntries(s.seats.map(p=>[p.id,[]]));s.moveNo++;}
function finish(s,winner,reason){s.phase='over';s.winner=winner;s.winReason=reason;s.bidTurn=null;s.penaltyChooser=null;s.moveNo++;}
function closeAuction(s,from){const next=nextBidder(s,from);if(next){s.bidTurn=next;}else{s.phase='reveal';s.bidTurn=null;s.moveNo++;}}
function resolveSuccess(s){const record=challengeRecord(s,true);s.lastChallenge=record;const winner=s.bidder;restoreTable(s);seat(s,winner).score++;
 if(seat(s,winner).score>=TARGET_WINS){finish(s,winner,`${seat(s,winner).name} wins ${TARGET_WINS} challenges and takes the game!`);return;}
 beginNext(s,winner);
}
function revealCard(s,ownerId){const pile=s.piles[ownerId],card=pile.pop();const item={ownerId,card};s.revealed.push(item);if(card==='skull'){s.lastChallenge=challengeRecord(s,false,item);restoreTable(s);s.phase='penalty';s.penaltyVictim=s.bidder;s.penaltyChooser=ownerId;s.bidTurn=null;s.moveNo++;return;}
 s.roseCount++;if(s.roseCount>=s.highBid){resolveSuccess(s);return;}
 if(s.piles[s.bidder].length===0){s.phase='reveal';s.bidTurn=null;}s.moveNo++;
}
function apply(s,id,a={}){
 if(s.phase==='over')return{ok:false,error:'This game has ended.'};
 const p=seat(s,id);if(!p||!p.alive)return{ok:false,error:'Only living players may act.'};
 if(s.phase==='placement'){
  if(id!==s.turn)return{ok:false,error:'It is not your turn.'};
  if(a.t==='play'){
   if(!['rose','skull'].includes(a.card))return{ok:false,error:'Choose a rose or skull.'};
   const i=s.hands[id].indexOf(a.card);if(i<0)return{ok:false,error:'You do not have that disc in your hand.'};
   s.hands[id].splice(i,1);s.piles[id].push(a.card);s.turn=nextLive(s,id);s.moveNo++;return{ok:true};
  }
  if(a.t==='bid'){
   const amount=Number(a.amount);if(!Number.isInteger(amount)||amount<1||amount>tableCount(s))return{ok:false,error:`Bid between 1 and ${tableCount(s)} roses.`};
   s.phase='bidding';s.bidder=id;s.highBid=amount;s.passed={};closeAuction(s,id);s.moveNo++;return{ok:true};
  }
  return{ok:false,error:'Play one disc or start the bidding.'};
 }
 if(s.phase==='bidding'){
  if(id!==s.bidTurn)return{ok:false,error:'Wait for your bidding turn.'};
  if(a.t==='pass'){s.passed[id]=true;closeAuction(s,id);s.moveNo++;return{ok:true};}
  if(a.t==='raise'){
   const amount=Number(a.amount);if(!Number.isInteger(amount)||amount<=s.highBid||amount>tableCount(s))return{ok:false,error:`Raise above ${s.highBid}, up to ${tableCount(s)}.`};
   s.highBid=amount;s.bidder=id;s.passed[id]=false;closeAuction(s,id);s.moveNo++;return{ok:true};
  }
  return{ok:false,error:'Raise the bid or pass.'};
 }
 if(s.phase==='reveal'){
  if(id!==s.bidder)return{ok:false,error:'Only the highest bidder reveals cards.'};
  let ownerId;
  if(s.piles[id].length)ownerId=id;
  else{ownerId=String(a.target||'');const target=seat(s,ownerId);if(!target||!target.alive||ownerId===id||!s.piles[ownerId]?.length)return{ok:false,error:'Choose a living player with a face-down disc.'};}
  revealCard(s,ownerId);return{ok:true};
 }
 if(s.phase==='penalty'){
  if(id!==s.penaltyChooser)return{ok:false,error:'Wait for the skull owner to choose a disc to lose.'};
  if(a.t!=='discard')return{ok:false,error:'Choose one of the bidder’s discs to remove.'};
  const hand=s.hands[s.penaltyVictim],idx=Number(a.index);if(!Number.isInteger(idx)||idx<0||idx>=hand.length)return{ok:false,error:'Choose a valid disc.'};
  const victim=s.penaltyVictim,lost=hand.splice(idx,1)[0];s.privateLosses[victim]=lost;const loser=seat(s,victim);loser.alive=hand.length>0;s.lastChallenge.loserId=victim;s.lastChallenge.loserName=loser.name;
  const left=live(s);if(left.length<=1){finish(s,left[0]?.id||s.penaltyChooser,left[0]?`${left[0].name} is the last player standing.`:'The last disc is lost.');return{ok:true};}
  const starter=loser.alive?victim:nextLive(s,victim);beginNext(s,starter);return{ok:true};
 }
 return{ok:false,error:'Unknown game phase.'};
}
function localActor(s){if(s.phase==='placement')return s.turn;if(s.phase==='bidding')return s.bidTurn;if(s.phase==='reveal')return s.bidder;if(s.phase==='penalty')return s.penaltyChooser;return null;}
function publicState(s,viewerId,local=false){
 const own=s.hands[viewerId]||[];
 const out={phase:s.phase,round:s.round,seats:s.seats.map(p=>({id:p.id,name:p.name,alive:p.alive,score:p.score,handCount:s.hands[p.id].length,pileCount:s.piles[p.id].length})),you:viewerId,turn:s.turn,bidder:s.bidder,bidderName:seat(s,s.bidder)?.name||null,highBid:s.highBid,bidTurn:s.bidTurn,passed:Object.keys(s.passed).filter(id=>s.passed[id]),revealed:s.revealed.map(c=>({ownerId:c.ownerId,ownerName:seat(s,c.ownerId)?.name||'Player',card:c.card})),roseCount:s.roseCount,tableCount:tableCount(s),penaltyChooser:s.penaltyChooser,penaltyChooserName:seat(s,s.penaltyChooser)?.name||null,penaltyVictim:s.penaltyVictim,penaltyVictimName:seat(s,s.penaltyVictim)?.name||null,lastChallenge:s.lastChallenge?JSON.parse(JSON.stringify(s.lastChallenge)):null,privateLoss:s.privateLosses[viewerId]||null,winner:s.winner,winReason:s.winReason,moveNo:s.moveNo,ownCards:own.slice(),winnerCards:s.phase==='over'?Object.fromEntries(s.seats.map(p=>[p.id,s.hands[p.id].slice()])):null};
 if(local){out.localHands=Object.fromEntries(s.seats.map(p=>[p.id,s.hands[p.id].slice()]));out.localActor=localActor(s);}
 return out;
}
module.exports={MIN_PLAYERS,MAX_PLAYERS,ROSES,SKULLS,TARGET_WINS,createGame,apply,publicState,localActor,tableCount,nextLive};
