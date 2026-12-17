"use strict";
(function install(global) {
  const X=()=>global.ArcadienCrusadeBookkeeping || require("./crusade-bookkeeping");
  const M=()=>global.ArcadienCrusadeModel || require("./crusade");
  const tau=f=>(global.ArcadienCrusadeTrackers || require("./crusade-trackers")).factionKey(f)==="tau";
  const kroot=u=>X().has(u,"kroot") || u.keywords.some(k=>/^Faction: Kroot$/i.test(k));
  const character=u=>kroot(u)&&X().has(u,"character");
  const enabled=f=>f.packs.includes("White Dwarf") && tau(f);
  const army=f=>enabled(f)&&f.kroot?.army===true;
  const tables={
    employer:["Trusted Ally","Reliable Contact","Neutral Party","Shady Go-between","Scheming Lieutenant","Terrifying Warlord"],
    task:["Scouting","Treasure Hunting","Escort","Hunting","Assassination","Terror Raid"],
    difficulty:["Simple and Safe","Low Risk","Challenging","Risky","Daunting","Dangerous"]
  };
  const tasks=["Kroot units wholly within 9″ of the opposing battlefield edge at battle end","Objectives controlled outside your deployment zone at battle end","","Monsters or Vehicles destroyed by Kroot","Characters destroyed by Kroot","Enemy units destroyed by Kroot · one point per pair"];
  const setbacks=[
    "Ambushed — Warlord suffers D3 mortal wounds at the start of turn one.",
    "Betrayed — subtract 1 from each Out of Action test this battle.",
    "Doubting the Pact — once this battle at the start of a Command phase, your opponent can pick one of your units. On 2+ it is Battle-shocked.",
    "Isolated — no units can arrive from Reserves in rounds one or two.",
    "Outmatched — your opponent starts with 1 CP.",
    "Waylaid — at the end of Declare Battle Formations randomly move one unit outside Reserves into Strategic Reserves regardless of capacity."
  ];
  const strains=[
    ["Great Endurance","Add 2″ to Move."],["Predatory Swiftness","Reroll Advance and Charge rolls."],
    ["Corded Muscles","Add 1 to melee Attacks and Strength."],["Lethal Instincts","Reroll Hit rolls against units below Starting Strength."],
    ["Blade-sharp Senses","Treat the battle round as one higher for setup from Strategic Reserves."],["Leathery Resilience","Add 1 to Toughness."]
  ];
  const agendas=[
    ["Safe Passage","Choose a deployed Kroot escort at battle start. Its enemy destroyer gains 1 XP. Score 1 XP for the escort and 1 Pact point per condition at battle end. It remains on the battlefield, is at least half strength, or is wholly within enemy deployment. Count each separately."],
    ["A Feast for the Kinband","At round one start mark a deployed enemy unit containing a model with the highest enemy Wounds on the battlefield. Its Kroot killer gains 3 XP. Score 1 Pact point if the prey is destroyed."],
    ["A Prize for the Shapers","At round one start mark a deployed enemy Character unit. Its Kroot killer gains 2 XP. If destroyed add 1 to the Prize tally. At 3+ clear the tally to give the next new Kroot unit a Strain."],
    ["Trailblazers","At battle end pick one Kroot unit wholly in each battlefield quarter. Each selected unit gains 1 XP."],
    ["Find and Retrieve","At Movement phase end, for each unexplored objective outside your deployment zone with no enemies in range except Aircraft, pick an unshocked Kroot unit in range eligible to shoot. It cannot shoot or charge this turn. If still in range at turn end with no enemies in range, explore and gain 1 XP. Score 1 Pact point for 3+ XP from this agenda."]
  ].map(([name,description],i)=>({name,description,id:"wd504-"+i,source:"Kroot · White Dwarf 504",edition:10}));
  const die=()=>1+Math.floor(Math.random()*6);
  function number(v,max=100000,min=0){
    if(v==null||v===""||!Number.isSafeInteger(+v)||+v<min||+v>max)throw Error(`Enter a whole number from ${min} to ${max}.`);
    return +v;
  }
  const d6=v=>number(v,6,1);
  const target=p=>d6(p.employer)+d6(p.task)+d6(p.difficulty);
  const risk=p=>Math.min(5,p.employer,p.difficulty);
  const reward=p=>[
    {name:"Meagre Returns",xp:2,extra:"Optional rerolls of 1–2 next Pact"},
    {name:"Fair Remuneration",xp:3,extra:"Next Rearm and Resupply free if used on Kroot"},
    {name:"Rich Rewards",xp:3,slots:1,extra:"One new Kroot recruit with a Strain"},
    {name:"Warriors’ Wealth",xp:5,slots:2,extra:"Up to two new Kroot recruits with Strains"}
  ][Math.floor((target(p)-3)/4)];
  function validate(f){
    const s=f.kroot;
    if(!s)return;
    if(s.army!=null&&typeof s.army!=="boolean"||s.reroll&&!["high","low"].includes(s.reroll))throw Error("Invalid Kroot faction settings.");
    if(!tau(f)||typeof s!=="object"||s.army&&!enabled(f)||!Array.isArray(s.history)||!Array.isArray(s.queue))throw Error("Invalid Kroot campaign.");
    number(s.prize);
    if(s.active){if(!s.active.id)throw Error("Missing Pact identity.");target(s.active);number(s.active.points,target(s.active)-1);}
    if(s.hunter)d6(s.hunter);
    if(s.prizeStrain)d6(s.prizeStrain);
    for(const i of s.queue)d6(i);
    for(const p of s.history){target(p);number(p.points);}
    if(s.claim){target(s.claim);number(s.claim.slots,reward(s.claim).slots||0);}
  }
  const state=f=>f.kroot??={history:[],queue:[],prize:0};
  function configure(f,on){
    if(!tau(f))return;
    if(on&&!enabled(f))f.packs.push("White Dwarf");
    if(f.kroot||on)state(f).army=on;
  }
  function choose(pair,choice,reroll){
    if(pair?.length!==2)throw Error("Roll twice for each Pact aspect.");
    const values=pair.map(r=>{
      const a=d6(r.first);
      if((reroll==="high"&&a>=5)||(reroll==="low"&&a<=2&&r.again))return d6(r.again);
      return a;
    });
    return values[number(choice,1)];
  }
  function archive(f,completed,unitId){
    const s=state(f),p=s.active;
    s.history.push({...p,completed,at:new Date().toISOString()});
    delete s.active;
    if(!completed){s.reroll="high";return;}
    const r=reward(p);
    if(unitId){
      const u=f.units.find(u=>u.id===unitId&&character(u)&&!X().immune(u));
      if(!u)throw Error("Choose an eligible Kroot Character for Pact XP.");
      u.xp+=r.xp;
      u.history.push({type:"event",at:new Date().toISOString(),name:r.name+" · +"+r.xp+" XP",category:"pact"});
    }
    if(r.slots)s.claim={...p,slots:r.slots};
    else if(r.xp===2)s.reroll="low";
    else s.freeRearm=true;
  }
  function spend(f,name,cost){
    if(f.requisitionPoints<cost)throw Error("Not enough RP for "+name+".");
    (f.requisitions??=[]).push({id:M().uid(),key:"wd504",name,cost,state:"Completed",rpBefore:f.requisitionPoints,rpAfter:f.requisitionPoints-cost,at:new Date().toISOString()});
    f.requisitionPoints-=cost;
  }
  function action(f,key,input={}){
    if(!enabled(f))throw Error("Enable White Dwarf in Force details.");
    return X().transact(f,"Kroot · "+key,n=>{
      const s=state(n);
      if(key==="Shape Pact"){
        if(s.active||!n.units.some(character))throw Error("A Kroot Character and no active Pact are required.");
        if(s.claim)throw Error("Resolve the previous reward first.");
        const p={id:M().uid(),points:0};
        for(const k of Object.keys(tables))p[k]=choose(input[k].pair,input[k].choice,s.reroll);
        s.active=p;delete s.reroll;
      }else if(key==="Abandon Pact"&&s.active)archive(n,false);
      else if(key==="Fabled Hunter"&&!s.hunter&&n.units.some(kroot)&&!n.units.some(u=>u.fabledHunter)){
        spend(n,key,1);s.hunter=d6(input.strain);
      }else if(key==="Prize"&&s.prize>=3&&!s.prizeStrain){
        s.prizeStrain=d6(input.strain);s.prize=0;
      }else if(key==="Recruit"&&s.claim?.slots){
        s.queue.push(d6(input.strain));
        if(!--s.claim.slots)delete s.claim;
      }else if(key==="Decline remaining recruits"&&s.claim)delete s.claim;
      else throw Error("This Kroot action is unavailable.");
    });
  }
  function recruits(before,f){
    if(!enabled(f)||!f.kroot)return;
    const s=f.kroot;
    for(const u of f.units.filter(u=>kroot(u)&&!before.units.some(old=>old.id===u.id))){
      const grants=[];
      if(s.hunter&&/lone[ -]?spear/i.test(u.unitType)){u.fabledHunter=true;grants.push(s.hunter);delete s.hunter;}
      else if(s.queue.length)grants.push(s.queue.shift());
      if(s.prizeStrain){grants.push(s.prizeStrain);delete s.prizeStrain;}
      for(const i of grants){
        const [name,description]=strains[i-1];
        if(u.awards.some(a=>a.name===name))throw Error("Choose different Strains for the same recruit.");
        u.progression??={claimedAdvancements:[]};
        u.history.push({id:M().uid(),type:"award",at:new Date().toISOString(),name,awardId:"wd504-strain-"+i});
        u.awards.push({id:"wd504-strain-"+i,name,description,kind:"honour",pack:"White Dwarf",table:"Shapers of Flesh",crusadePoints:1});
      }
      if(grants.length&&!u.fabledHunter&&M().summary(f).points>f.supplyLimit)throw Error("Increase Supply Limit before adding a strained recruit.");
    }
  }
  function muster(f,doc,opts){
    const c=doc.crusade;
    if(!enabled(f))return;
    if(c.agendas.some(a=>agendas.some(w=>w.id===a.id))&&!c.unitRecords.some(kroot))throw Error("Kroot agendas require a participating Kroot unit.");
    if(army(f)){
      const lord=opts.warlord||doc.armyState?.warlordInstanceId;
      if(!c.unitRecords.some(u=>u.id===lord&&character(u)))throw Error("Select a participating Kroot Character as Warlord.");
      (doc.armyState??={}).warlordInstanceId=lord;
      const cap=doc.pointsLimit<=1000?500:doc.pointsLimit<=2000?1000:1500;
      const allies=c.unitRecords.filter(u=>!kroot(u)).reduce((sum,u)=>sum+u.points,0);
      if(allies>cap)throw Error(`Non-Kroot allies total ${allies} points. The limit is ${cap}.`);
      c.armyFaction="Kroot";
      delete c.factionProgression;
    }
    const p=f.kroot?.active;
    if(p){
      c.pact={...p};
      if(opts.check!=null){
        c.pact.check=d6(opts.check);
        if(c.pact.check<=risk(p))c.pact.setback=d6(opts.setback);
      }
    }
  }
  function finish(f,b,input,catalog){
    const data=input.wd||{},locked=input.sourceRoster?.crusade;
    const s=f.kroot,p=s?.active;
    if(locked&&locked.pact?.id!==(enabled(f)?p?.id:undefined))throw Error("The Pact changed since muster. Restore the original Pact before wrapping up.");
    if(enabled(f)&&(p||data.prize||data.agendaPoints||data.agendaXP||data.sequester||data.aid||data.reshape)){
      const campaign=state(f);
      const participants=b.snapshot.unitRecords.filter(kroot);
      if((data.prize||data.agendaPoints||data.agendaXP)&&!participants.length)throw Error("Kroot agendas require a participating Kroot unit.");
      if(locked){
        const has=i=>locked.agendas?.some(a=>a.id===agendas[i].id);
        if(data.prize&&!has(2)||data.escort&&!has(0)||data.prey&&!has(1)||data.find&&!has(4)||data.agendaXP&&!agendas.some((a,i)=>has(i)))throw Error("Only score Kroot agendas selected at muster.");
      }
      if(data.prize)campaign.prize++;
      if(p){
        const hits=number(data.hits??0);
        const bonus=p.task===3?0:p.task===6?Math.floor(hits/2):hits;
        const gain=1+Number(b.result==="Victory")+bonus+number(data.agendaPoints??0,5);
        p.points+=gain;
        b.pact={...p,gain,setback:locked?(locked.pact?.setback||0):number(data.setback??0,6)};
        if(data.aid){
          const xp=number(data.agendaXP??0);
          if(xp<p.employer||xp>b.wrapUp.filter(x=>participants.some(u=>u.id===x.unitId)).reduce((sum,x)=>sum+x.xp.agenda,0))throw Error("Check Kroot Agenda XP against the employer rating and unit XP entries.");
          spend(f,"All for the Greater Good",1);p.points+=xp>=6?2:1;
        }
        if(data.sequester){
          if(![2,3].includes(p.task)||p.points<3)throw Error("Sequester requires Treasure Hunting or Escort and 3 Pact points.");
          const u=f.units.find(u=>u.id===data.recipient&&character(u));
          const a=catalog?.records.find(a=>a.id===data.relic&&a.kind==="relic"&&a.rarity==="Artificer"&&[...f.packs,"Faction"].includes(a.pack));
          if(!u||!a||u.fabledHunter)throw Error("Choose a permanent Kroot Character and an Artificer relic.");
          X().checkAward(f,u,a,{conditionsConfirmed:data.confirm},catalog);
          spend(f,"Sequester Artefact",2);p.points-=3;
          u.progression??={claimedAdvancements:Array.from({length:Math.min(M().rankFor(u.xp).index,X().honours(u).length)},(_,i)=>i+1)};
          u.awards.push(M().clone(a));
          u.history.push({id:M().uid(),type:"award",at:new Date().toISOString(),name:a.name,awardId:a.id});
        }
        if(data.reshape){
          if(!Object.hasOwn(tables,data.reshape))throw Error("Choose an aspect.");
          spend(f,"Reshape the Pact",2);
          p[data.reshape]=choose(data.pair,data.choice);
        }
        b.pact.final={...p};
        if(p.points>=target(p))archive(f,true,data.rewardUnit);
      }
    }
    for(const u of f.units.filter(u=>u.fabledHunter)){
      f.units=f.units.filter(x=>x.id!==u.id);
      u.retiredAt=new Date().toISOString();u.retirementReason="Fabled Hunter · battle ended";
      (f.retiredUnits??=[]).push(u);
    }
  }
  const api={tau,kroot,character,enabled,army,tables,tasks,setbacks,strains,agendas,die,target,risk,reward,validate,configure,choose,action,recruits,muster,finish};
  global.ArcadienKroot=api;
  if(typeof module!=="undefined")module.exports=api;
})(typeof window==="undefined"?globalThis:window);
