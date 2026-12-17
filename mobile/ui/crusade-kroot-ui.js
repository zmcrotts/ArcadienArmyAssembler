"use strict";
(function install(global){
  const K=global.ArcadienKroot, X=global.ArcadienCrusadeBookkeeping;
  const esc=v=>String(v??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
  const select=(name,label,items,value)=>`<label>${label}<select name="${name}">${items.map(([v,t])=>`<option value="${esc(v)}" ${v===value?"selected":""}>${esc(t)}</option>`).join("")}</select></label>`;
  const check=(name,label)=>`<label class="crCheck"><input type="checkbox" name="${name}">${label}</label>`;
  const num=(name,label,max=999,min=0,value=0)=>`<label>${label}<input type="number" name="${name}" min="${min}" max="${max}" value="${value}"></label>`;
  const btn=(key,text=key)=>`<button type="button" data-kroot="${key}">${text}</button>`;
  const picks=f=>f.units.filter(u=>K.character(u)&&!u.fabledHunter&&!X.immune(u)).map(u=>[u.id,u.name]);
  const faction=f=>select("crusadeFaction","Crusade Faction",[["tau","T’au Empire"],["kroot","Kroot · enables White Dwarf 504"]],K.army(f)?"kroot":"tau");
  const dice=(key,reroll)=>`<fieldset><legend>${key}</legend><div class="crFormGrid">${[0,1].map(i=>num(key+i,"D6 · "+(i+1),6,1,"")+(reroll?num(key+i+"r",reroll==="low"?"Optional reroll for 1–2":"Reroll 5–6",6,1,""):"")).join("")}</div>${select(key+"choice","Keep",[[0,"First die"],[1,"Second die"]])}<button type="button" data-pair="${key}">Roll both</button><p data-pick="${key}"></p></fieldset>`;
  function pair(d,key){
    return {pair:[0,1].map(i=>({first:d.get(key+i),again:d.get(key+i+"r")})),choice:d.get(key+"choice")};
  }
  function bindDice(dialog,reroll){
    if(!dialog.querySelector("[data-pair]"))return;
    const form=dialog.querySelector("form");
    function update(){
      const d=new FormData(form);
      let sum=0;
      for(const el of dialog.querySelectorAll("[data-pick]")){
        const k=el.dataset.pick, names=K.tables[k]||K.tables[d.get("reshape")];
        try{
          const {pair:rolls,choice}=pair(d,k);
          const kept=K.choose(rolls,choice,reroll);
          sum+=kept;
          el.textContent=[0,1].map(i=>{const v=K.choose(rolls,i,reroll);return (names?.[v-1]||"Rating")+" ("+v+")";}).join(" / ")+" · keeping "+kept;
        }catch{el.textContent="Enter both dice and any required rerolls.";}
      }
      const out=dialog.querySelector("[data-target]");
      if(out)out.textContent=sum&&![...dialog.querySelectorAll("[data-pick]")].some(e=>e.textContent.startsWith("Enter"))?"Pact target · "+sum:"";
    }
    for(const b of dialog.querySelectorAll("[data-pair]"))b.onclick=()=>{
      for(const i of [0,1]){
        const name=b.dataset.pair+i,v=K.die();
        form.elements[name].value=v;
        if(reroll)form.elements[name+"r"].value=reroll==="high"&&v>=5?K.die():"";
      }
      update();
    };
    form.addEventListener("input",update);update();
  }
  const title=p=>Object.keys(K.tables).map(k=>K.tables[k][p[k]-1]).join(" · ");
  function render(f){
    const s=f.kroot||{},p=s.active;
    return `<section class="ctPanel crKin"><span class="crEyebrow">WHITE DWARF 504 · ${K.army(f)?"KROOT":"T’AU EMPIRE"}</span>
      <h2>Shapers of Pacts</h2>
      ${p?`<h3>${title(p)}</h3><strong>${p.points} / ${K.target(p)} Pact points</strong>
        <progress max="${K.target(p)}" value="${p.points}"></progress>
        <p>${K.tasks[p.task-1]||"Escort · use Safe Passage for agenda points."}</p>
        <p>Finish a battle for 1 point, win for another. Score tasks and agendas in Record game.</p>
        <p>Setback on ${K.risk(p)} or less after muster. ${btn("Abandon Pact")}</p>
        <b>${K.reward(p).name} · ${K.reward(p).xp} XP</b><p>${K.reward(p).extra}</p>`:
        `<p>${s.reroll==="high"?"Reroll 5s and 6s when shaping your next Pact.":s.reroll==="low"?"You may reroll 1s and 2s on your next Pact.":"Roll twice for each aspect and keep one die per pair."}</p>
        ${s.claim?`<p>${s.claim.slots} optional strained recruits remaining</p>${btn("Recruit","Choose recruit Strain")} ${btn("Decline remaining recruits")}`:f.units.some(K.character)?btn("Shape Pact"):"Add a Kroot Character to shape a Pact."}`}
      <h3>Shapers of Flesh</h3><p>Prize tally · ${s.prize||0} / 3 ${s.prize>=3&&!s.prizeStrain?btn("Prize","Spend tally on next recruit"):""}</p>
      ${s.freeRearm?"<p>Next Rearm and Resupply costs 0 RP if used on Kroot.</p>":""}
      ${s.queue?.length||s.prizeStrain?`<p>Add new Kroot units in the catalogue. Pending Strains · ${(s.queue||[]).map(i=>K.strains[i-1][0]).join(", ")} ${s.prizeStrain?" · Prize on next Kroot — "+K.strains[s.prizeStrain-1][0]:""}</p>`:""}
      ${s.hunter?"Add a Kroot Lone-spear in the catalogue for your next battle.":f.units.some(u=>u.fabledHunter)?"Fabled Hunter active until battle end.":f.units.some(K.kroot)?btn("Fabled Hunter","Fabled Hunter · 1 RP"):""}
      <details><summary>Army rules and requisitions</summary><p>When mustering Kroot, select a Kroot Warlord. Non-Kroot T’au allowances are 500 / 1,000 / 1,500 points for Incursion / Strike Force / Onslaught. For the Greater Good remains available to units with that ability.</p><p>Fabled Hunter adds a temporary strained Lone-spear outside supply until battle end. During wrap-up, Reshape the Pact changes one aspect for 2 RP. Sequester Artefact trades 3 Treasure Hunting or Escort points and 2 RP for an Artificer relic. All for the Greater Good spends 1 RP for extra Pact points based on Kroot agenda XP.</p></details>
      ${[["Setbacks",K.setbacks],["Strains · +1 Crusade point",K.strains.map(a=>a.join(" — "))],["Agendas",K.agendas.map(a=>a.name+" — "+a.description)]].map(([label,items])=>`<details><summary>${label}</summary><ol>${items.map(t=>`<li>${esc(t)}</li>`).join("")}</ol></details>`).join("")}
      <h3>Pact history</h3>${(s.history||[]).slice().reverse().map(a=>`<p>${esc(a.at?.slice(0,10))} · ${title(a)} · ${a.points}/${K.target(a)} · ${a.completed?K.reward(a).name:"Abandoned"}</p>`).join("")||"No past Pacts."}
      ${(f.battles||[]).filter(b=>b.pact?.final).slice().reverse().map(b=>`<p>${esc(b.date)} · ${esc(b.result)} · +${esc(b.pact.gain)} before requisitions · ${esc(b.pact.final.points)} total ${esc(K.setbacks[b.pact.setback-1])}</p>`).join("")}</section>`;
  }
  function handle(f,key,modal,commit){
    const shaping=key==="Shape Pact", roll=f.kroot?.reroll;
    const text=shaping?Object.keys(K.tables).map(k=>dice(k,roll)).join("")+'<strong data-target></strong>':
      key==="Abandon Pact"?"Release this Pact without a reward and reroll 5s and 6s next time?":
      key==="Decline remaining recruits"?"Give up the unused recruit slots for this Pact?":
      `<p>${key==="Fabled Hunter"?"Spend 1 RP, then add a new Lone-spear in Add units. It leaves after the battle.":"Choose a Strain before adding a new Kroot unit in Add units. Increase supply first if needed."}</p>${select("strain","Strain",K.strains.map(([n,t],i)=>[i+1,n+" — "+t]))}<button type="button" data-strain>Roll D6</button>`;
    const dialog=modal(key,text,key,async d=>await commit(K.action(f,key,shaping?Object.fromEntries(Object.keys(K.tables).map(k=>[k,pair(d,k)])):{strain:d.get("strain")})));
    if(shaping)bindDice(dialog,roll);
    const b=dialog.querySelector("[data-strain]");
    if(b)b.onclick=()=>dialog.querySelector("[name=strain]").value=K.die();
  }
  const lord=(f,draft)=>K.army(f)?select("warlord","Kroot Warlord",f.units.filter(K.character).map(u=>[u.id,u.name]),draft?.warlord||f.builderDocument?.armyState?.warlordInstanceId):"";
  function setback(f){
    const p=f.kroot?.active;
    if(!K.enabled(f)||!p)return "";
    return `<fieldset><legend>Setback on ${K.risk(p)} or less</legend>${num("check","Muster D6",6,1,"")}${num("setback","Setback D6 if required",6,1,"")}<button type="button" data-risk>Roll setback check</button><p data-effect role="status"></p></fieldset>`;
  }
  function bindRisk(dialog,f){
    const button=dialog.querySelector("[data-risk]");
    if(!button)return;
    const {check,setback}=dialog.querySelector("form").elements;
    const update=()=>{
      const failed=+check.value>0&&+check.value<=K.risk(f.kroot.active);
      setback.disabled=!failed;
      dialog.querySelector("[data-effect]").textContent=failed?K.setbacks[+setback.value-1]||"Roll a setback D6.":check.value?"No setback.":"Enter a D6 or roll.";
    };
    button.onclick=()=>{check.value=K.die();setback.value=+check.value<=K.risk(f.kroot.active)?K.die():"";update();};
    check.oninput=setback.oninput=update;update();
  }
  function wrap(f,catalog){
    if(!K.enabled(f)||!f.units.some(K.kroot)&&!f.kroot?.active)return "";
    const p=f.kroot?.active;
    const relics=catalog.records.filter(a=>a.kind==="relic"&&a.rarity==="Artificer"&&[...f.packs,"Faction"].includes(a.pack)&&(!a.catalogueId||f.units.some(u=>K.character(u)&&global.ArcadienCrusadeEligibility.assess(a,u,f,catalog).status!=="foreign")));
    return `<fieldset><legend>White Dwarf 504 · Kroot</legend><p>Enter each unit’s XP in Agenda XP below. These tallies only affect the Pact and Prize.</p>
    ${check("prize","A Prize for the Shapers · prize destroyed")}
    ${p?`<strong>${title(p)} · ${p.points}/${K.target(p)}</strong>
    ${K.tasks[p.task-1]?num("hits",K.tasks[p.task-1]):""}
    ${num("escort","Safe Passage · conditions met",3)}${check("prey","A Feast for the Kinband · prey destroyed")}${check("find","Find and Retrieve · earned 3+ XP")}
    ${select("rewardUnit","If completed · "+K.reward(p).xp+" XP before reshaping",[["","Decline Character XP"],...picks(f)])}
    ${select("manualSetback","Manual battles · setback (saved games use muster roll)",[["","None"],...K.setbacks.map((t,i)=>[i+1,t])])}
    <details><summary>End-of-battle requisitions</summary>
    ${check("aid","All for the Greater Good · 1 RP")}${num("kxp","XP from WD 504 agendas · meet employer rating for 1 point, 6+ for 2")}
    ${[2,3].includes(p.task)?check("sequester","Sequester Artefact · 2 RP and 3 Pact points")+select("recipient","Character",picks(f))+select("relic","Artificer relic",relics.map(a=>[a.id,a.name]))+check("confirm","I checked the relic conditions"):""}
    ${select("reshape","Reshape the Pact · 2 RP",[["","No change"],...Object.keys(K.tables).map(k=>[k,k])])}${dice("replacement")}</details>`:""}</fieldset>`;
  }
  function parse(d){
    return {escort:+d.get("escort"),prey:d.has("prey"),find:d.has("find"),prize:d.has("prize"),hits:d.get("hits")||0,agendaPoints:+d.get("escort")+Number(d.has("prey"))+Number(d.has("find")),rewardUnit:d.get("rewardUnit"),setback:+d.get("manualSetback"),aid:d.has("aid"),agendaXP:+d.get("kxp"),sequester:d.has("sequester"),recipient:d.get("recipient"),relic:d.get("relic"),confirm:d.has("confirm"),reshape:d.get("reshape"),...pair(d,"replacement")};
  }
  function reference(catalog){
    const sections=[
      ["Kroot armies","Kroot counts as a Faction keyword. A Kroot army may muster up to 500 points of non-Kroot T’au at Incursion, 1,000 at Strike Force or 1,500 at Onslaught. Non-Kroot T’au cannot be Warlord. Units with For the Greater Good keep using it."],
      ["Shapers of Pacts","A force with a Kroot Character and no Pact can roll two D6 separately for each aspect. Keep one result per pair and sum the three ratings. Start at zero points. Abandon before or after battle to release the Pact without reward and reroll 5s and 6s when next shaping.",
        ...Object.entries(K.tables).map(([key,items])=>key+" — "+items.map((t,i)=>(i+1)+" "+t).join(", "))],
      ["Bound to a Pact","After muster roll D6. A 6 or a roll higher than either employer or difficulty passes. Otherwise roll another D6 for the setback.",...K.setbacks.map((s,i)=>(i+1)+" · "+s)],
      ["Pact scoring","Each completed battle gives 1 point plus 1 for a victory. Add agenda points and task points. Meet or exceed the target to finish.",...K.tasks.map((t,i)=>K.tables.task[i]+" — "+(t?"Count one point per qualifying result. "+t:"No separate task score. Safe Passage can earn agenda points."))],
      ["Pact rewards","Use the target, even when you overshoot. Choose one Kroot Character for the XP. Add recruits within Supply Limit.",
        ...[[1,1,1],[3,3,1],[4,4,3],[5,5,5]].map(([employer,task,difficulty])=>{
          const p={employer,task,difficulty},r=K.reward(p);
          return K.target(p)+"–"+(K.target(p)+3)+" · "+r.name+" · "+r.xp+" XP · "+r.extra;
        })],
      ["Shapers of Flesh","Only a reward or specific exception grants a Strain when recruiting Kroot. Choose or roll D6. Each adds 1 Crusade point.",...K.strains.map(([n,t],i)=>(i+1)+" · "+n+" — "+t)],
      ["Requisitions","A force with Kroot may use these requisitions.",
        "Reshape the Pact · 2 RP after battle scoring. Regenerate one aspect and recalculate the target.",
        "Sequester Artefact · 2 RP at battle end. Spend 3 Pact points during Escort or Treasure Hunting to give one Kroot Character an Artificer relic.",
        "All for the Greater Good · 1 RP at battle end. When WD 504 agenda XP earned by Kroot meets the employer rating, add 1 point or 2 for 6+ XP.",
        "Fabled Hunter · 1 RP before battle. Recruit one temporary strained Kroot Lone-spear outside supply. Remove it after battle."],
      ...K.agendas.map(a=>[a.name,a.description]),
      ...catalog.records.filter(a=>a.pack==="White Dwarf"&&a.catalogueId==="d81a-61dd-6d27-a3ce").map(a=>[a.name,a.rarity||global.ArcadienCrusadeEligibility.tableLabel(a,catalog),a.description])
    ];
    return {faction:"Kroot · White Dwarf 504",sections:sections.map(([name,...lines])=>({name,description:lines.join("\n\n")}))};
  }
  global.ArcadienKrootUI={reference,faction,render,handle,lord,setback,bindRisk,wrap,parse,bindDice};
})(window);
