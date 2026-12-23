'use strict';
/* Love Letter-style deduction game with private hands and favor-token rounds. */
const MIN_PLAYERS=2,MAX_PLAYERS=6;
const CARD_DEFS=[['guard',5,1],['priest',2,2],['baron',2,3],['handmaid',2,4],['prince',2,5],['king',1,6],['countess',1,7],['princess',1,8]];
const CARDS=CARD_DEFS.flatMap(([name,count,value])=>Array(count).fill(0).map((_,i)=>({name,value,copy:i+1})));
const LABEL={guard:'Guard',priest:'Priest',baron:'Baron',handmaid:'Handmaid',prince:'Prince',king:'King',countess:'Countess',princess:'Princess'};
const THRESHOLD=n=>n===2?7:n===3?5:n===4?4:3;
const shuffle=a=>{const b=a.slice();for(let i=b.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[b[i],b[j]]=[b[j],b[i]];}return b;};
function createGame({seats},now=Date.now()){
 if(!Array.isArray(seats)||seats.length<MIN_PLAYERS||seats.length>MAX_PLAYERS)throw new Error(`Love Letter needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players.`);
 const s={phase:'play',seats:seats.map((p,i)=>({id:p.id,name:p.name,seat:i,alive:true,score:0,protected:false})),hands:{},deck:[],reserve:null,removed:[],discarded:[],revealedHands:{},privateLooks:{},turn:null,round:1,threshold:THRESHOLD(seats.length),lastAction:null,lastRound:null,winnerIds:[],winner:null,winReason:null,nextStarter:null,startedAt:now,moveNo:0};
 startRound(s,seats[Math.random()*seats.length|0].id);return s;
}
const byId=(s,id)=>s.seats.find(p=>p.id===id);
const alive=s=>s.seats.filter(p=>p.alive);
const nextLive=(s,id)=>{const i=s.seats.findIndex(p=>p.id===id);for(let d=1;d<=s.seats.length;d++){const p=s.seats[(i+d+s.seats.length)%s.seats.length];if(p.alive)return p.id;}return null;};
const drawCard=s=>{if(s.deck.length)return s.deck.pop();const card=s.reserve;s.reserve=null;return card||null;};
function startRound(s,starter){let deck=shuffle(CARDS.map(c=>c.name));s.reserve=deck.pop();s.removed=s.seats.length===2?deck.splice(0,3):[];s.deck=deck;s.hands=Object.fromEntries(s.seats.map(p=>[p.id,[s.deck.pop()]]));s.discarded=[];s.revealedHands={};s.privateLooks={};s.seats.forEach(p=>{p.alive=true;p.protected=false;});s.turn=starter||s.seats[0].id;const p=byId(s,s.turn);p.protected=false;const card=drawCard(s);if(card)s.hands[s.turn].push(card);s.phase='play';s.lastAction=null;s.nextStarter=null;s.moveNo++;}
function addDiscard(s,id,card,why){s.discarded.push({id,name:byId(s,id)?.name||'Player',card,why});}
function revealAndEliminate(s,id,reason){const p=byId(s,id);if(!p||!p.alive)return;const cards=s.hands[id].slice();s.revealedHands[id]=cards.slice();cards.forEach(c=>addDiscard(s,id,c,reason));s.hands[id]=[];p.alive=false;p.protected=false;}
function endRound(s,lastActor){const living=alive(s);let winners=[],high=-1;
 if(living.length===1){winners=[living[0].id];high=s.hands[living[0].id]?.[0]?CARD_DEFS.find(x=>x[0]===s.hands[living[0].id][0])?.[2]||0:0;}
 else{for(const p of living){const value=CARD_DEFS.find(x=>x[0]===s.hands[p.id]?.[0])?.[2]||0;if(value>high){high=value;winners=[p.id];}else if(value===high)winners.push(p.id);}}
 winners.forEach(id=>{byId(s,id).score++;});s.lastRound={round:s.round,winners:winners.slice(),winnerNames:winners.map(id=>byId(s,id).name),highCard:high,hands:Object.fromEntries(s.seats.map(p=>[p.id,(s.hands[p.id]||[]).slice()])),soleSurvivor:living.length===1};s.nextStarter=nextLive(s,winners[0]||lastActor||s.seats[0].id)||s.seats[0].id;
 const top=Math.max(...s.seats.map(p=>p.score));if(top>=s.threshold){s.winnerIds=s.seats.filter(p=>p.score===top).map(p=>p.id);s.winner=s.winnerIds[0];s.winReason=`${s.winnerIds.map(id=>byId(s,id).name).join(' and ')} reach ${top} favor token${top===1?'':'s'} and win.`;s.phase='over';}else s.phase='roundOver';s.moveNo++;}
