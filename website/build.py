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
</head>
<body>
{body.strip()}
</body>
</html>
'''
head = head.replace("/media/icon.png", "/media/icon-256.png")
open("website/public/index.html", "w", encoding="utf-8").write(head)
print(len(head))
