# Shuffle (Briškula online)

Online briškula, trešeta i poker: protiv botova ili s drugim igračima, u dvoje, troje i u parovima (2 na 2),
te turnir (briškula → trešeta → poker).
Radi u pregledniku i može se instalirati na mobitel kao aplikacija (PWA).

## Pokretanje

```bash
npm install
npm start          # http://localhost:3000
npm test           # simulacija partija botova (briškula, chi fa meno, trešeta, poker), online testovi, turnir, računi
```

## Što ima

- **Protiv botova** (lako / srednje / teško) – radi i bez interneta, sve se vrti u pregledniku
  (osim kviza: pitanja i odgovori su samo na serveru, `server/kviz*.js`, pa kviz treba vezu).
- **Online** – „Napravi sobu” daje kod od 5 slova i link (`?soba=KOD`) za prijatelje.
  Prazna mjesta domaćin popuni botovima. „Brza igra” spaja s bilo kim tko čeka.
- **Parovi** – suigrači nasuprot, tajni znakovi samo za suigrača, a kad se špil potroši vidiš karte suigrača.
- **Troje** – izbacuje se dvica dinara (39 karata).
- **Chi fa meno** („tko napravi manje”) – prekidač za **obje igre**. U briškuli: iste karte i pravila, ali pobjeđuje tko skupi **manje** bodova.
  Tko pokupi svih 120 bodova (kapot), odmah pobjeđuje. Radi u dvoje, troje i parovima, s botovima i online;
  botovi tada igraju da izbjegnu bodove i „utovare” ih protivniku.
- **Trešeta** – bez briškule, mora se odgovoriti na boju; jačina 3-2-as-kralj-konj-fanat-7-6-5-4.
  As 1 bod, figure/trica/dvica po ⅓ (bela), zadnji štih 1 bod (11 bodova po ruci). Akuže (napolitana,
  tri/četiri trice, dvice ili asa) se prijavljuju same. Igra se u više ruku do 41 (ili 21/31).
  Parovi (10 karata), dvoje (10 karata + vučenje iz špila, izvučene karte se pokazuju) i troje (bez četvorke dinara, 13 karata).
  **Trešeta Chi fa meno**: bez akuža, pobjeđuje tko ima manje; kapot (svi bodovi u ruci) = 0 za njega, 11 ostalima;
  kad netko dođe do cilja, partija završava.
  Botovi na 3 razine (teški bot simulira moguće rasporede karata, a u završnici u dvoje igra savršeno).
