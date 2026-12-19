# Música d’Aarón Fortuño

Portal públic de composicions i anàlisi musical. El catàleg d’anàlisi mostra les obres i els compositors. Les fitxes reservades s’obren en un repositori privat de GitHub.

La portada és la biografia bilingüe. `/biografia/` també hi dona accés. Els catàlegs són a `/obres/` i `/analisi/`. A `cataleg.json`, `biografia` i `biografiaAngles` contenen els paràgrafs en català i en anglès.

## Editar i compilar

Edita `cataleg.json` i executa `node build.mjs` amb Node.js 24. La sortida és `dist/`. Cada composició té una fitxa desplegable amb enllaç directe a `/obres/#<id>`. Les fitxes poden incloure `tipus`, `genere`, `any`, `formacio`, `durada`, `idioma`, `credits`, `drets`, `descripcio`, `motivacio`, `estrena`, `escolta`, `audio` i `pdf`. `descripcio`, `motivacio` i `estrena` admeten un text o una llista de paràgrafs. Els arxius de publicació pròpia van a `recursos/` i es copien a la compilació només si una fitxa hi fa referència. Una fitxa amb `publica: false` queda fora de la compilació.

El camp opcional `numero` assigna el número de catàleg a una obra. Escriu-lo com un enter (`2`) i el web el mostra amb un mínim de tres xifres (`002`). Les obres numerades apareixen primer, en ordre de catàleg.

A obres i anàlisis, `formacio` descriu la instrumentació o les veus que es mostren al catàleg i `grupFormacio` indica la categoria del filtre, com ara `Cambra`, `Cor` o `Orquestra`. Si una entrada no té grup assignat, es pot trobar amb la cerca de text.

Les fitxes d’anàlisi poden indicar `tipus`, `formacio` i `epoca`. El catàleg ordena cronològicament Edat mitjana, Renaixement, Barroc, Classicisme, Romanticisme, Segle XX i Segle XXI. Altres etiquetes d’època s’ordenen alfabèticament després d’aquestes.

Les entrades d’anàlisi amb accés reservat inclouen el títol, el compositor i l’identificador. Les entrades obertes poden portar un camp `url` públic. Per a una entrada reservada, `url` apunta a la carpeta de l’obra al repositori privat, amb una adreça del tipus `https://github.com/<compte>/<repositori>/tree/main/<id>`.

Per publicar el **Mapa de calor** d’una obra, afegeix el PNG aprovat a `recursos/<id>/perfil.png` i el camp `"perfil": "perfil.png"` a l’entrada corresponent de `cataleg.json`. La imatge s’obre en una finestra modal des de la fila del catàleg i es pot descarregar. El camp és independent de l’accés a la partitura.

Per publicar un PDF amb les anotacions d’una anàlisi, desa el fitxer revisat a `recursos/<id>/` i afegeix-ne el nom al camp `analisiPdf`. Es pot consultar al visor, descarregar o imprimir. Per mostrar les pàgines al web, desa les imatges generades a partir d’aquest PDF a la mateixa carpeta i indica els fitxers en ordre a `previsualitzacioPdf`. El camp `url` enllaça a la fitxa de la partitura.

La primera imatge de `previsualitzacioPdf` es mostra com a miniatura i obre el visor d’anàlisi. Per triar una imatge concreta en una obra o una anàlisi, desa-la a `recursos/<id>/` i indica'n el nom al camp `miniatura`. Les miniatures són públiques i admeten PNG, WebP i JPEG.

## GitHub Pages

A **Settings → Pages**, selecciona **GitHub Actions**. Afegeix `musica.aaronfortuno.com` a **Custom domain** abans de desar el CNAME `musica.aaronfortuno.com. → aaronfortuno.github.io.` al DNS. Quan es validi el certificat, activa **Enforce HTTPS**.

Puja la partitura completa i el fitxer de MuseScore al repositori privat quan l’accés sigui reservat. Comprova l’accés a l’arxiu amb un fitxer fictici en una finestra d’incògnit i amb una sessió autoritzada. Quan la carpeta de l’obra estigui disponible i verificada, posa el seu enllaç al camp `url` de l’entrada corresponent. GitHub Actions actualitza el catàleg.

## Versions i escolta

Actualitza `versio` a `cataleg.json` amb cada publicació. El peu de les tres seccions en mostra el valor. Per recuperar una versió anterior, reverteix el commit corresponent conservant l’historial.

Cada obra pot tenir un `audio` de mostra i una `miniatura` del primer sistema. Publica només el tall i la imatge que es poden difondre. Indica el tipus d’enregistrament a `maqueta`. El camp `ona` conté els nivells RMS de segments iguals del tall, normalitzats entre 0 i 100. Els fragments corals duren 42 segons amb una fosa final de 3 segons. Per a Colorismes, `moviments` conté tres inicis de 20 segons amb una fosa final de 2 segons. La portada representa el moviment seleccionat amb les dades de `notes` extretes de MusicXML. Cada entrada conté instrument (0–3), inici en segons, durada en segons i altura en semitons des de do0.

## Mapes interactius

`tensions` recull per compàs les aparicions de segones, quartes, sisenes i setenes, en aquest ordre, llegides dels perfils publicats. Si es canvia un perfil, cal revisar també aquests valors. `inicisPagina` indica el primer compàs de cada imatge d’anotacions. L’àudio que selecciona el visitant es reprodueix localment. La posició es calcula per interpolació entre els punts marcats i es descarta quan es tanca el visor.

## Escolta visual

El botó Visualitza obre el visor amb el mateix àudio de la mostra. Cada obra o moviment requereix `notes` amb els temps relatius al tall i només les notes del fragment públic. Defineix els noms a `veus` de l’obra, en l’ordre dels índexs de cada part, començant pel zero. En canviar la maqueta, revisa els temps, especialment l’inici i les pauses amb calderó.

Melodies comparteix l’eix d’altura. Veus separa les parts en franges, cadascuna amb la seva escala. Acords agrupa les notes per classe d’altura en ordre cromàtic, sense distingir octaves ni grafies enharmòniques. La selecció d’una veu és visual i preserva la mescla d’àudio. Esc minimitza el visor.

## Seguiment de partitura

Cada mostra pot definir `primerCompas` (0 per a una anacrusi) i una llista `partitura`. Cada sistema indica el fitxer WebP públic, les dimensions en píxels (`ample`, `alt`), la posició de les barres en percentatge de l’amplada (`barres`) i els temps d’inici de compàs en segons des de l’inici de l’àudio (`inicis`). La darrera barra limita la zona clicable. El primer temps és zero. Retalla els sistemes abans de publicar-los. Revisa la temporització dels calderons i les anacrusis si canvies l’àudio.
