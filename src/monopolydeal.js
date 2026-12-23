'use strict';
/* Monopoly Deal: compact 110-card deal-making game engine. */

const FAMILIES = {
  brown: { name: 'Brown', size: 2, rent: [1, 2], cash: 1, properties: ['Old Kent Road', 'Whitechapel Road'] },
  lightblue: { name: 'Light Blue', size: 3, rent: [1, 2, 3], cash: 1, properties: ['The Angel Islington', 'Euston Road', 'Pentonville Road'] },
  pink: { name: 'Pink', size: 3, rent: [1, 2, 4], cash: 2, properties: ['Pall Mall', 'Whitehall', 'Northumberland Avenue'] },
  orange: { name: 'Orange', size: 3, rent: [1, 3, 5], cash: 2, properties: ['Bow Street', 'Marlborough Street', 'Vine Street'] },
  red: { name: 'Red', size: 3, rent: [2, 3, 6], cash: 3, properties: ['Strand', 'Fleet Street', 'Trafalgar Square'] },
  yellow: { name: 'Yellow', size: 3, rent: [2, 4, 6], cash: 3, properties: ['Leicester Square', 'Coventry Street', 'Piccadilly'] },
  green: { name: 'Green', size: 3, rent: [2, 4, 7], cash: 4, properties: ['Regent Street', 'Oxford Street', 'Bond Street'] },
  darkblue: { name: 'Dark Blue', size: 2, rent: [3, 8], cash: 4, properties: ['Park Lane', 'Mayfair'] },
  railroad: { name: 'Railroad', size: 4, rent: [1, 2, 3, 4], cash: 2, properties: ['Kings Cross Station', 'Marylebone Station', 'Fenchurch Street Station', 'Liverpool Street Station'] },
  utility: { name: 'Utility', size: 2, rent: [1, 2], cash: 2, properties: ['Electric Company', 'Water Works'] },
};
const FAMILY_KEYS = Object.keys(FAMILIES);
const COLORS = { brown:'#9b633d', lightblue:'#72c5e6', pink:'#df70ad', orange:'#f29b43', red:'#e95154', yellow:'#e7c844', green:'#4eae74', darkblue:'#4e70c7', railroad:'#596272', utility:'#8b81c8' };
const RENT_PAIRS = [
  { colors:['brown','lightblue'], count:2 }, { colors:['pink','orange'], count:2 },
  { colors:['red','yellow'], count:2 }, { colors:['darkblue','green'], count:2 },
  { colors:['railroad','utility'], count:2 }, { colors:FAMILY_KEYS, count:3, all:true },
];
let uidCounter = 1;
const uid = () => 'md' + uidCounter++;
const copy = x => JSON.parse(JSON.stringify(x));
const moneyCard = (value, title) => ({ uid:uid(), type:'money', title:title || '$'+value+'M', value });
const actionCard = (action, title, value, extra={}) => ({ uid:uid(), type:'action', action, title, value, ...extra });

