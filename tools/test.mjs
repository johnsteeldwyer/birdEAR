import {readFileSync,existsSync} from 'fs'; import assert from 'assert';
import {makeQuiz,makeChecker,missWeight} from '../web/quiz.js';
const W=new URL('../web/',import.meta.url); const J=f=>JSON.parse(readFileSync(new URL(f,W)));
const {birds,groups}=J('birds.json'), rec=J('recordings.json'); const by=Object.fromEntries(birds.map(b=>[b.id,b])), tex=Object.fromEntries(groups.map(g=>[g.id,g.texture]));
for(const r of rec){assert(by[r.birdID]&&r.recordist&&existsSync(new URL('sounds/'+r.file,W)),r.file)}
const have=new Set(rec.map(r=>r.birdID));
for(const set of [birds, birds.filter(b=>have.has(b.id))]){ const q=makeQuiz(set,groups);
 for(const l of ['easy','medium','hard']){const pos=[0,0,0,0],seen=new Set; for(let i=0;i<4000;i++){const x=q.ask(l,false);const c=x.choices.map(i=>by[i]),a=by[x.answer];
  assert.equal(new Set(x.choices).size,4);assert(x.choices.includes(x.answer));pos[x.choices.indexOf(x.answer)]++;seen.add(x.answer);
  const k=new Set(c.map(b=>tex[b.group])).size, same=c.filter(b=>b.group===a.group).length;
  if(l==='easy')assert(k===4&&c.every(b=>b.isFamiliar)); if(l==='medium')assert(k===3&&same===2); if(l==='hard')assert(same===4)}
  assert(pos.every(p=>p>850&&p<1150),pos); console.log(set.length,l,'pool',q.pool(l,false).length,'seen',seen.size)}
 const asked=[];for(let i=0;i<10;i++)asked.push(q.ask('hard',false,asked).answer);assert.equal(new Set(asked).size,10)}
assert.equal(makeQuiz([],groups).ask('easy',true),null);
const ck=makeChecker(birds);
for(const t of birds)for(const n of [t.name,t.scientificName,t.name.toUpperCase(),...t.aliases])for(const a of birds)assert.equal(ck(n,a.id),t===a?'right':'wrong',n);
for(const [t,id,w] of [['cardinal','northern-cardinal','right'],['the robin','american-robin','right'],['Swainson’s Thrush ','swainsons-thrush','right'],['grey catbird','gray-catbird','right'],['mocking bird','northern-mockingbird','right'],['pileatd woodpecker','pileated-woodpecker','right'],['morning dove','mourning-dove','right'],['hairy woodpecker','downy-woodpecker','wrong'],['owl','barred-owl','vague'],['owl','american-crow','vague'],['penguin','barred-owl','wrong'],[' ','barred-owl','wrong']])assert.equal(ck(t,id),w,t);
assert.equal(missWeight({asked:2,right:1}),2);console.log('all passed');
