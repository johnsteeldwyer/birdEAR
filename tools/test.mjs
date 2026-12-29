import {readFileSync,existsSync} from 'fs'; import assert from 'assert';
import {REGIONS,isIn,makeQuiz,makeChecker,addAnswer,pile,studyWeight,missRate} from '../web/quiz.js';
const W=new URL('../web/',import.meta.url); const J=f=>JSON.parse(readFileSync(new URL(f,W)));
const {birds,groups}=J('birds.json'), rec=J('recordings.json'); const by=Object.fromEntries(birds.map(b=>[b.id,b])), tex=Object.fromEntries(groups.map(g=>[g.id,g.texture]));
for(const r of rec){assert(by[r.birdID]&&r.recordist&&existsSync(new URL('sounds/'+r.file,W)),r.file)}
for(const b of birds){assert(b.sightings>0,b.id+' needs sightings');assert(tex[b.group],b.id+' needs a group');assert(b.description,b.id);
 assert(b.regions&&Object.entries(b.regions).every(([k,n])=>REGIONS.includes(k)&&n>0),b.id+' needs regions')}
assert.equal(new Set(birds.map(b=>b.id)).size,birds.length);
const have=new Set(rec.map(r=>r.birdID));
{const s=birds.filter(b=>have.has(b.id)),q=makeQuiz(s,groups);for(const l of ['easy','medium','hard'])assert.equal(q.pool(l,false).length,s.length,l)}
for(const set of [birds, birds.filter(b=>have.has(b.id))]){ const q=makeQuiz(set,groups);
 for(const l of ['easy','medium','hard']){const pos=[0,0,0,0],seen=new Set; for(let i=0;i<4000;i++){const x=q.ask(l,false);const c=x.choices.map(i=>by[i]),a=by[x.answer];
  assert.equal(new Set(x.choices).size,4);assert(x.choices.includes(x.answer));pos[x.choices.indexOf(x.answer)]++;seen.add(x.answer);
  const k=new Set(c.map(b=>tex[b.group])).size, same=c.filter(b=>b.group===a.group).length;
  if(l==='easy')assert(k===4&&c.every(b=>b===a||b.isFamiliar)); if(l==='medium')assert(k===3&&same===2); if(l==='hard')assert(same===4)}
  assert(pos.every(p=>p>850&&p<1150),pos); console.log(set.length,l,'pool',q.pool(l,false).length,'seen',seen.size)}
 const asked=[];for(let i=0;i<10;i++)asked.push(q.ask('hard',false,asked).answer);assert.equal(new Set(asked).size,10)}
// In a region, only its birds are asked, and wrong choices are local whenever enough local birds fit.
{const s=birds.filter(b=>have.has(b.id));for(const r of REGIONS){const here=s.filter(isIn(r)),q=makeQuiz(s,groups,r);let far=0,n=0;
 for(const l of ['easy','medium','hard']){assert.equal(q.pool(l,false).length,here.length);const seen=new Set;for(let i=0;i<2500;i++){const x=q.ask(l,false),a=by[x.answer],c=x.choices.map(i=>by[i]),away=c.filter(b=>!isIn(r)(b)).length;
  assert(isIn(r)(a));assert.equal(new Set(x.choices).size,4);seen.add(a.id);n++;if(away)far++;
  const alike=here.filter(b=>b.group===a.group).length;
  if(l==='hard')assert.equal(away,Math.max(0,4-alike));if(l==='medium')assert.equal(away,alike>1?0:1);if(l==='easy')assert.equal(away,0)}
  assert.equal(seen.size,here.length)}
 console.log(r,here.length,'birds, questions using a bird from elsewhere',(100*far/n).toFixed(1)+'%')}
 const fl=makeChecker(birds,'Florida');assert.equal(fl('jay','blue-jay'),'right');assert.equal(fl('cardinal','northern-cardinal'),'right');assert.equal(fl("steller's jay",'blue-jay'),'wrong');assert.equal(fl('owl','barred-owl'),'vague');
 assert.equal(makeChecker(birds,'Hawaii')('cardinal','northern-cardinal'),'vague')}
assert.equal(makeQuiz([],groups).ask('easy',true),null);
const ck=makeChecker(birds);
for(const t of birds)for(const n of [t.name,t.scientificName,t.name.toUpperCase(),...t.aliases])for(const a of birds)assert.equal(ck(n,a.id),t===a?'right':'wrong',n);
for(const [t,id,w] of [['cardinal','northern-cardinal','vague'],['iiwi','iiwi','right'],['ʻiʻiwi','iiwi','right'],['apapane','apapane','right'],['hawaii amakihi','hawaii-amakihi','right'],['nene','hawaiian-goose','right'],['the robin','american-robin','right'],['Swainson’s Thrush ','swainsons-thrush','right'],['grey catbird','gray-catbird','right'],['mocking bird','northern-mockingbird','right'],['pileatd woodpecker','pileated-woodpecker','right'],['morning dove','mourning-dove','right'],['hairy woodpecker','downy-woodpecker','wrong'],['owl','barred-owl','vague'],['owl','american-crow','vague'],['penguin','barred-owl','wrong'],[' ','barred-owl','wrong']])assert.equal(ck(t,id),w,t);
for(const [t,id,w] of [['blue','blue-jay','vague'],['common','common-raven','vague'],['and','black-and-white-warbler','vague'],['pileated','pileated-woodpecker','vague'],['pileatd','pileated-woodpecker','vague'],['willow warbler','yellow-warbler','wrong'],['yelolw warbler','yellow-warbler','right'],['ospery','osprey','right'],['jay','blue-jay','vague'],['eagle','bald-eagle','right'],['northen cardnal','northern-cardinal','right']])assert.equal(ck(t,id),w,t);
// Only the picked birds are ever the answer, all come up before a repeat, and none comes up twice running.
{const q=makeQuiz(birds,groups),only=['veery','osprey','worm-eating-warbler'];
 for(const l of ['easy','medium','hard'])for(const w of [false,true])for(let n=0;n<200;n++){const asked=[];for(let i=0;i<10;i++)asked.push(q.ask(l,w,asked,()=>1,only).answer);
  assert(asked.every(a=>only.includes(a)));assert.equal(new Set(asked.slice(0,3)).size,3);assert(asked.every((a,i)=>a!==asked[i-1]))}
 assert.equal(q.ask('hard',false,['veery'],()=>1,['veery']).answer,'veery');assert.equal(q.ask('easy',false,[],()=>1,[]),null)}
const after=s=>[...s].reduce((r,c)=>addAnswer(r,c==='1'),undefined);
for(const [s,p] of [['','new'],['0','learning'],['1','learning'],['11','learning'],['00','tricky'],['0101','tricky'],['111','known'],['00111','known'],['1110','learning'],['11100','tricky'],['0011111','known']])assert.equal(pile(after(s)),p,s);
assert.equal(pile({asked:5,right:1}),'tricky');assert.equal(pile({asked:5,right:5}),'known');assert.equal(pile(addAnswer({asked:5,right:1},true)),'tricky');
assert(studyWeight(after('00'))>studyWeight(after('111')));assert(missRate({asked:10,right:2})>missRate({asked:1,right:0}));console.log('all passed');