function buildDeck() {
  const d=[];
  for (const [family, f] of Object.entries(FAMILIES)) {
    for (let i=0;i<f.size;i++) d.push({uid:uid(), type:'property', family, title:f.properties[i], value:f.cash, setSize:f.size, rent:f.rent.slice()});
  }
  const wilds=[
    ['brown','lightblue'],['brown','lightblue'],['pink','orange'],['pink','orange'],
    ['red','yellow'],['red','yellow'],['darkblue','green'],['railroad','utility'],['railroad','utility'],
    FAMILY_KEYS.slice(), FAMILY_KEYS.slice(),
  ];
  wilds.forEach((colors,i)=>d.push({uid:uid(),type:'wild',title:colors.length===10?'Rainbow Wild':'Property Wild',colors:colors.slice(),value:colors.length===10?0: wildValue(colors),setSize:null,rent:null}));
  [1,1,1,1,1,1,2,2,2,2,2,3,3,3,4,4,4,5,5,10,1,2,3,4,5,2,1].forEach(v=>d.push(moneyCard(v)));
  // Events / action cards can be banked for their printed value.
  d.push(...Array.from({length:10},()=>actionCard('passgo','Pass Go',1)));
  for (const pair of RENT_PAIRS) for(let i=0;i<pair.count;i++) d.push(actionCard('rent','Rent',1,{colors:pair.colors.slice(),all:!!pair.all}));
  d.push(...Array.from({length:2},()=>actionCard('doubleRent','Double the Rent',1)));
  d.push(...Array.from({length:3},()=>actionCard('debtCollector','Debt Collector',3)));
  d.push(...Array.from({length:3},()=>actionCard('slyDeal','Sly Deal',3)));
  d.push(...Array.from({length:3},()=>actionCard('forcedDeal','Forced Deal',3)));
  d.push(...Array.from({length:2},()=>actionCard('dealBreaker','Deal Breaker',5)));
  d.push(...Array.from({length:3},()=>actionCard('justSayNo','Just Say No',4)));
  d.push(...Array.from({length:3},()=>actionCard('house','House',3)));
  d.push(...Array.from({length:2},()=>actionCard('hotel','Hotel',4)));
  // Balance to the standard 110-card table (extra bank notes).
  while(d.length<110) d.push(moneyCard(1));
  return shuffle(d.slice(0,110));
}
function wildValue(colors) { return colors.length===10 ? 0 : 2; }
function shuffle(a) { for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; }
function createGame(cfg) {
  const seats=cfg.seats.map(s=>({id:s.id,name:s.name,isBot:!!s.isBot,skill:s.skill||'pro'}));
  const deck=buildDeck(); const hands={};
  seats.forEach(s=>hands[s.id]=[]);
  for(let n=0;n<5;n++) for(const s of seats) if(deck.length) hands[s.id].push(deck.pop());
  return { phase:'playing',seats,hands,bank:Object.fromEntries(seats.map(s=>[s.id,[]])),properties:Object.fromEntries(seats.map(s=>[s.id,[]])),upgrades:Object.fromEntries(seats.map(s=>[s.id,[]])),deck,discard:[],turnIdx:0,mustDraw:true,actions:0,endRequested:false,pendingRent:null,pendingPayment:null,paymentQueue:[],pendingDiscard:null,pendingWinner:null,winner:null,moveNo:0,log:[],lastAction:null };
}
const turnSeat=s=>s.seats[s.turnIdx];
const seatById=(s,id)=>s.seats.find(x=>x.id===id);
function log(s,text){s.log.push({text,n:s.moveNo});if(s.log.length>50)s.log.shift();}
function drawOne(s){ if(!s.deck.length){if(s.discard.length<2)return null;s.deck=shuffle(s.discard.splice(0,s.discard.length));}return s.deck.pop()||null; }
function countSet(s,id,family){return s.properties[id].filter(c=>c.setColor===family).length;}
function required(family){return FAMILIES[family]?.size||2;}
function isComplete(s,id,family){return countSet(s,id,family)>=required(family);}
function fullSets(s,id){return FAMILY_KEYS.filter(c=>isComplete(s,id,c));}
function totalBank(s,id){return s.bank[id].reduce((n,c)=>n+(c.value||0),0);}
function propertyRent(s,id,family){
  const cards=s.properties[id].filter(c=>c.setColor===family); if(!cards.length)return 0;
  const f=FAMILIES[family]; const n=Math.min(cards.length,f.size); let amount=f.rent[n-1]||0;
  if(n>=f.size){const upgrades=s.upgrades[id].filter(u=>u.setColor===family); if(upgrades.some(u=>u.kind==='house'))amount+=3;if(upgrades.some(u=>u.kind==='hotel'))amount+=4;}
  return amount;
}
function otherSeats(s,id){return s.seats.filter(x=>x.id!==id);}
function removeHand(s,id,cardId){const h=s.hands[id],i=h.findIndex(c=>c.uid===cardId);if(i<0)return null;return h.splice(i,1)[0];}
function advance(s){s.turnIdx=(s.turnIdx+1)%s.seats.length;s.mustDraw=true;s.actions=0;s.endRequested=false;s.pendingDiscard=null;s.pendingRent=null;s.lastAction={type:'turn',by:turnSeat(s).id};if(s.pendingWinner){const id=s.pendingWinner;s.pendingWinner=null;if(fullSets(s,id).length>=3)declareWinner(s,id);}}
function finishIfReady(s){
  if(s.pendingPayment||s.pendingRent||s.pendingDiscard||s.phase!=='playing')return;
  if(s.actions>=3||s.endRequested){
    const id=turnSeat(s).id, excess=s.hands[id].length-7;
    if(excess>0){s.pendingDiscard={seat:id,count:excess};return;}
    advance(s);
  }
}
function declareWinner(s,id){s.phase='over';s.winner=s.seats.findIndex(x=>x.id===id);s.lastAction={type:'win',by:id};log(s,seatById(s,id).name+' completes three different property sets and wins!');}
function awardWinIfReady(s,id){
  const sets=fullSets(s,id);
  if(sets.length>=3&&new Set(sets).size>=3){
    if(turnSeat(s).id===id){declareWinner(s,id);return true;}
    s.pendingWinner=id;
    log(s,seatById(s,id).name+' has three sets and can claim the win on their turn.');
    return false;
  }
  if(s.pendingWinner===id)s.pendingWinner=null;
  return false;
}
function queuePayments(s,requests){
  const valid=requests.filter(p=>p.amount>0);
  if(!valid.length){finishIfReady(s);return;}
  s.paymentQueue=valid.slice(1);s.pendingPayment=valid[0];
}
function nextPayment(s){
  s.pendingPayment=s.paymentQueue.shift()||null;
  if(!s.pendingPayment)finishIfReady(s);
}
function detachUpgrade(s,ownerId,family,kind){
  const i=s.upgrades[ownerId].findIndex(u=>u.setColor===family&&u.kind===kind);return i<0?null:s.upgrades[ownerId].splice(i,1)[0];
}
function shiftProperty(s,from,to,card){
  const f=card.setColor;
  s.properties[from]=s.properties[from].filter(x=>x.uid!==card.uid);
  s.properties[to].push(card);
  // Improvements travel with the property set if the set changes hands; otherwise they remain with their owner.
  if(isComplete(s,from,f)===false){
    const h=detachUpgrade(s,from,f,'hotel');const house=detachUpgrade(s,from,f,'house');
    if(h)s.bank[to].push(h);if(house)s.bank[to].push(house);
  }
  awardWinIfReady(s,to);
}
function beginDebt(s,from,to,amount,reason){queuePayments(s,[{from,to,amount,reason}]);}