- **Poker** (Texas Hold'em) s kartama briškule, 2–4 igrača, svatko za sebe. Redoslijed 2-3-4-5-6-7-fanat-konj-kralj-as
  (as i kao jedinica u skali A-2-3-4-5). Jer nema 8, 9 i 10, skala je češća od trisa i ful češći od boje, pa je ovdje
  **tris jači od skale, a boja jača od fula** (kao „short deck”). Svi počinju s 1000 žetona, blindovi rastu svakih 6 ruku,
  „no limit” ulaganje, sporedni lonci kod all-ina. Botovi procjenjuju snagu ruke simulacijom (3 razine).
  Online: tko ne odigra na vrijeme provjeri ili odustane od ruke; kad svi ljudi ispadnu, botovi odigraju ostatak odmah.
- **Turnir** – tri igre zaredom: briškula, trešeta (do odabranog cilja), poker (blindovi rastu svake 4 ruke).
  U svakoj igri bod za svakog nadigranog protivnika (izjednačeno ½; u parovima pobjednički par po 2),
  pobjeđuje tko ima najviše bodova, a kod izjednačenja bolji u pokeru. Protiv botova i online.
- **Korisnički računi** (nisu obavezni, i dalje se može igrati kao gost): korisničko ime + lozinka, bez e-maila.
  Račun pamti profil (ime, avatar, dužina pišulinca) na svim uređajima i **statistiku** (odigrano / pobjede po igri,
  posebno online i protiv botova). **Prijatelji** se dodaju po korisničkom imenu (zahtjev + prihvaćanje); vidi se tko je
  online i gdje je (izbornik, soba, igra), prijatelja se može **pozvati u sobu** ili mu se **pridružiti**.
- Ako igrač izgubi vezu, može se vratiti (osvježi stranicu); nakon 25 s bot odigra umjesto njega.
- Originalne karte nacrtane u SVG-u (`public/cards.js`).

## Struktura

- `public/engine.js` – pravila (dijeli ih preglednik i server)
- `public/bot.js` – botovi (teški bot u završnici u dvoje igra savršeno)
- `public/treseta.js`, `public/treseta-bot.js` – pravila i botovi za trešetu
- `public/poker.js`, `public/poker-bot.js` – pravila i botovi za poker
- `public/turnir.js` – bodovanje turnira
- `public/app.js`, `style.css`, `index.html` – sučelje
- `public/sw.js`, `manifest.webmanifest`, `icons/` – PWA
- `server/index.js` – Node server (statičke datoteke + WebSocket na `/ws`)
- `server/accounts.js`, `server/store.js` – računi, statistika, prijatelji i pohrana (Postgres ili JSON datoteka)

## Baza za račune

Računi se spremaju u Postgres ako je postavljena varijabla `DATABASE_URL` (tablica `brk_kv` se napravi sama).
Bez nje se spremaju u `data/accounts.json`, što je dobro za lokalni rad, ali na Renderu (besplatni plan) se ta
datoteka briše kod svakog restarta i nove verzije.

Besplatna baza, npr. [Neon](https://neon.tech): napravi projekt, kopiraj „Connection string”
(`postgresql://…?sslmode=require`) i na Renderu ga dodaj u *Environment* kao `DATABASE_URL`.

Može i [Supabase](https://supabase.com): *Connect* → **Session pooler** (ne „Direct connection”, jer ona radi samo
preko IPv6, a Render ga ne podržava), zamijeni `[YOUR-PASSWORD]` lozinkom baze i to stavi u `DATABASE_URL`.
Server provjerava certifikat baze: za Supabase prema `server/supabase-ca.pem`, a za ostale prema javnim CA-ovima. Ako
Supabase ikad promijeni CA, u logu piše „baza nije dostupna (… certificate …)”; tada novi certifikat (*Database Settings* →
*SSL Configuration*) dodaj na Renderu kao `DATABASE_CA_CERT`.
Besplatni Supabase projekt se pauzira nakon tjedan dana bez korištenja (ponovno se pokrene u Supabase nadzornoj ploči).

## Admin, povijest partija

- `ADMINS` (zadano `Botti`): korisnička imena (zarezom) admina. Admin u „Moj račun → Admin” može igraču koji je zaboravio
  lozinku postaviti **privremenu lozinku** (sve njegove prijave se odjave, a nakon prijave mu aplikacija ponudi promjenu)
  i pogledati **povijest partija** bilo kojeg igrača. Admini smiju i brisati poruke u grupnom chatu (kao `LOBBY_ADMINS`).
- **Povijest partija**: za online partije (barem dva čovjeka, barem jedan prijavljen) server sprema sve poteze
  (`server/history.js`); svaki igrač vidi svojih zadnjih 20 (Statistika → Povijest partija).

## Objava

Treba bilo koji hosting koji vrti Node i podržava WebSocket (npr. Render, Railway, Fly.io).
Naredba za pokretanje je `npm start`, port se čita iz `PORT`. Za instalaciju na mobitel stranica mora biti na HTTPS-u.

### Telegram (poruke i pozivi)

Ako je na serveru postavljen `TELEGRAM_BOT_TOKEN` (token od @BotFathera), igrači u *Moj račun* mogu povezati Telegram:
poruke prijatelja i pozivi na partiju tada im stižu u Telegram kad nisu na stranici, a na poruku mogu odgovoriti (Reply) iz Telegrama.
Server kod pokretanja sam postavi webhook na `APP_URL/api/telegram` (zadano `https://games.bottilabs.com`). Bez tokena ništa od ovoga se ne vidi.
