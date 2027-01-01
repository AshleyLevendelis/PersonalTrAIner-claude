# run.py <port> <out> <casefile> [ids] : plays cases against one arm, one at a time, as the app would.
import json,sys,time,urllib.request
port,out,cf=sys.argv[1:4]; only=set(sys.argv[4].split(',')) if len(sys.argv)>4 else None
P=json.load(open('persons.json')); C=json.load(open(cf))
OPEN='[OPEN: the app is showing a card for this and they have not answered it yet]'
def words(b):
  p=b.get('proposal'); r=(b.get('reply') or '').strip(); k=None; a=None
  if p: k=p.get('kind'); a=p.get('rawArgs',{})
  else:
    for key,v in b.items():
      if isinstance(v,dict) and ('rawArgs' in v or key in('logWorkout','action','offer','receipt')): k=v.get('tool') or v.get('kind') or key; a=v.get('rawArgs',v)
  if not k: return r,None
  a={x:y for x,y in (a or {}).items() if x not in('origin_verbatim_quote','reason') and y not in(None,'',[])}
  return r,{'kind':k.replace('propose_',''),'args':a}
for c in C:
  if only and c['id'] not in only: continue
  ctx=dict(P[c.get('who','gym')]); ctx.update(c.get('ctx',{})); hist=[dict(h) for h in c.get('history',[])]; turns=[]
  for m in c['turns']:
    t0=time.time()
    for i in range(3):
      try:
        q=urllib.request.Request(f'http://127.0.0.1:{port}/',data=json.dumps({'message':m,'history':hist[-20:],'context':ctx}).encode(),headers={'Content-Type':'application/json'})
        b=json.loads(urllib.request.urlopen(q,timeout=90).read()); break
      except Exception as e: b={'reply':f'[ERROR {e}]'}; time.sleep(3)
    r,card=words(b); turns.append({'said':m,'reply':r,'card':card,'ms':int((time.time()-t0)*1000),'raw':{k:v for k,v in b.items() if k not in('reply','proposal')}})
    if card:
      txt=(r+'\n' if r else '')+'[the app showed a card: '+card['kind'].replace('_',' ')+' '+json.dumps(card['args'])+']'
      for t in hist: t['content']=t['content'].replace(OPEN+' ','[CLOSED: this offer timed out unanswered — nothing was changed] ')
      txt=OPEN+' '+txt
    else: txt=r or '(no reply)'
    hist+=[{'role':'user','content':m},{'role':'assistant','content':txt}]
  open(out,'a').write(json.dumps({'id':c['id'],'set':c.get('set'),'who':c.get('who','gym'),'turns':turns})+'\n')
