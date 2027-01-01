import json,re,glob
KIND={'session_kind_today':'do a different kind of session today','own_workout':'a workout outside the plan','exercise_swap':'swap an exercise','meal_swap':'swap a planned meal','meal_addition':'put this dish in the plan','session_rebuild':'same session type, different exercises','session_shorten':'shorten today','readiness_lighter':'a lighter session today','train_today':'train on a rest day'}
def card(c):
  if not c: return ''
  a=c['args']; L=[]
  for k,v in a.items():
    if k=='items' and isinstance(v,list): v='; '.join(' '.join(str(i[x]) for x in('exercise','cardio','sets','reps','weight_kg','minutes') if i.get(x)) for i in v)
    if isinstance(v,list): v=', '.join(json.dumps(x) if isinstance(x,dict) else str(x) for x in v)
    L.append(f"{k.replace('_',' ')}: {v}")
  return f"[CARD with Apply / Not now: {KIND.get(c['kind'],c['kind'].replace('_',' '))} ({'; '.join(L)})]"
def clean(t):
  t=re.sub(r'^\s*/\s*','',t); t=re.sub(r'\[BREAK\] ?/? ?','',t); t=re.sub(r'\[QUICK_REPLIES: ?([^\]]*)\]',lambda m:'(buttons: '+' / '.join(x for x in re.findall(r'"([^"]*)"',m[1]) if x!='More detail')+')',t).replace('(buttons: )',''); t=re.sub(r'PERSONAL TRAINER / ','',t); t=re.sub(r'(Personal TrAIner|Just now|\d{1,2}:\d\d ?[AP]M) / ','',t); return re.sub(r'\s+',' ',t).strip()
def load(r,a):
  out={}
  for f in glob.glob(f'out/{r}-{a}.srv.jsonl')+glob.glob(f'out/{r}-{a}.ph.jsonl'):
    for l in open(f):
      d=json.loads(l); k=d['id']+('' if not d.get('r') else f"#{d['r']}")
      out[k]=[(t['said'],clean(t['shown']) if 'shown' in t else (re.sub(r'\n+',' / ',t['reply'])+' '+card(t['card'])).strip()) for t in d['turns']]
  return out