function apply(s,seatId,a){
  if(s.phase!=='playing')return {ok:false,error:'The deal is done.'};
  const cur=turnSeat(s);
  // Responses to an outstanding payment are allowed outside the debtor's turn.
  if(a.t==='pay'||a.t==='justSayNo'){
    const debt=s.pendingPayment;
    if(!debt||debt.to!==seatId)return {ok:false,error:'There is no payment due from you.'};
    if(a.t==='justSayNo'){
      const no=removeHand(s,seatId,a.uid);if(!no||no.action!=='justSayNo')return {ok:false,error:'Select a Just Say No card.'};
      s.discard.push(no);s.moveNo++;s.lastAction={type:'justSayNo',by:seatId};log(s,seatById(s,seatId).name+' says Just Say No.');nextPayment(s);return {ok:true};
    }
    const ids=Array.isArray(a.cards)?[...new Set(a.cards.map(String))]:[];
    const bank=s.bank[seatId],props=s.properties[seatId],ups=s.upgrades[seatId];
    const selected=[];
    for(const id of ids){
      const c=bank.find(x=>x.uid===id)||props.find(x=>x.uid===id)||ups.find(x=>x.uid===id);
      if(!c)return {ok:false,error:'One of those payment cards is no longer available.'};selected.push(c);
    }
    const value=selected.reduce((n,c)=>n+(c.value||0),0);
    const available=[...bank,...props,...ups].reduce((n,c)=>n+(c.value||0),0);
    if(!selected.length&&available===0){log(s,seatById(s,seatId).name+' has no assets to pay.');nextPayment(s);return {ok:true};}
    if(!selected.length)return {ok:false,error:'Choose at least one card to pay.'};
    if(value<debt.amount&&value<available)return {ok:false,error:'Choose cards worth at least the amount owed.'};
    for(const c of selected){
      if(bank.includes(c)){s.bank[seatId]=s.bank[seatId].filter(x=>x.uid!==c.uid);s.bank[debt.from].push(c);}
      else if(ups.includes(c)){s.upgrades[seatId]=s.upgrades[seatId].filter(x=>x.uid!==c.uid);s.bank[debt.from].push(c);}
      else shiftProperty(s,seatId,debt.from,c);
    }
    s.moveNo++;s.lastAction={type:'payment',by:seatId,to:debt.from,cards:ids};
    log(s,seatById(s,seatId).name+' pays '+value+'M to '+seatById(s,debt.from).name+'.');
    nextPayment(s);return {ok:true};
  }
  if(cur.id!==seatId)return {ok:false,error:'It is not your turn.'};
  if(a.t==='draw'){
    if(!s.mustDraw)return {ok:false,error:'You already drew this turn.'};
    const count=s.hands[seatId].length===0?5:2;let got=0;
    for(let i=0;i<count;i++){const c=drawOne(s);if(!c)break;s.hands[seatId].push(c);got++;}
    s.mustDraw=false;s.moveNo++;s.lastAction={type:'draw',by:seatId,count:got};log(s,seatById(s,seatId).name+' draws '+got+' cards.');return {ok:true};
  }
  if(s.mustDraw)return {ok:false,error:'Draw cards to start your turn.'};
  if(s.pendingDiscard){
    if(a.t!=='discard')return {ok:false,error:'Discard down to seven cards first.'};
    const ids=Array.isArray(a.cards)?[...new Set(a.cards.map(String))]:[];
    if(ids.length!==s.pendingDiscard.count||ids.some(id=>!s.hands[seatId].some(c=>c.uid===id)))return {ok:false,error:'Discard exactly the highlighted number of cards.'};
    ids.forEach(id=>s.discard.push(removeHand(s,seatId,id)));
    log(s,seatById(s,seatId).name+' discards '+ids.length+' cards.');s.pendingDiscard=null;s.moveNo++;finishIfReady(s);return {ok:true};
  }
  if(s.pendingRent){
    if(a.t==='collectRent'){
      const r=s.pendingRent;s.pendingRent=null;
      const req=r.requests.map(x=>({from:seatId,to:x.id,amount:x.amount*(r.doubled?2:1),reason:'Rent'}));
      queuePayments(s,req);s.moveNo++;s.lastAction={type:'rent',by:seatId};log(s,seatById(s,seatId).name+' collects rent.');return {ok:true};
    }
    if(a.t==='playCard'&&a.mode==='doubleRent'){
      const c=s.hands[seatId].find(x=>x.uid===a.uid);
      if(!c||c.action!=='doubleRent'||s.actions>=3)return {ok:false,error:'Choose a Double the Rent card and have a play left.'};
      removeHand(s,seatId,c.uid);s.discard.push(c);s.actions++;s.pendingRent.doubled=true;s.moveNo++;s.lastAction={type:'doubleRent',by:seatId};log(s,'Rent doubled!');return {ok:true};
    }
    return {ok:false,error:'Collect rent or double it first.'};
  }
  if(s.pendingPayment)return {ok:false,error:'Resolve the outstanding payment first.'};
  if(a.t==='finish'){
    s.endRequested=true;s.moveNo++;s.lastAction={type:'finish',by:seatId};finishIfReady(s);return {ok:true};
  }
  if(a.t==='reassign'){
    const c=s.properties[seatId].find(x=>x.uid===a.uid);
    if(!c||c.type!=='wild'||!c.colors.includes(a.color))return {ok:false,error:'Choose one of your wild properties and a valid color.'};
    if(countSet(s,seatId,a.color)>=required(a.color))return {ok:false,error:'That set is already full.'};
    c.setColor=a.color;s.moveNo++;s.lastAction={type:'reassign',by:seatId,uid:c.uid,color:a.color};log(s,'Wild property moved to '+FAMILIES[a.color].name+'.');awardWinIfReady(s,seatId);return {ok:true};
  }
  if(a.t!=='playCard')return {ok:false,error:'Unknown action.'};
  if(s.actions>=3)return {ok:false,error:'You have used all three plays.'};
  const card=s.hands[seatId].find(c=>c.uid===a.uid);
  if(!card)return {ok:false,error:'That card is not in your hand.'};
  const discardFromHand=()=>{removeHand(s,seatId,card.uid);};
  if(a.mode==='bank'){
    if(card.type==='property'||(card.type==='wild'&&!card.value))return {ok:false,error:'Properties cannot be banked.'};
    discardFromHand();s.bank[seatId].push(card);s.actions++;s.moveNo++;s.lastAction={type:'bank',by:seatId,uid:card.uid};log(s,seatById(s,seatId).name+' banks '+card.title+'.');finishIfReady(s);return {ok:true};
  }
  if(a.mode==='property'){
    const family=card.type==='property'?card.family:a.color;
    if(card.type!=='property'&&card.type!=='wild')return {ok:false,error:'That card is not a property.'};
    if(card.type==='wild'&&!card.colors.includes(family))return {ok:false,error:'Choose a color shown on this wild property.'};
    if(countSet(s,seatId,family)>=required(family))return {ok:false,error:'That property set is full.'};
    discardFromHand();card.setColor=family;s.properties[seatId].push(card);s.actions++;s.moveNo++;s.lastAction={type:'property',by:seatId,uid:card.uid,color:family};log(s,seatById(s,seatId).name+' adds '+card.title+' to '+FAMILIES[family].name+'.');
    if(!awardWinIfReady(s,seatId))finishIfReady(s);return {ok:true};
  }
  if(a.mode==='passgo'){
    if(card.action!=='passgo')return {ok:false,error:'Choose a Pass Go card.'};
    discardFromHand();s.discard.push(card);s.actions++;let got=0;for(let i=0;i<2;i++){const x=drawOne(s);if(x){s.hands[seatId].push(x);got++;}}
    s.moveNo++;s.lastAction={type:'passgo',by:seatId,count:got};log(s,seatById(s,seatId).name+' plays Pass Go and draws two.');finishIfReady(s);return {ok:true};
  }
    if(a.mode==='rent'){
    if(card.action!=='rent'||!card.colors.includes(a.color))return {ok:false,error:'Choose a valid Rent card and color.'};
    if(propertyRent(s,seatId,a.color)<=0)return {ok:false,error:'You need a property in that color to charge rent.'};
    const targets=card.all?otherSeats(s,seatId):[seatById(s,a.target)].filter(x=>x&&x.id!==seatId);
    if(!targets.length)return {ok:false,error:'Choose a player to charge.'};
    discardFromHand();s.discard.push(card);s.actions++;
    const amount=propertyRent(s,seatId,a.color);
    s.pendingRent={from:seatId,color:a.color,doubled:false,requests:targets.map(x=>({id:x.id,amount}))};
    s.moveNo++;s.lastAction={type:'rentStart',by:seatId,color:a.color};log(s,seatById(s,seatId).name+' plays Rent on '+FAMILIES[a.color].name+'.');return {ok:true};
  }
  if(a.mode==='debt'){
    if(card.action!=='debtCollector')return {ok:false,error:'Choose a Debt Collector.'};
    const target=seatById(s,a.target);if(!target||target.id===seatId)return {ok:false,error:'Choose another player.'};
    discardFromHand();s.discard.push(card);s.actions++;s.moveNo++;s.lastAction={type:'debt',by:seatId,to:target.id};log(s,seatById(s,seatId).name+' demands 5M from '+target.name+'.');beginDebt(s,seatId,target.id,5,'Debt Collector');finishIfReady(s);return {ok:true};
  }
  if(a.mode==='sly'){
    if(card.action!=='slyDeal')return {ok:false,error:'Choose a Sly Deal card.'};
    const target=seatById(s,a.target),p=target&&s.properties[target.id].find(x=>x.uid===a.propertyUid);
    if(!p||target.id===seatId||isComplete(s,target.id,p.setColor))return {ok:false,error:'Sly Deal can take one property from an incomplete set.'};
    discardFromHand();s.discard.push(card);s.actions++;shiftProperty(s,target.id,seatId,p);s.moveNo++;s.lastAction={type:'slyDeal',by:seatId,to:target.id};log(s,seatById(s,seatId).name+' uses Sly Deal.');if(!awardWinIfReady(s,seatId))finishIfReady(s);return {ok:true};
  }
  if(a.mode==='forced'){
    if(card.action!=='forcedDeal')return {ok:false,error:'Choose a Forced Deal card.'};
    const target=seatById(s,a.target),mine=s.properties[seatId].find(x=>x.uid===a.myPropertyUid),theirs=target&&s.properties[target.id].find(x=>x.uid===a.theirPropertyUid);
    if(!target||target.id===seatId||!mine||!theirs||isComplete(s,seatId,mine.setColor)||isComplete(s,target.id,theirs.setColor))return {ok:false,error:'Forced Deal only swaps properties outside complete sets.'};
    discardFromHand();s.discard.push(card);s.actions++;
    s.properties[seatId]=s.properties[seatId].filter(x=>x.uid!==mine.uid);s.properties[target.id]=s.properties[target.id].filter(x=>x.uid!==theirs.uid);
    s.properties[seatId].push(theirs);s.properties[target.id].push(mine);s.moveNo++;s.lastAction={type:'forcedDeal',by:seatId,to:target.id};log(s,seatById(s,seatId).name+' swaps properties with '+target.name+'.');awardWinIfReady(s,seatId);finishIfReady(s);return {ok:true};
  }
  if(a.mode==='breaker'){
    if(card.action!=='dealBreaker')return {ok:false,error:'Choose a Deal Breaker card.'};
    const target=seatById(s,a.target),family=a.color;
    if(!target||target.id===seatId||!FAMILIES[family]||!isComplete(s,target.id,family))return {ok:false,error:'Choose an opponent’s complete set.'};
    discardFromHand();s.discard.push(card);s.actions++;
    const stolen=s.properties[target.id].filter(x=>x.setColor===family);s.properties[target.id]=s.properties[target.id].filter(x=>x.setColor!==family);s.properties[seatId].push(...stolen);
    const upgrades=s.upgrades[target.id].filter(x=>x.setColor===family);s.upgrades[target.id]=s.upgrades[target.id].filter(x=>x.setColor!==family);s.upgrades[seatId].push(...upgrades);
    s.moveNo++;s.lastAction={type:'dealBreaker',by:seatId,to:target.id,color:family};log(s,seatById(s,seatId).name+' takes the '+FAMILIES[family].name+' set!');if(!awardWinIfReady(s,seatId))finishIfReady(s);return {ok:true};
  }
  if(a.mode==='upgrade'){
    const kind=a.kind;
    if((kind!=='house'&&kind!=='hotel')||card.action!==kind)return {ok:false,error:'Choose a House or Hotel card.'};
    const family=a.color;
    if(!FAMILIES[family]||['railroad','utility'].includes(family)||!isComplete(s,seatId,family))return {ok:false,error:'Upgrades require a complete non-railroad/non-utility set.'};
    const ups=s.upgrades[seatId].filter(x=>x.setColor===family);
    if(kind==='house'&&ups.some(x=>x.kind==='house'))return {ok:false,error:'This set already has a House.'};
    if(kind==='hotel'&&(!ups.some(x=>x.kind==='house')||ups.some(x=>x.kind==='hotel')))return {ok:false,error:'A Hotel needs a House, and each set can only have one.'};
    discardFromHand();card.setColor=family;card.kind=kind;s.upgrades[seatId].push(card);s.actions++;s.moveNo++;s.lastAction={type:'upgrade',by:seatId,kind,color:family};log(s,seatById(s,seatId).name+' adds a '+kind+' to '+FAMILIES[family].name+'.');finishIfReady(s);return {ok:true};
  }
  return {ok:false,error:'Choose how to play that card.'};
}

