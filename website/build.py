import json, re, sys
src = open("website/src/Lyrics.dc.html", encoding="utf-8").read()
names = json.load(open("website/names.json"))
for b, n in names.items():
    src = src.replace("/_blob/" + b, "/media/" + n)
assert "/_blob/" not in src
helmet = src.split("<helmet>", 1)[1].split("</helmet>", 1)[0]
body = src.split("<x-dc>", 1)[1].split("</x-dc>", 1)[0].split("</helmet>", 1)[1]
# phones: pairs use minmax(400px,1fr); keep desktop identical, let narrow screens shrink
body = body.replace("minmax(400px, 1fr)", "minmax(min(400px, 100%), 1fr)")
# phones: header stays on one row; the app window is scaled to fit instead of scrolling sideways
body = body.replace('<header style="', '<header class="hdr" style="', 1)
assert 'style="overflow-x: auto; border-radius: 14px"' in body and body.count("min-width: 960px") == 1
body = body.replace('style="overflow-x: auto; border-radius: 14px"', 'class="appfit" style="overflow: hidden; border-radius: 14px"')
assert body.count('style="position: relative; height: 240px; margin-top: 24px"') == 1
body = body.replace('style="position: relative; height: 240px; margin-top: 24px"', 'class="words" style="position: relative; height: 240px; margin-top: 24px"')
# Download buttons open the newest release (GitHub falls back to the releases list while there is none)
body = body.replace('href="https://github.com/akulebyakin/nt-show/releases"', 'href="https://github.com/akulebyakin/nt-show/releases/latest"')
# Footer: a link to the knowledge base (ntshow.app/help, built from website/help)
GH = '<a href="https://github.com/akulebyakin/nt-show" style="color: #a0a0aa">GitHub</a>'
assert body.count(GH) == 1
body = body.replace(GH, '<a href="/help/" style="color: #a0a0aa">Помощь</a>' + GH)
MOBILE = """<style>
@media (max-width: 600px){
.hdr{flex-wrap:nowrap!important;padding:16px 20px!important;gap:12px!important}
.hdr img{width:32px!important;height:32px!important}
.hdr a{padding:10px 16px!important;font-size:14px!important}
.words{height:150px!important}
}
.appfit>div{transform-origin:0 0}
</style>
<script>
(function(){
  function fit(){
    document.querySelectorAll('.appfit').forEach(function(w){
      var a=w.firstElementChild, W=960, cw=w.clientWidth;
      if(cw<W){var k=cw/W;a.style.width=W+'px';a.style.transform='scale('+k+')';w.style.height=(a.offsetHeight*k)+'px';}
      else{a.style.width='';a.style.transform='';w.style.height='';}
    });
  }
  window.addEventListener('resize',fit);window.addEventListener('load',fit);document.addEventListener('DOMContentLoaded',fit);
  if(window.ResizeObserver)document.addEventListener('DOMContentLoaded',function(){document.querySelectorAll('.appfit').forEach(function(w){new ResizeObserver(fit).observe(w.firstElementChild)})});
})();
</script>"""
head = f'''<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>NT Show — песни, Библия, видео и эфир на одном экране</title>
<meta name="description" content="NT Show — бесплатная программа для служений: слова песен, Библия, видео, облако и трансляция. Форк FreeShow, GPL-3.0. Для Mac.">
<meta name="theme-color" content="#000000">
<link rel="icon" type="image/png" href="/media/icon-64.png">
<link rel="apple-touch-icon" href="/media/icon-180.png">
<meta property="og:type" content="website">
<meta property="og:url" content="https://ntshow.app/">
<meta property="og:title" content="NT Show">
<meta property="og:description" content="Песни, Библия, видео, облако и эфир на одном экране. Форк FreeShow, GPL-3.0.">
<meta property="og:image" content="https://ntshow.app/media/og.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
{helmet.strip()}
{MOBILE}
</head>
<body>
{body.strip()}
</body>
</html>
'''
head = head.replace("/media/icon.png", "/media/icon-256.png")
open("website/public/index.html", "w", encoding="utf-8").write(head)
print(len(head))
