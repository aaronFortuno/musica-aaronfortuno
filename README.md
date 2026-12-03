# Música d’Aarón Fortuño

Portal públic de composicions i anàlisi musical. El catàleg d’anàlisi mostra les obres i els compositors. Les fitxes reservades s’obren en un repositori privat de GitHub.

## Editar i compilar

Edita `cataleg.json` i executa `node build.mjs` amb Node.js 24. La sortida és `dist/`. Les composicions poden indicar `any`, `formacio`, `durada`, `idioma`, `credits`, `drets`, `escolta` i `pdf`. Els arxius de publicació pròpia van a `recursos/` i es copien a la compilació només si una fitxa hi fa referència. Una fitxa amb `publica: false` queda fora de la compilació.

Les entrades d’anàlisi amb accés reservat inclouen el títol, el compositor i l’identificador. Les entrades obertes poden portar un camp `url` públic. Per a una entrada reservada, `url` apunta a la carpeta de l’obra al repositori privat, amb una adreça del tipus `https://github.com/<compte>/<repositori>/tree/main/<id>`.

Per publicar el **Mapa de calor** d’una obra, afegeix el PNG aprovat a `recursos/<id>/perfil.png` i el camp `"perfil": "perfil.png"` a l’entrada corresponent de `cataleg.json`. La imatge s’obre en una finestra modal des de la fila del catàleg i es pot descarregar. El camp és independent de l’accés a la partitura.

Per mostrar una miniatura amb permís de publicació, desa una imatge lleugera de la primera pàgina a `recursos/<id>/` i afegeix-ne el nom al camp `miniatura` de l’entrada. La miniatura és pública. Formats admesos: PNG, WebP i JPEG.

## GitHub Pages

A **Settings → Pages**, selecciona **GitHub Actions**. Afegeix `musica.aaronfortuno.com` a **Custom domain** abans de desar el CNAME `musica.aaronfortuno.com. → aaronfortuno.github.io.` al DNS. Quan es validi el certificat, activa **Enforce HTTPS**.

Puja el PDF i el MuseScore al repositori privat. Comprova l’accés a l’arxiu amb un fitxer fictici en una finestra d’incògnit i amb una sessió autoritzada. Quan la carpeta de l’obra estigui disponible i verificada, posa el seu enllaç al camp `url` de l’entrada corresponent. GitHub Actions actualitza el catàleg.

Imatge de portada de domini públic, manuscrit de J. S. Bach, BWV 998. [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Bach,_Prelude,_Fugue_and_Allegro_in_E-flat_major,_BWV_998_manuscript.jpg)
