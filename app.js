(()=>{
// ===== Config =====
const MAX_HP = 30;
const MAX_MANA = 10;
const START_HAND = 5;
const START_MANA = 1;

// Relation multipliers
const ADV = 1.5;
const DIS = 0.5;

// Elements & icons
const EMOJI = {fire:"🔥", water:"💧", air:"💨", earth:"🌱", light:"✨", shadow:"🌑"};
const NAME  = {fire:"火", water:"水", air:"風", earth:"土", light:"光", shadow:"影"};

// Rock-paper-scissors loop + Light/Shadow
const BEATS = { fire:"air", air:"earth", earth:"water", water:"fire" }; // light/shadow handled separately

// Cards (id, name, cost, type, element?, effectFn description)
const CARDS = [
  // Element attacks
  {id:"fire_bolt",   cls:"fire",  emoji:"🔥", name:"ファイアボルト", cost:2, element:"fire",
    desc:"攻撃5。相手に 燃焼(1)x2T",
    play:(ctx, you, foe, state)=>{ let dmg = 5 + you.bonus; you.bonus=0; applyHit(ctx, you, foe, dmg, "fire"); foe.burn = Math.max(foe.burn, 2); }},
  {id:"water_wave",  cls:"water", emoji:"💧", name:"ウォーターウェイブ", cost:2, element:"water",
    desc:"攻撃4。自分HP+2",
    play:(ctx, you, foe, state)=>{ let dmg=4 + you.bonus; you.bonus=0; applyHit(ctx, you, foe, dmg, "water"); heal(you, 2, ctx); }},
  {id:"earth_guard", cls:"earth", emoji:"🌱", name:"アースガード", cost:2, element:"earth",
    desc:"攻撃3。シールド+2",
    play:(ctx, you, foe, state)=>{ let dmg=3 + you.bonus; you.bonus=0; applyHit(ctx, you, foe, dmg, "earth"); you.shield += 2; ctx.log(`${state.me?'あなた':'AI'}のシールド+2`);} },
  {id:"air_slice",   cls:"air",   emoji:"💨", name:"エアスライス", cost:2, element:"air",
    desc:"攻撃4。50%で追加+2",
    play:(ctx, you, foe, state)=>{ let dmg=4 + you.bonus; you.bonus=0; if(Math.random()<0.5){ dmg+=2; ctx.log("追撃+2!"); } applyHit(ctx, you, foe, dmg, "air"); }},
  {id:"light_strike",cls:"light", emoji:"✨", name:"ライトストライク", cost:3, element:"light",
    desc:"攻撃4。守護(致死ダメでHP1残る)付与",
    play:(ctx, you, foe, state)=>{ let dmg=4 + you.bonus; you.bonus=0; applyHit(ctx, you, foe, dmg, "light"); you.aegis = true; ctx.log("守護を得た(次の致死ダメでHP1残る)"); }},
  {id:"shadow_lash", cls:"shadow",emoji:"🌑", name:"シャドウラッシュ", cost:3, element:"shadow",
    desc:"攻撃4。相手 弱体(-1)",
    play:(ctx, you, foe, state)=>{ let dmg=4 + you.bonus; you.bonus=0; applyHit(ctx, you, foe, dmg, "shadow"); foe.weaken = Math.max(foe.weaken,1); ctx.log("相手に弱体-1付与"); }},
  // Utility
  {id:"guard",       cls:"util",  emoji:"🛡️", name:"ガード", cost:1,
    desc:"シールド+3（受けるダメージを軽減）",
    play:(ctx, you, foe, state)=>{ you.shield += 3; ctx.log(`${state.me?'あなた':'AI'}のシールド+3`);} },
  {id:"heal",        cls:"util",  emoji:"➕", name:"ヒール", cost:2,
    desc:"HP+5",
    play:(ctx, you, foe, state)=>{ heal(you, 5, ctx);} },
  {id:"charge",      cls:"util",  emoji:"⚡", name:"チャージ", cost:1,
    desc:"次の攻撃ダメージ+2",
    play:(ctx, you, foe, state)=>{ you.bonus += 2; ctx.log(`${state.me?'あなた':'AI'}は次の攻撃+2`) } },
  {id:"pierce",      cls:"util",  emoji:"🎯", name:"ピアース", cost:1,
    desc:"このターンの不利相性を無視",
    play:(ctx, you, foe, state)=>{ you.pierce = true; ctx.log("このターン相性の不利を無視"); } },
];

// Deck builder: 3x each attack, 2x each util = 18 + 8 = 26
function buildDeck(){
  const atk = CARDS.slice(0,6).flatMap(c=>Array(3).fill(c.id));
  const utl = CARDS.slice(6).flatMap(c=>Array(2).fill(c.id));
  const d = [...atk, ...utl];
  for(let i=d.length-1;i>0;i--){ const j=(Math.random()*(i+1))|0; [d[i],d[j]]=[d[j],d[i]]; }
  return d;
}

function cardById(id){ return CARDS.find(c=>c.id===id); }

// ===== Game state =====
const S = {
  turn:1,
  me:{ hp:MAX_HP, mana:START_MANA, deck:buildDeck(), hand:[], bonus:0, shield:0, burn:0, weaken:0, aegis:false, pierce:false },
  ai:{ hp:MAX_HP, mana:START_MANA, deck:buildDeck(), hand:[], bonus:0, shield:0, burn:0, weaken:0, aegis:false, pierce:false },
  log:[]
};

// ===== UI Refs =====
const handEl = document.getElementById('hand');
const logEl = document.getElementById('log');
const hpMeBar = document.getElementById('hpMeBar');
const hpAIBar = document.getElementById('hpAIBar');
const hpMeVal = document.getElementById('hpMeVal');
const hpAIVal = document.getElementById('hpAIVal');
const manaMeFill = document.getElementById('manaMeFill');
const manaAIFill = document.getElementById('manaAIFill');
const manaMeVal = document.getElementById('manaMeVal');
const manaAIVal = document.getElementById('manaAIVal');
const turnEl = document.getElementById('turn');
const deckCountMe = document.getElementById('deckCountMe');
const deckCountAI = document.getElementById('deckCountAI');
const buffsMe = document.getElementById('buffsMe');
const buffsAI = document.getElementById('buffsAI');
const resetBtn = document.getElementById('reset');

resetBtn.addEventListener('click', ()=>window.location.reload());

function log(m){ const t=new Date().toLocaleTimeString(); S.log.push(`[${t}] ${m}`); renderLog(); }
function renderLog(){ logEl.innerHTML = S.log.slice(-200).map(x=>x).join('<br>'); logEl.scrollTop = logEl.scrollHeight; }

function drawTo(P, n){
  while(P.hand.length < n){
    if(P.deck.length===0) break;
    P.hand.push(P.deck.pop());
  }
}

function startTurn(P, isMe){
  // mana grows
  P.mana = Math.min(MAX_MANA, P.mana + 1);
  drawTo(P, START_HAND);
  if(isMe) log("あなたのターン");
  // burn ticks at start of own turn
  if(P.burn>0){
    const dmg = 1;
    P.burn -= 1;
    damageDirect(P, dmg, { fromBurn:true, me:isMe });
    log(`${isMe?"あなた":"AI"}は燃焼で1ダメージ（残り${P.burn}T）`);
  }
}

function endTurn(P, isMe){
  // reset per-turn flags
  P.pierce = false;
  // weaken depletes after it affects one attack; handled in attack calc
}

function getMultiplier(attackerElem, defenderElem, attacker){
  if(!attackerElem || !defenderElem) return 1;
  if(attackerElem==='light' && defenderElem==='shadow') return ADV;
  if(attackerElem==='shadow' && defenderElem==='light') return ADV;
  // RPS
  if(BEATS[attackerElem]===defenderElem) return ADV;
  if(BEATS[defenderElem]===attackerElem){
    // if attacker has pierce, ignore disadvantage
    return attacker.pierce ? 1 : DIS;
  }
  return 1;
}

function applyHit(ctx, atk, def, baseDamage, elem){
  // weaken affects attacker's outgoing damage once
  let out = baseDamage + atk.bonus;
  atk.bonus = 0;
  if(atk.weaken>0){ out = Math.max(0, out-1); atk.weaken=0; ctx.log("弱体のため与ダメ-1"); }
  const mult = getMultiplier(elem, ctx.foeElem, atk);
  let dmg = Math.round(out * mult);

  // defender shield
  if(def.shield>0 && dmg>0){
    const cut = Math.min(def.shield, dmg);
    dmg -= cut; def.shield -= cut;
    ctx.log(`シールドが${cut}軽減（残${def.shield}）`);
  }

  // apply
  damageDirect(def, dmg, { me:ctx.defIsMe===true });

  // If defender had aegis and would die, set to 1 and consume
  if(def.hp<=0 && def.aegis){
    def.hp = 1; def.aegis = false;
    ctx.log("守護によりHP1で踏みとどまった！");
  }
}

function heal(P, amount, ctx){
  const before = P.hp;
  P.hp = Math.min(MAX_HP, P.hp + amount);
  ctx.log(`HP +${P.hp-before}`);
}

function damageDirect(P, dmg, meta={}){
  P.hp = Math.max(0, P.hp - dmg);
}

function render(){
  // numbers
  hpMeVal.textContent = S.me.hp; hpAIVal.textContent = S.ai.hp;
  hpMeBar.style.setProperty('--hp', (S.me.hp/MAX_HP)*100);
  hpAIBar.style.setProperty('--hp', (S.ai.hp/MAX_HP)*100);
  manaMeFill.style.width = `${(S.me.mana/MAX_MANA)*100}%`;
  manaAIFill.style.width = `${(S.ai.mana/MAX_MANA)*100}%`;
  manaMeVal.textContent = `${S.me.mana}/${MAX_MANA}`;
  manaAIVal.textContent = `${S.ai.mana}/${MAX_MANA}`;
  turnEl.textContent = S.turn;
  deckCountMe.textContent = `${S.me.deck.length}枚`;
  deckCountAI.textContent = `${S.ai.deck.length}枚`;

  // buffs
  renderBuffs(S.me, buffsMe);
  renderBuffs(S.ai, buffsAI);

  // hand
  handEl.innerHTML='';
  S.me.hand.forEach((id, idx)=>{
    const C = cardById(id);
    const enough = S.me.mana >= C.cost;
    const div = document.createElement('div');
    div.className = `card ${C.cls}` + (enough? '' : ' disabled');
    div.innerHTML = `
      <div class="top">
        <span class="name">${C.emoji} ${C.name}</span>
        <span class="cost">Cost ${C.cost}</span>
      </div>
      <div class="art">${C.emoji}</div>
      <div class="note">${C.desc}</div>
    `;
    if(enough){
      div.addEventListener('click', ()=> playCard(idx));
    }
    handEl.appendChild(div);
  });
}

function renderBuffs(P, el){
  el.innerHTML='';
  if(P.shield>0) addBuff(el, "🛡️ Shield "+P.shield);
  if(P.bonus>0) addBuff(el, "⚡ Charge +"+P.bonus);
  if(P.burn>0) addBuff(el, "🔥 Burn "+P.burn+"T");
  if(P.weaken>0) addBuff(el, "🔻 Weaken "+P.weaken);
  if(P.aegis) addBuff(el, "✨ Aegis");
}

function addBuff(el, txt){
  const b = document.createElement('span');
  b.className = 'buff'; b.textContent = txt;
  el.appendChild(b);
}

function drawIfNeeded(){
  drawTo(S.me, START_HAND);
  drawTo(S.ai, START_HAND);
}

function init(){
  drawIfNeeded();
  renderLog();
  render();
}

function playCard(myIdx){
  // Player plays
  const myId = S.me.hand.splice(myIdx,1)[0];
  const Cme = cardById(myId);
  S.me.mana -= Cme.cost;

  // AI chooses
  const aiIdx = chooseAI();
  const aiId = S.ai.hand.splice(aiIdx,1)[0];
  const Cai = cardById(aiId);
  S.ai.mana -= Cai.cost;

  log(`あなた：${Cme.name} ／ AI：${Cai.name}`);

  // Determine each element for multiplier
  const ctx = {
    log, foeElem: null, defIsMe:false
  };

  // We'll resolve simultaneously, but order doesn't matter for non-lethal with aegis check on each
  // Set defender element for each hit calculation
  ctx.foeElem = Cai.element || null;
  ctx.defIsMe = false;
  Cme.play(ctx, S.me, S.ai, {me:true});

  ctx.foeElem = Cme.element || null;
  ctx.defIsMe = true;
  Cai.play(ctx, S.ai, S.me, {me:false});

  // End of turn processing
  endTurn(S.me, true);
  endTurn(S.ai, false);

  // Draw up for next turn & grow mana
  S.turn += 1;
  startTurn(S.me, true);
  startTurn(S.ai, false);
  drawIfNeeded();

  render();
  checkEnd();
}

function chooseAI(){
  // If not enough mana for any card, grow mana and draw (shouldn't happen with cost1 in deck)
  // Heuristics:
  // 1. If HP low (<=8) and has heal -> use
  const healIdx = S.ai.hand.findIndex(id=>id==='heal');
  if(S.ai.hp<=8 && healIdx!==-1 && S.ai.mana >= cardById('heal').cost) return healIdx;
  // 2. If expecting to take big hit (player has bonus) -> guard if possible
  const guardIdx = S.ai.hand.findIndex(id=>id==='guard');
  if(S.me.bonus>=2 && guardIdx!==-1 && S.ai.mana >= cardById('guard').cost) return guardIdx;
  // 3. Prefer playable cards with max (estimated damage or utility)
  let best = -1, bestScore = -999;
  for(let i=0;i<S.ai.hand.length;i++){
    const id = S.ai.hand[i];
    const C = cardById(id);
    if(S.ai.mana < C.cost) continue;
    let score = 0;
    if(C.element){
      // Prefer advantage vs last player element in history (rough)
      const lastAtk = lastAttackElem(S.me);
      if(lastAtk){
        const mult = getMultiplier(C.element, lastAtk, S.ai);
        score += (mult===ADV? 3 : mult===DIS? -2 : 0);
      }
      score += 2; // attacks are good
    }else{
      // util weights
      if(id==='charge') score += 1.5;
      if(id==='pierce') score += 1.0;
      if(id==='guard') score += 1.2;
    }
    // prefer cheaper if similar
    score += Math.max(0, 3 - C.cost*0.5);
    if(score>bestScore){ bestScore=score; best=i; }
  }
  if(best!==-1) return best;
  // fallback: pick any playable
  for(let i=0;i<S.ai.hand.length;i++){ const C = cardById(S.ai.hand[i]); if(S.ai.mana>=C.cost) return i; }
  // last resort: draw pass (should not happen)
  return 0;
}

function lastAttackElem(P){
  // Inspect last card in hand history? For simplicity none; could be tracked; return null
  return null;
}

function checkEnd(){
  if(S.me.hp<=0 || S.ai.hp<=0){
    const msg = S.me.hp>0 ? "あなたの勝ち！" : (S.ai.hp>0 ? "AIの勝ち！" : "引き分け！");
    alert(`${msg}  最終: あなた${S.me.hp} / AI ${S.ai.hp}`);
    window.location.reload();
  }
}

// Bootstrap
// Start-of-game: provide opening mana growth for both
startTurn(S.me, true);
startTurn(S.ai, false);
init();
render();

})();