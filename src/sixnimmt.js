'use strict';
/* 6 nimmt! / Take 5: simultaneous card selection and bullhead scoring. */
const MIN_PLAYERS=2,MAX_PLAYERS=10,HAND_SIZE=10,END_SCORE=66;
const bulls=n=>n===55?7:n%11===0?5:n%10===0?3:n%5===0?2:1;
const shuffle=a=>{const b=a.slice();for(let i=b.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[b[i],b[j]]=[b[j],b[i]];}return b;};
function createGame({seats},now=Date.now()){
 if(!Array.isArray(seats)||seats.length<MIN_PLAYERS||seats.length>MAX_PLAYERS)throw new Error(`6 nimmt! needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
 const s={phase:'choose',seats:seats.map((p,i)=>({id:p.id,name:p.name,seat:i,score:0})),hands:{},rows:[],choices:{},queue:[],pending:null,played:[],round:1,turnNo:1,roundResult:null,winner:null,winReason:null,startedAt:now,moveNo:0};
 deal(s);return s;
}
function deal(s){const deck=shuffle(Array.from({length:104},(_,i)=>i+1));s.hands=Object.fromEntries(s.seats.map(p=>[p.id,deck.splice(0,HAND_SIZE).sort((a,b)=>a-b)]));s.rows=Array.from({length:4},()=>[{n:deck.pop(),by:null}]);s.choices={};s.queue=[];s.pending=null;s.played=[];s.phase='choose';s.turnNo=1;s.moveNo++;}
function byId(s,id){return s.seats.find(p=>p.id===id);}
function scoreRows(rows){return rows.flat().reduce((n,c)=>n+bulls(c.n),0);}
function takeRow(s,playerId,rowIndex,card){const old=s.rows[rowIndex];const lost=scoreRows([old]);byId(s,playerId).score+=lost;s.rows[rowIndex]=[{n:card,by:playerId}];s.played.push({id:playerId,name:byId(s,playerId).name,card,action:'took',row:rowIndex+1,cards:old.map(c=>c.n),bullheads:lost});}
function finishHand(s){const scores=s.seats.map(p=>({id:p.id,name:p.name,score:p.score}));const reached=s.seats.some(p=>p.score>=END_SCORE);let winner=null;if(reached){const low=Math.min(...s.seats.map(p=>p.score));winner=s.seats.filter(p=>p.score===low).map(p=>p.id);s.phase='over';s.winnerIds=winner.slice();s.winner=winner[0];s.winReason=`${s.seats.filter(p=>winner.includes(p.id)).map(p=>p.name).join(' and ')} finish with the lowest bullhead score.`;}
 s.roundResult={round:s.round,scores,roundScores:Object.fromEntries(s.seats.map(p=>[p.id,p.score]))};s.moveNo++;
 if(!reached){s.round++;deal(s);}
}
function finishResolution(s){s.choices={};s.queue=[];s.pending=null;s.phase='choose';s.turnNo++;s.moveNo++;if(s.seats.every(p=>s.hands[p.id].length===0))finishHand(s);}
function continueResolution(s){while(s.queue.length){const entry=s.queue.shift(),player=byId(s,entry.id),card=entry.card;if(!player)return;
 const hand=s.hands[player.id],i=hand.indexOf(card);if(i>=0)hand.splice(i,1);
 const legal=[];s.rows.forEach((row,ri)=>{const last=row[row.length-1].n;if(last<card)legal.push({ri,last});});
 if(!legal.length){s.pending={id:player.id,card,reason:'low'};s.phase='chooseRow';s.moveNo++;return;}
 legal.sort((a,b)=>b.last-a.last);const {ri}=legal[0],row=s.rows[ri];
 if(row.length>=5)takeRow(s,player.id,ri,card);else{row.push({n:card,by:player.id});s.played.push({id:player.id,name:player.name,card,action:'placed',row:ri+1});}
 s.moveNo++;
 }
 finishResolution(s);
}
function localActor(s){if(s.phase==='choose')return s.seats.find(p=>s.hands[p.id].length&&s.choices[p.id]===undefined)?.id||null;if(s.phase==='chooseRow')return s.pending?.id||null;return null;}
function apply(s,id,a={}){
 if(s.phase==='over')return{ok:false,error:'This game has ended.'};
 const p=byId(s,id);if(!p)return{ok:false,error:'Player not found.'};
 if(s.phase==='choose'){
  if(s.choices[id]!==undefined)return{ok:false,error:'Your card is already locked in.'};
  const n=Number(a.card);if(!Number.isInteger(n)||!s.hands[id].includes(n))return{ok:false,error:'Choose a card from your hand.'};
  s.choices[id]=n;s.moveNo++;
  if(s.seats.every(x=>s.choices[x.id]!==undefined)){s.phase='resolving';s.queue=s.seats.map(x=>({id:x.id,card:s.choices[x.id]})).sort((x,y)=>x.card-y.card);s.played=[];continueResolution(s);}
  return{ok:true};
 }
 if(s.phase==='chooseRow'){
  if(s.pending?.id!==id)return{ok:false,error:'Only the player who played the lowest card chooses a row.'};
  const ri=Number(a.row);if(!Number.isInteger(ri)||ri<0||ri>3)return{ok:false,error:'Choose one of the four rows.'};
  const {card}=s.pending;s.pending=null;takeRow(s,id,ri,card);s.moveNo++;continueResolution(s);return{ok:true};
 }
 return{ok:false,error:'Wait for the current cards to resolve.'};
}
function publicState(s,viewerId,local=false){const out={phase:s.phase,seats:s.seats.map(p=>({id:p.id,name:p.name,score:p.score,handCount:s.hands[p.id]?.length||0})),you:viewerId,rows:s.rows.map(r=>r.map(c=>({...c}))),hand:s.hands[viewerId]?.slice()||[],submitted:s.choices[viewerId]!==undefined,submittedIds:Object.keys(s.choices),phaseActor:s.phase==='chooseRow'?s.pending?.id:null,pending:s.pending?{...s.pending,name:byId(s,s.pending.id)?.name}:null,played:s.played.map(x=>({...x,cards:x.cards?.slice()})),round:s.round,turnNo:s.turnNo,roundResult:s.roundResult?JSON.parse(JSON.stringify(s.roundResult)):null,winner:s.winner,winnerName:s.seats.find(p=>p.id===s.winner)?.name||null,winnerIds:s.phase==='over'?s.seats.filter(p=>p.score===Math.min(...s.seats.map(x=>x.score))).map(p=>p.id):null,winReason:s.winReason,endScore:END_SCORE,moveNo:s.moveNo};if(local){out.localHands=Object.fromEntries(s.seats.map(p=>[p.id,s.hands[p.id].slice()]));out.localActor=localActor(s);}return out;}
module.exports={MIN_PLAYERS,MAX_PLAYERS,HAND_SIZE,END_SCORE,bulls,createGame,apply,publicState,localActor,deal};
