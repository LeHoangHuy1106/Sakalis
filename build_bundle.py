"""Build the classic browser bundle for the static Netlify site."""
from pathlib import Path
import re
base=Path(__file__).parent/'assets/js'
data=(base/'data.js').read_text(encoding='utf8')
flip=(base/'paper-stack.js').read_text(encoding='utf8')
volume=(base/'volume-book.js').read_text(encoding='utf8')
cover=(base/'cover-art.js').read_text(encoding='utf8')
site=(base/'site.js').read_text(encoding='utf8')
site,n=re.subn(r"(?m)^import\s+\{[^\n]+\}\s+from\s+['\"]\./data\.js['\"];\s*",'',site,count=1)
assert n==1,'Cannot find data.js import'
data=re.sub(r'(?m)^export\s+','',data)
flip=re.sub(r'(?m)^export\s+','',flip)
out='/* SAKALIS v10 · Vanilla JavaScript / Classic bundle. */\n\'use strict\';\n\n'+data+'\n\n'+cover+'\n\n'+flip+'\n\n'+volume+'\n\n'+site
(base/'site.bundle.js').write_text(out,encoding='utf8')
print('Wrote',base/'site.bundle.js',len(out))
