from html.parser import HTMLParser
import re
class Finished(Exception):pass
class IpaParser(HTMLParser):
 def __init__(self):super().__init__();self.depth=0;self.parts=[]
 def handle_starttag(self,tag,attrs):
  if tag=='span':self.depth+=1
 def handle_endtag(self,tag):
  if tag=='span':
   self.depth-=1
   if self.depth==0:raise Finished()
 def handle_data(self,data):self.parts.append(data)
def extract_ipa(section):
 m=re.search(r'<span class="ipa(?:\s[^"\n]*)?"[^>]*>',section)
 if not m:return None
 p=IpaParser()
 try:p.feed(section[m.start():])
 except Finished:pass
 return ''.join(p.parts).strip().strip('/')
