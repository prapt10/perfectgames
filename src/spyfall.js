'use strict';
/* Spyfall: private role/location assignment plus timed question rounds. */
const ROUND_MS=5*60*1000;
const LOCATIONS=[
 {name:'Airplane',roles:['Captain','First-class passenger','Flight attendant','Mechanic','Air marshal','Co-pilot','Tourist','Baggage handler']},
 {name:'Bank',roles:['Manager','Cashier','Armored-car driver','Customer','Security guard','Robber','Auditor','Loan officer']},
 {name:'Beach',roles:['Lifeguard','Surfer','Beach vendor','Tourist','Photographer','Swimmer','Jogger','Sailor']},
 {name:'Broadway Theater',roles:['Actor','Director','Usher','Stagehand','Critic','Ticket seller','Dancer','Audience member']},
 {name:'Casino',roles:['Dealer','Pit boss','High roller','Security guard','Tourist','Bartender','Poker player','Croupier']},
 {name:'Circus',roles:['Ringmaster','Clown','Acrobat','Animal trainer','Tightrope walker','Ticket seller','Juggler','Magician']},
 {name:'Corporate Party',roles:['CEO','Intern','Accountant','Journalist','Caterer','Security guard','Investor','Assistant']},
 {name:'Crusader Army',roles:['King','Knight','Archer','Blacksmith','Scout','Cook','Messenger','Healer']},
 {name:'Day Spa',roles:['Massage therapist','Guest','Receptionist','Manicurist','Trainer','Spa manager','Beautician','Yoga instructor']},
 {name:'Embassy',roles:['Ambassador','Diplomat','Translator','Security officer','Attaché','Journalist','Visitor','Consul']},
 {name:'Hospital',roles:['Surgeon','Nurse','Patient','Anesthesiologist','Paramedic','Receptionist','Therapist','Hospital director']},
 {name:'Hotel',roles:['Concierge','Guest','Housekeeper','Bellhop','Manager','Chef','Doorman','Receptionist']},
 {name:'Military Base',roles:['General','Colonel','Medic','Radio operator','Pilot','Sergeant','Private','Engineer']},
 {name:'Movie Studio',roles:['Director','Actor','Cameraperson','Producer','Costume designer','Stunt performer','Sound engineer','Screenwriter']},
 {name:'Ocean Liner',roles:['Captain','Chef','Bartender','Musician','Passenger','Lifeguard','Ship engineer','Cruise director']},
 {name:'Passenger Train',roles:['Conductor','Dining-car waiter','Passenger','Engineer','Ticket inspector','Tourist','Porter','Railway police']},
 {name:'Pirate Ship',roles:['Captain','First mate','Lookout','Cook','Quartermaster','Gunner','Deckhand','Prisoner']},
 {name:'Polar Station',roles:['Researcher','Pilot','Doctor','Meteorologist','Engineer','Cook','Photographer','Station chief']},
 {name:'Police Station',roles:['Detective','Police chief','Officer','Suspect','Lawyer','Forensics expert','Clerk','Witness']},
 {name:'Restaurant',roles:['Chef','Waiter','Customer','Food critic','Dishwasher','Host','Bartender','Owner']},
 {name:'School',roles:['Teacher','Student','Principal','Coach','Librarian','Janitor','Parent','School nurse']},
 {name:'Service Station',roles:['Mechanic','Customer','Cashier','Tow-truck driver','Attendant','Delivery driver','Manager','Inspector']},
 {name:'Space Station',roles:['Commander','Scientist','Engineer','Doctor','Pilot','Robot operator','Communications officer','Space tourist']},
 {name:'Submarine',roles:['Captain','Sonar operator','Navigator','Engineer','Cook','Diver','Radio operator','Commander']},
 {name:'Supermarket',roles:['Cashier','Shopper','Security guard','Stocker','Manager','Delivery driver','Baker','Cleaner']},
 {name:'Theater',roles:['Actor','Stage manager','Costume designer','Director','Usher','Lighting technician','Playwright','Audience member']},
 {name:'University',roles:['Professor','Student','Dean','Researcher','Teaching assistant','Librarian','Campus guard','Guest speaker']},
 {name:'Vineyard',roles:['Winemaker','Grape picker','Tour guide','Sommelier','Owner','Cellar worker','Critic','Visitor']},
 {name:'Wedding',roles:['Bride','Groom','Photographer','Wedding planner','Guest','Caterer','DJ','Officiant']},
 {name:'Zoo',roles:['Zookeeper','Veterinarian','Tourist','Guide','Animal keeper','Photographer','Ticket seller','Researcher']},
];
let uid=1;
const shuffle=a=>{const b=a.slice();for(let i=b.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[b[i],b[j]]=[b[j],b[i]];}return b;};
const player=(s,i)=>({id:s.id,name:s.name,isBot:!!s.isBot,seat:i});
function createGame(cfg,now=Date.now()){
 if(!cfg.seats||cfg.seats.length<3||cfg.seats.length>8)throw new Error('Spyfall needs 3 to 8 players.');
 const seats=cfg.seats.map(player),location=LOCATIONS[Math.random()*LOCATIONS.length|0],spyIdx=Math.random()*seats.length|0;
 const roles=shuffle(location.roles);let ri=0;
 const secrets={};seats.forEach((s,i)=>{secrets[s.id]=i===spyIdx?{isSpy:true,role:'Spy',location:null}:{isSpy:false,role:roles[ri++%roles.length],location:location.name};});
 return {phase:'playing',seats,secrets,location:location.name,spyId:seats[spyIdx].id,speakerIdx:Math.random()*seats.length|0,pendingQuestion:null,lastQA:null,history:[],round:1,startedAt:now,endsAt:now+ROUND_MS,winner:null,winReason:null,winnerBy:null,moveNo:0,log:[]};
}
const activeId=s=>s.pendingQuestion?s.pendingQuestion.to:s.seats[s.speakerIdx].id;
function pushLog(s,text){s.log.push({text,n:s.moveNo});if(s.log.length>50)s.log.shift();}
function finish(s,winner,reason,by){s.phase='over';s.winner=winner;s.winReason=reason;s.winnerBy=by||null;s.pendingQuestion=null;s.moveNo++;pushLog(s,reason);}
function checkTimeout(s,now=Date.now()){
 if(s.phase==='playing'&&now>=s.endsAt){finish(s,'spy','Time ran out — the spy slips away!',s.spyId);return true;}return false;
}
function apply(s,seatId,a,now=Date.now()){
 if(s.phase!=='playing')return {ok:false,error:'This round has ended.'};
 if(checkTimeout(s,now))return {ok:false,error:'Time is up — the spy wins this round.'};
 const seat=s.seats.find(x=>x.id===seatId);if(!seat)return {ok:false,error:'Player not found.'};
 if(a.t==='ask'){
  if(s.pendingQuestion)return {ok:false,error:'Answer the current question first.'};
  if(s.seats[s.speakerIdx].id!==seatId)return {ok:false,error:'It is not your turn to ask.'};
  const target=s.seats.find(x=>x.id===String(a.target));if(!target||target.id===seatId)return {ok:false,error:'Choose another player.'};
  const question=String(a.question||'').trim().slice(0,180);if(question.length<2)return {ok:false,error:'Ask a question first.'};
  s.pendingQuestion={from:seatId,to:target.id,question,askedAt:now};s.moveNo++;pushLog(s,seat.name+' asks '+target.name+' a question.');return {ok:true};
 }
 if(a.t==='answer'){
  if(!s.pendingQuestion||s.pendingQuestion.to!==seatId)return {ok:false,error:'You are not the player being asked.'};
  const answer=String(a.answer||'').trim().slice(0,180);if(answer.length<1)return {ok:false,error:'Enter an answer.'};
  const q={from:s.pendingQuestion.from,to:seatId,question:s.pendingQuestion.question,answer,at:now};s.history.push(q);if(s.history.length>30)s.history.shift();s.lastQA=q;s.pendingQuestion=null;s.speakerIdx=s.seats.findIndex(x=>x.id===seatId);s.moveNo++;pushLog(s,seat.name+' answers. '+seat.name+' asks next.');return {ok:true};
 }
 if(a.t==='accuse'){
  const target=s.seats.find(x=>x.id===String(a.target));if(!target)return {ok:false,error:'Choose a player to accuse.'};
  if(target.id===s.spyId)finish(s,'players',seat.name+' correctly identifies the spy!',seatId);
  else finish(s,'spy',seat.name+' accuses the wrong player — the spy wins!',seatId);
  return {ok:true};
 }
 if(a.t==='guess'){
  if(seatId!==s.spyId)return {ok:false,error:'Only the spy can guess the location.'};
  const guess=String(a.location||'');if(!LOCATIONS.some(x=>x.name===guess))return {ok:false,error:'Choose a location from the list.'};
  if(guess===s.location)finish(s,'spy','The spy guesses the location correctly!',seatId);
  else finish(s,'players','The spy guesses wrong — the players win!',seatId);
  return {ok:true};
 }
 return {ok:false,error:'Unknown Spyfall action.'};
}
function publicState(s,viewerId,local=false){
 const actors=local?Object.fromEntries(s.seats.map(x=>[x.id,{...s.secrets[x.id]}])):null;
 const secret=s.secrets[viewerId]||null;
 return {phase:s.phase,seats:s.seats.map(x=>({id:x.id,name:x.name,isBot:x.isBot})),speaker:s.seats[s.speakerIdx].id,active:activeId(s),pendingQuestion:s.pendingQuestion?{...s.pendingQuestion}:null,lastQA:s.lastQA?{...s.lastQA}:null,history:s.history.slice(),round:s.round,startedAt:s.startedAt,endsAt:s.endsAt,remainingMs:Math.max(0,s.endsAt-Date.now()),isSpy:secret?secret.isSpy:false,role:secret?.role||null,location:secret?.isSpy?null:secret?.location||null,locationOptions:LOCATIONS.map(x=>x.name),localRoles:actors,revealed:s.phase==='over'?Object.fromEntries(s.seats.map(x=>[x.id,{...s.secrets[x.id]}])):null,winner:s.winner,winReason:s.winReason,winnerBy:s.winnerBy,moveNo:s.moveNo,log:s.log.slice(-20)};
}
module.exports={LOCATIONS,ROUND_MS,createGame,apply,publicState,checkTimeout,activeId};