function botMove(s,seatId,skill){
  if(s.phase!=='playing')return null;
  if(s.pendingPayment&&s.pendingPayment.to===seatId){
    const bank=s.bank[seatId],props=s.properties[seatId],ups=s.upgrades[seatId];
    const cards=[...bank,...ups,...props].sort((a,b)=>(a.value||0)-(b.value||0));let total=0,chosen=[];
    for(const c of cards){chosen.push(c.uid);total+=c.value||0;if(total>=s.pendingPayment.amount)break;}
    return {t:'pay',cards:chosen};
  }
  if(s.pendingRent&&s.pendingRent.from===seatId){const d=s.hands[seatId].find(c=>c.action==='doubleRent');return d&&s.actions<3&&Math.random()<.35?{t:'playCard',mode:'doubleRent',uid:d.uid}:{t:'collectRent'};}
  if(s.pendingDiscard&&s.pendingDiscard.seat===seatId)return {t:'discard',cards:s.hands[seatId].slice(0,s.pendingDiscard.count).map(c=>c.uid)};
  if(turnSeat(s).id!==seatId)return null;
  if(s.mustDraw)return {t:'draw'};
  if(s.pendingPayment||s.pendingRent)return null;
  if(s.actions>=3)return {t:'finish'};
  const h=s.hands[seatId];
  // Lay down flexible assets and properties first; use a few strategic action cards.
  const prop=h.find(c=>c.type==='property'&&countSet(s,seatId,c.family)<required(c.family));
  if(prop)return {t:'playCard',uid:prop.uid,mode:'property'};
  const wild=h.find(c=>c.type==='wild'&&c.colors.some(f=>countSet(s,seatId,f)<required(f)));
  if(wild)return {t:'playCard',uid:wild.uid,mode:'property',color:wild.colors.find(f=>countSet(s,seatId,f)<required(f))};
  const cash=h.find(c=>c.type==='money');if(cash)return {t:'playCard',uid:cash.uid,mode:'bank'};
  const pg=h.find(c=>c.action==='passgo');if(pg)return {t:'playCard',uid:pg.uid,mode:'passgo'};
  const rent=h.find(c=>c.action==='rent'&&c.colors.some(f=>propertyRent(s,seatId,f)>0));if(rent){const color=rent.colors.find(f=>propertyRent(s,seatId,f)>0);const tar=otherSeats(s,seatId)[0];return {t:'playCard',uid:rent.uid,mode:'rent',color,target:tar&&tar.id};}
  const debt=h.find(c=>c.action==='debtCollector');if(debt){const target=otherSeats(s,seatId).sort((a,b)=>totalBank(s,b.id)-totalBank(s,a.id))[0];return {t:'playCard',uid:debt.uid,mode:'debt',target:target.id};}
  const bankable=h.find(c=>c.type==='action'&&c.action!=='justSayNo');if(bankable)return {t:'playCard',uid:bankable.uid,mode:'bank'};
  return {t:'finish'};
}