function advance(s,from){if(alive(s).length<=1||s.deck.length===0){endRound(s,from);return;}const id=nextLive(s,from);if(!id){endRound(s,from);return;}s.turn=id;const p=byId(s,id);p.protected=false;const card=drawCard(s);if(card)s.hands[id].push(card);s.moveNo++;}
function eligible(s,actor,includeSelf=false){return alive(s).filter(p=>(includeSelf||p.id!==actor)&&!p.protected);}
function apply(s,id,a={}){
 if(s.phase==='over')return{ok:false,error:'The game has ended.'};
 if(s.phase==='roundOver'){
  if(a.t!=='nextRound')return{ok:false,error:'The round is over; wait for the next deal.'};
  s.round++;startRound(s,s.nextStarter);return{ok:true};
 }
 if(s.phase!=='play')return{ok:false,error:'Wait for the current turn.'};
 if(s.turn!==id)return{ok:false,error:'It is not your turn.'};
 const p=byId(s,id);if(!p?.alive)return{ok:false,error:'Only living players may play.'};
 const hand=s.hands[id];if(!Array.isArray(hand)||hand.length!==2)return{ok:false,error:'Your hand is not ready.'};
 const card=String(a.card||'');if(!hand.includes(card))return{ok:false,error:'Choose a card from your hand.'};
 if(hand.includes('countess')&&(hand.includes('prince')||hand.includes('king'))&&card!=='countess')return{ok:false,error:'You must play the Countess while holding a Prince or King.'};
 const targetId=a.target==null?'':String(a.target),target=targetId?byId(s,targetId):null;
 if(['guard','priest','baron','king'].includes(card)){
  const targets=eligible(s,id);
  if(targetId&&(!target||!target.alive||target.id===id||target.protected))return{ok:false,error:'Choose an unprotected opponent.'};
  if(!targetId&&targets.length)return{ok:false,error:'Choose an unprotected opponent.'};
 }
 if(card==='guard'&&targetId&&!['priest','baron','handmaid','prince','king','countess','princess'].includes(String(a.guess||'')))return{ok:false,error:'Choose a card to guess (not Guard).'};
 if(card==='prince'&&targetId&&(!target||!target.alive||(target.id!==id&&target.protected)))return{ok:false,error:'Choose yourself or an unprotected player.'};
 hand.splice(hand.indexOf(card),1);addDiscard(s,id,card,'played');let text=`${p.name} played ${LABEL[card]}.`;
 if(card==='guard'){
  const guess=String(a.guess||'');
  if(targetId&&s.hands[targetId][0]===guess){text+=` ${target.name} was correctly guessed and eliminated.`;revealAndEliminate(s,targetId,'guard reveal');}else if(targetId)text+=` ${target.name} was not ${LABEL[guess]||'that card'}.`;
 }else if(card==='priest'){
  if(targetId){s.privateLooks[id]={round:s.round,id:targetId,name:target.name,card:s.hands[targetId][0]};text+=` ${target.name} was visited by the Priest.`;}
 }else if(card==='baron'){
  if(targetId){const mine=CARD_DEFS.find(x=>x[0]===s.hands[id][0])[2],theirs=CARD_DEFS.find(x=>x[0]===s.hands[targetId][0])[2];if(mine>theirs){text+=` ${target.name} loses the comparison.`;revealAndEliminate(s,targetId,'baron comparison');}else if(mine<theirs){text+=` ${p.name} loses the comparison.`;revealAndEliminate(s,id,'baron comparison');}else text+=` The hands tie.`;}
 }else if(card==='handmaid'){
  p.protected=true;text+=` ${p.name} is protected until their next turn.`;
 }else if(card==='prince'){
  const princeTarget=targetId?target:p;
  const tossed=s.hands[princeTarget.id][0];addDiscard(s,princeTarget.id,tossed,'prince');s.hands[princeTarget.id]=[];
  if(tossed==='princess'){s.revealedHands[princeTarget.id]=['princess'];princeTarget.alive=false;princeTarget.protected=false;text+=` ${princeTarget.name} discarded the Princess and is out.`;}
  else{const newCard=drawCard(s);if(newCard)s.hands[princeTarget.id]=[newCard];text+=` ${princeTarget.name} discarded a card and drew a new one.`;}
 }else if(card==='king'){
  if(targetId){const tmp=s.hands[id];s.hands[id]=s.hands[targetId];s.hands[targetId]=tmp;text+=` ${p.name} and ${target.name} exchanged hands.`;}
 }else if(card==='princess'){
  const tossed=s.hands[id][0];if(tossed)addDiscard(s,id,tossed,'princess discard');s.hands[id]=[];s.revealedHands[id]=tossed?[tossed,'princess']:['princess'];p.alive=false;p.protected=false;text+=` ${p.name} discarded the Princess and is out.`;
 }
 s.lastAction={text,playerId:id,card,targetId:targetId||null,round:s.round};s.moveNo++;
 if(alive(s).length<=1||s.deck.length===0)endRound(s,id);else advance(s,id);
 return{ok:true};
}
function localActor(s){return s.phase==='play'?s.turn:null;}
function publicState(s,viewerId,local=false){const known={};s.seats.forEach(p=>{if(s.revealedHands[p.id])known[p.id]=s.revealedHands[p.id].slice();});if(s.phase==='roundOver'||s.phase==='over')s.seats.forEach(p=>{known[p.id]=(s.hands[p.id]||[]).slice();});
 const out={phase:s.phase,round:s.round,turn:s.turn,seats:s.seats.map(p=>({id:p.id,name:p.name,alive:p.alive,score:p.score,protected:p.protected,handCount:s.hands[p.id]?.length||0,revealedHand:known[p.id]||null})),you:viewerId,hand:s.hands[viewerId]?.slice()||[],privateLook:s.privateLooks[viewerId]?{...s.privateLooks[viewerId]}:null,deckCount:s.deck.length,discarded:s.discarded.map(x=>({...x})),removed:s.removed.slice(),lastAction:s.lastAction?{...s.lastAction}:null,lastRound:s.lastRound?JSON.parse(JSON.stringify(s.lastRound)):null,threshold:s.threshold,winner:s.winner,winnerIds:s.phase==='over'?s.winnerIds.slice():null,winnerNames:s.winnerIds.map(id=>byId(s,id)?.name||'Player'),winReason:s.winReason,nextStarter:s.nextStarter,moveNo:s.moveNo};
 if(local){out.localHands=Object.fromEntries(s.seats.map(p=>[p.id,(s.hands[p.id]||[]).slice()]));out.localPrivateLooks=JSON.parse(JSON.stringify(s.privateLooks));out.localActor=localActor(s);}
 return out;
}
module.exports={MIN_PLAYERS,MAX_PLAYERS,CARD_DEFS,CARDS,THRESHOLD,LABEL,createGame,apply,publicState,localActor,startRound,advance};
