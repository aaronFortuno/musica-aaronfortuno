# Música d’Aarón Fortuño

Portal públic de composicions i anàlisi musical. El catàleg d’anàlisi mostra les obres i els compositors. Les fitxes reservades s’obren en un Worker protegit amb Cloudflare Access.

## Editar i compilar

Edita `cataleg.json` i executa `node build.mjs` amb Node.js 24. La sortida és `dist/`. Les composicions poden indicar `any`, `formacio`, `durada`, `idioma`, `credits`, `drets`, `escolta` i `pdf`. Els arxius de publicació pròpia van a `recursos/` i es copien a la compilació només si una fitxa hi fa referència. Una fitxa amb `publica: false` queda fora de la compilació.

Les entrades d’anàlisi amb accés reservat inclouen el títol, el compositor i l’identificador. Els PDF i els fitxers MuseScore reservats es despleguen únicament al Worker protegit. Les entrades obertes poden portar un camp `url` públic.

Per publicar el **Mapa de calor** d’una obra, afegeix el PNG aprovat a `recursos/<id>/perfil.png` i el camp `"perfil": "perfil.png"` a l’entrada corresponent de `cataleg.json`. La imatge s’obre a la fila del catàleg i es pot descarregar. El camp és independent de l’accés a la partitura.

## GitHub Pages

A **Settings → Pages**, selecciona **GitHub Actions**. Afegeix `musica.aaronfortuno.com` a **Custom domain** abans de desar el CNAME `musica.aaronfortuno.com. → aaronfortuno.github.io.` al DNS. Quan es validi el certificat, activa **Enforce HTTPS**.

A **Settings → Secrets and variables → Actions → Variables**, defineix `ANALISI_PRIVADA_URL` amb l’adreça base HTTPS del Worker quan la prova amb mostres hagi passat. Torna a executar l’acció de Pages. Les fitxes reservades mostraran un enllaç a la pàgina corresponent del Worker.

Imatge de portada de domini públic, manuscrit de J. S. Bach, BWV 998. [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Bach,_Prelude,_Fugue_and_Allegro_in_E-flat_major,_BWV_998_manuscript.jpg)