function publicState(s,viewerId,local=false){
  const mpPlayers=s.seats.map(x=>({
    id:x.id,name:x.name,isBot:x.isBot,skill:x.skill,
    bank:copy(s.bank[x.id]),properties:copy(s.properties[x.id]),upgrades:copy(s.upgrades[x.id]),
    handCount:s.hands[x.id].length,bankTotal:totalBank(s,x.id),completeSets:fullSets(s,x.id),
  }));
  const st={phase:s.phase,seats:s.seats.map(x=>({id:x.id,name:x.name,isBot:x.isBot,skill:x.skill})),turn:turnSeat(s).id,turnIdx:s.turnIdx,drawCount:s.deck.length,discardCount:s.discard.length,discardTop:s.discard.length?copy(s.discard[s.discard.length-1]):null,actions:s.actions,actionsLeft:Math.max(0,3-s.actions),mustDraw:s.mustDraw,pendingRent:copy(s.pendingRent),pendingPayment:copy(s.pendingPayment),pendingDiscard:copy(s.pendingDiscard),pendingWinner:s.pendingWinner,players:mpPlayers,winner:s.winner,moveNo:s.moveNo,lastAction:s.lastAction,log:s.log.slice(-25)};
  st.hand=local?[]:copy(s.hands[viewerId]||[]);
  if(local)st.localHands=Object.fromEntries(s.seats.map(x=>[x.id,copy(s.hands[x.id])]));
  return st;
}

module.exports={FAMILIES,FAMILY_KEYS,COLORS,createGame,apply,botMove,publicState,buildDeck,propertyRent,isComplete};
