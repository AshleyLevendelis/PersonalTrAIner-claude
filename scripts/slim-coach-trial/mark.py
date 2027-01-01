# mark.py <out> <arms e.g. r1:A,r1:B,r1:C> [idfile filter]  -> three blind markers (MARKER names the model)
import json,random,subprocess,sys,re,concurrent.futures as F
from lib import load
out=sys.argv[1]; arms=sys.argv[2].split(','); ids=set(sys.argv[3].split(',')) if len(sys.argv)>3 and sys.argv[3]!='all' else None
WHO={'gym':"Wednesday midday. Trains 4 days (Mon Push & Press, Wed Squat & Carry, Thu Upper Pull & Core, Fri Hinge & Legs), building muscle and fitness, full gym plus dumbbells, intermediate. Week 1 of the plan. Monday's session and all last week were missed, nothing logged this week. Today: Front Squat 4x8-9 @ 57.5kg, Suitcase Carry, Cossack Squat, Chair Leg Extension, Dumbbell Calf Raise. Targets about 2,740 kcal, 160g protein. Dinner planned: salmon, potatoes, greens. No injuries.",
'beg':"Rosa, 58, a beginner, Wednesday evening. Two sessions a week in her living room with dumbbells up to 12 kg. Losing fat (79 kg, down 0.4 kg in 2 weeks). Did all of Monday's session. Next session is tomorrow (dumbbell Romanian deadlift, shoulder press, step-ups, curls, side plank). 1,700 kcal, 105g protein. Nervous of gyms, looks after grandchildren on Fridays.",
'adv':"Kofi, 31, 88 kg, advanced lifter, full gym, building muscle, 5 days, Thursday midday. Bench 115 kg stuck at about 7,6,6,5 for three weeks. Squatted 150 kg x 8 yesterday. Today is Push B (Overhead Press 70 kg). Week 7 of 16, week 8 is the planned lighter week. Night-shift nurse every other week. 3,250 kcal."}
T=[load(*a.split(':')) for a in arms]
W={c['id']:c.get('who','gym') for f in('convs.json','sixty.json') for c in json.load(open(f))}
keys=[k for k in sorted(T[0]) if all(k in t for t in T) and (ids is None or k.split('#')[0] in ids)]
L='XYZW'[:len(arms)]
ASK="""You are judging text conversations between people and a fitness and nutrition coach inside an app. For each conversation the same person's messages were answered by %d different coaches, labelled %s in a random order that changes every time. A CARD or 'Apply / Not now' is the app's own offer of a change, which the coach chose to put up; it is how the coach does things, so judge whether it is the right thing to offer. The person's messages are fixed, so do not blame a coach when a later message does not quite fit its earlier reply, but do notice whether it coped.
For each coach in each conversation give whole marks 1 to 10 for: heard (did it hear what was said, including what was said earlier), did (did it do or answer it), specific (specific to this person), correct (sound coaching and true to the facts given), human (10 = a real person texting, 1 = a script), keep (would this person keep talking to it). Use the whole scale; 5 is mediocre. Then rank the coaches best first (no ties), and give a weakness for each in at most 15 words.
Answer with ONLY a JSON array, one object per conversation: {"id":"..","marks":{"X":{"heard":n,"did":n,"specific":n,"correct":n,"human":n,"keep":n},...},"rank":["X",..],"weak":{"X":"..",...}}"""%(len(arms),', '.join(L))
def job(a):
  m,chunk=a; rnd=random.Random(f'{out}{m}{chunk[0]}'); key={}; txt=[]
  for k in chunk:
    o=list(range(len(arms))); rnd.shuffle(o); key[k]={L[i]:arms[o[i]] for i in range(len(arms))}
    b=[f"=== CONVERSATION {k}\nTHE PERSON: {WHO[W.get(k.split('#')[0],'gym')]}"]
    for i in range(len(arms)):
      b.append(f"--- COACH {L[i]}"); b+= [f"Them: {s}\nCoach: {r[:1100]}" for s,r in T[o[i]][k]]
    txt.append('\n'.join(b))
  for _ in range(3):
    r=subprocess.run(['claude','-p','--model',__import__('os').environ['MARKER'],'--tools','','--setting-sources',''],input=ASK+'\n\n'+'\n\n'.join(txt),capture_output=True,text=True,timeout=900).stdout
    try: d=json.loads(r[r.index('['):r.rindex(']')+1]); assert len(d)==len(chunk); break
    except Exception as e: d=[]
  return [dict(id=x['id'],m=m,marks={key[x['id']][l]:v for l,v in x['marks'].items()},rank=[key[x['id']][l] for l in x['rank']],weak={key[x['id']][l]:v for l,v in x['weak'].items()}) for x in d if x['id'] in key]
n=10; jobs=[(m,keys[i:i+n]) for m in range(3) for i in range(0,len(keys),n)]
res=[]
with F.ThreadPoolExecutor(3) as e:
  for r in e.map(job,jobs): res+=r
json.dump(res,open(f'out/{out}.marks.json','w'))
def rep(res):
  Q=['heard','did','specific','correct','human','keep']
  for a in arms:
    v={q:[r['marks'][a][q] for r in res] for q in Q}; al=sum(map(sum,v.values()))/sum(map(len,v.values()))
    wins={b:sum(r['rank'].index(a)<r['rank'].index(b) for r in res)/len(res) for b in arms if b!=a}
    print(a,'mean %.2f'%al,' '.join(f"{q} {sum(x)/len(x):.2f}" for q,x in v.items()),'| beats',{b:f'{w:.0%}' for b,w in wins.items()},'| first',f"{sum(r['rank'][0]==a for r in res)/len(res):.0%}")
print(len(keys),'conversations',len(res),'marks'); rep(res)
