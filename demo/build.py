# Crea una pagina dimostrativa unica, con dati finti, dai file reali dell'app.
import re,base64,sys
r=lambda p:open(p,encoding="utf8").read()
h=r("index.html"); icon="data:image/png;base64,"+base64.b64encode(open("assets/stemma-192.png","rb").read()).decode()
h=re.sub(r'\s*<link rel="(manifest|icon|stylesheet|apple-touch-icon)"[^>]*>','',h); h=re.sub(r'\s*<script src=.*?</script>','',h)
js="".join("<script>"+r(p).replace("</script","<\\/script")+"</script>\n" for p in("demo/mock.js","assets/phone.js","assets/chat.js","assets/settings.js","assets/look.js","assets/nav.js","assets/store.js","assets/forms.js","assets/docs.js","assets/org.js","assets/app.js"))
h=h.replace("</head>","<style>"+r("assets/app.css")+r("assets/chat.css")+re.sub(r"url\((\./)?([^)]+)\)",lambda m:"url(data:"+("font/woff2" if m[2].endswith("woff2") else "image/svg+xml")+";base64,"+base64.b64encode(open("assets/"+m[2],"rb").read()).decode()+")",r("assets/theme.css"))+"</style></head>").replace("</body>",js+"</body>").replace("./assets/stemma-192.png",icon)
h=h.replace("<title>Ispettore","<title>DEMO Ispettore")
open(sys.argv[1],"w",encoding="utf8").write(h)
