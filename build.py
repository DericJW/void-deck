# joins src/ into the single index.html that GitHub Pages serves. Run: python3 build.py
import re,os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
h=open('src/index.html').read()
h=re.sub(r'<meta name="claude:search".*?>\n','<meta name="description" content="Singapore card games with friends: Taiti, Asshole Taiti, Floating Bridge, Contract Bridge, Cheat and Ban Luck.">\n<meta property="og:title" content="Void Deck">\n<meta property="og:description" content="Singapore card games with your kakis">\n',h,count=1)
h=h.replace('<claude-share></claude-share>','')
js=lambda f:'<script>\n'+open('src/'+f).read()+'</script>'
h=h.replace('<script src="engine.js"></script>','<script src="https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js"></script>\n'+js('net.js')+'\n'+js('engine.js'))
for f in('art.js','app.js'): h=h.replace(f'<script src="{f}"></script>',js(f))
assert 'src="' not in h.replace('src="https://cdn.jsdelivr','') and h.count('</script>')==5
open('index.html','w').write(h); print(len(h))
