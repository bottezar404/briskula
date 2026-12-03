/* Banka riječi za dnevnu križaljku: jedna riječ po retku, "RIJEČ|opis" (može i više opisa: "RIJEČ|opis 1|opis 2").
 * Pravila (provjerava test/krizaljka.js):
 *  - samo velika slova hrvatske abecede, 3–10 slova;
 *  - bez LJ, NJ i DŽ (u pravoj križaljci su to jedno polje, pa ih izbjegavamo da ne bude zabune);
 *  - opis ne smije sadržavati samu riječ;
 *  - svaka riječ samo jednom.
 * Banka je samo na serveru: igrač dobije polja i opise, a rješenje nikad.
 */
'use strict';
module.exports = `
OKO|Organ vida
UHO|Organ sluha
NOS|Organ njuha, na sredini lica
ZUB|Njime grizemo, pere se četkicom
SIR|Mliječni proizvod, paški je poznat
MED|Slatki proizvod pčela
LED|Smrznuta voda
DIM|Siv se diže iz vatre
SOL|Bijeli začin, dobiva se i u Stonu
VAL|Diže ga vjetar na moru
ŠAH|Igra na 64 crno-bijela polja
RIS|Divlja mačka s čupercima na ušima
VUK|Sivi šumski grabežljivac koji zavija
LAV|Kralj životinja
PAS|Čovjekov najbolji prijatelj
MIŠ|Mali glodavac, a i dio računala
JEŽ|Bodljikava životinjica
OSA|Kukac koji bode, rođak pčele
ZEC|Dugouha životinja koja voli mrkvu
ROG|Ima ga koza, a jelen ima dva
REP|Njime pas maše
KOS|Crna ptica pjevica žutog kljuna
SOM|Velika riječna riba s brkovima
RAK|Ima kliješta, a i znak je horoskopa
DAN|Suprotno od noći
SAT|Pokazuje koliko je vremena
ZID|Okomita pregrada od cigle ili kamena
POD|Po njemu hodamo u sobi
KUT|Pravi ima 90 stupnjeva
LUK|Povrće od kojeg plačemo|Oružje za odapinjanje strijela
MAK|Crveni poljski cvijet
BOR|Zimzeleno crnogorično drvo s iglicama
VIR|Kovitlac vode u rijeci
RIM|Glavni grad Italije
PAG|Otok poznat po siru i čipki
KRK|Najveći hrvatski otok (zajedno s Cresom)
VIS|Otok srednje Dalmacije, nekad vojna zona
RAB|Otok između Krka i Paga
ŽIR|Plod hrasta
SAN|Ono što vidimo dok spavamo
ČAJ|Topli napitak od listića, kamilica npr.
PUŽ|Nosi kućicu na leđima
BIK|Mužjak krave
KIT|Najveći sisavac u moru
ŠAL|Nosi se oko vrata kad je hladno
ŽAR|Ostaci vatre koji još tinjaju, za roštilj
NOĆ|Doba dana kad je mrak
LET|Putovanje avionom
RED|Niz ljudi koji čekaju
TRN|Oštri šiljak na stabljici ruže
BOK|Neformalni pozdrav
MIR|Suprotno od rata
RAT|Oružani sukob
DOM|Kuća, ognjište
GOL|Pogodak u nogometu
LOV|Traženje i hvatanje divljači
KUM|Svjedok na vjenčanju
NOŽ|Njime režemo
ROD|Svi rođaci zajedno, obitelj
SUD|Ustanova u kojoj se dijeli pravda
TON|Zvuk određene visine
ŠUT|Udarac loptom prema golu
ARA|Šareni južnoamerički papagaj
EMU|Velika australska ptica trkačica
JAK|Snažan, moćan
TIH|Koji ne stvara buku
SIT|Koji više nije gladan
MOĆ|Snaga, vlast
BUS|Kraći naziv za gradsko vozilo s puno sjedala
LIM|Tanka metalna ploča
ZOB|Žitarica, hrana za konje
RAŽ|Žitarica za tamni kruh
LAN|Biljka od koje se tka platno
EVO|Riječ kojom nešto pokazujemo („… me!”)
AKO|Veznik uvjeta
ILI|Veznik izbora
ALI|Suprotni veznik
JER|Uzročni veznik
DVA|Broj nakon jedan
TRI|Broj nakon dva
STO|Deset desetica
PET|Broj prstiju na ruci
BAS|Najdublji muški glas|Gitara s četiri debele žice
ROK|Krajnji dan za nešto|Glazba s električnim gitarama
RAJ|Mjesto blaženstva, Edenski vrt
TOP|Šahovska figura koja ide ravno, kula
ŠEF|Glavni na poslu
ZET|Kćerin muž
SIN|Muško dijete
KĆI|Žensko dijete
MUŽ|Suprug
NOJ|Najveća ptica, ne leti
KRV|Crvena tekućina u žilama
PEĆ|Grije sobu ili peče kruh
DAR|Poklon
PAR|Dvoje zajedno
ROB|Neslobodan čovjek
LAŽ|Neistina
IME|Ono kako se tko zove
PUN|Suprotno od prazan
SUH|Suprotno od mokar
BRZ|Suprotno od spor
LOŠ|Suprotno od dobar
NOV|Tek kupljen, nekorišten
DUG|Suprotno od kratak|Ono što se mora vratiti
UŽE|Debeli konop
SOK|Piće od voća
VRT|Ovdje sadimo cvijeće i povrće
TRG|Otvoreni prostor u gradu, onaj bana Jelačića npr.
GRB|Šahovnica je hrvatski …
CAR|Ruski vladar, poput Petra Velikog
UNA|Rijeka na granici s Bosnom i Hercegovinom
NIL|Rijeka koja teče kroz Egipat
NIN|Gradić kraj Zadra s najmanjom katedralom
BEČ|Glavni grad Austrije
KUP|Pehar za pobjednika|Natjecanje na ispadanje
TIM|Momčad
DUH|Nevidljivo biće iz priča
OTOK|Kopno okruženo morem
HVAR|Otok poznat po lavandi
BRAČ|Otok s plažom Zlatni rat
CRES|Otok bjeloglavih supova
PULA|Grad s rimskom Arenom
KNIN|Grad s velikom tvrđavom na rijeci Krki
SAVA|Rijeka koja teče kroz Zagreb
KUPA|Rijeka koja teče kroz Karlovac
KRKA|Rijeka sa slapovima, nacionalni park
MURA|Rijeka po kojoj je Međimurje dobilo ime
UČKA|Planina iznad Opatije
LIKA|Kraj Plitvica i Gospića
OSLO|Glavni grad Norveške
LIMA|Glavni grad Perua
PRAG|Glavni grad Češke
BERN|Glavni grad Švicarske
PERU|Zemlja Inka i Machu Picchua
KUBA|Otočna država, glavni grad Havana
ČILE|Duga i uska država u Južnoj Americi
IRAN|Država, glavni grad Teheran
IRAK|Država, glavni grad Bagdad
KINA|Zemlja Velikog zida
ALPE|Najviše europsko gorje
ORAO|Kralj ptica, grabljivica
SOVA|Noćna ptica velikih očiju
RODA|Ptica koja, kažu, donosi djecu
PAUN|Ptica s raskošnim repom
SRNA|Ženka srndaća
KOZA|Životinja koja mekeće i daje mlijeko
OVCA|Životinja koja daje vunu
DEVA|Pustinjska životinja s grbom
SIPA|Glavonožac koji izbacuje crnilo
ŽABA|Kreketa u bari
MRAV|Vrijedni kukac koji živi u koloniji
MUHA|Dosadni kukac koji zuji
BUBA|Kukac, kornjaš (razgovorno)
SLON|Životinja s dugom surlom
LAMA|Južnoamerička životinja|Tibetanski redovnik
KIVI|Smeđe dlakavo voće zelenog mesa
LIPA|Drvo čiji cvjetovi daju čaj
JELA|Crnogorično drvo, često božićno drvce
LOZA|Biljka na kojoj raste grožđe
RUŽA|Cvijet s trnjem
GRAH|Mahunarka za varivo s kobasicom
ORAH|Plod tvrde ljuske, ide u kolače
KRUH|Peče se od brašna
JUHA|Topli obrok koji se jede žlicom
PITA|Tanko tijesto s nadjevom od sira, jabuka ili mesa
VINO|Piće od grožđa
PIVO|Piće od ječma i hmelja
KAVA|Jutarnji napitak, npr. espresso
VODA|Kemijski H₂O
RIŽA|Žitarica za rižoto
ŽITO|Pšenica, ječam i slično, općenito
RUKA|Ima šaku s pet prstiju
NOGA|Njome hodamo
PRST|Na rukama ih imamo deset
SRCE|Kuca u prsima
KOSA|Raste na glavi|Oruđe za košnju trave
USNA|Ima gornju i donju
RAME|Na njemu nosimo torbu
VRAT|Spaja glavu s tijelom
LEĐA|Stražnji dio trupa
PETA|Stražnji dio stopala
KOST|Dio skeleta
KUĆA|Zgrada za stanovanje
KROV|Gornji dio kuće, pokriven crijepom
STOL|Za njim jedemo
ČAŠA|Iz nje pijemo
TAVA|Posuda za prženje
GUMA|Briše trag olovke|Ima je svaki kotač automobila
KAPA|Nosi se na glavi zimi
AUTO|Osobno vozilo
VLAK|Vozi po tračnicama
BROD|Plovi morem
LUKA|Mjesto gdje pristaju brodovi
MOST|Prelazi preko rijeke
NEBO|Plavo je za vedra dana
KIŠA|Pada iz oblaka
BURA|Hladni vjetar koji preko Velebita puše na more
JUGO|Topli vlažni vjetar s juga
GROM|Prasak u nevremenu
DUGA|Šareni luk na nebu nakon kiše
MORE|Jadransko je uz našu obalu
SLAP|Voda koja pada niz stijenu
ŠUMA|Mnogo drveća na jednom mjestu
LIST|Zeleni dio grane|Komad papira
ZRAK|Dišemo ga
MARS|Crveni planet
ZIMA|Najhladnije godišnje doba
NULA|Broj koji sam ne vrijedi ništa
ŠEST|Broj strana igraće kocke
OSAM|Broj krakova hobotnice
ŽUTA|Boja limuna
CRNA|Boja ugljena
SIVA|Boja miša i kišnog oblaka
BOJA|Crvena, plava ili zelena, općenito
KOLO|Narodni ples u krugu
FILM|Gleda se u kinu
KINO|Ovdje gledamo filmove
STIH|Redak pjesme
RIMA|Podudaranje glasova na kraju stihova
VILA|Bajkovito biće|Luksuzna kuća s vrtom
ZMAJ|Bajkovito biće koje bljuje vatru
BROJ|Znak za količinu
EURO|Službena valuta Hrvatske od 2023.
KUNA|Nekadašnja hrvatska valuta, ime je dobila po životinji
SELO|Malo naselje izvan grada
PARK|Zelena površina u gradu
NADA|Vjera da će biti dobro|Žensko ime
TUGA|Suprotno od radosti
SUZA|Kap iz oka kad plačemo
IGRA|Zabava, npr. briškula ili šah
JAJE|Kokoš ga snese
IGLA|Šivaći pribor s ušicom
GUMB|Zakopčava košulju
PILA|Alat za piljenje drveta
STAR|Suprotno od mlad
MLAD|Suprotno od star
SLAN|Koji ima puno soli
SLAB|Suprotno od jak
ČIST|Suprotno od prljav
UZAK|Suprotno od širok
PITI|Gasiti žeđ
ZNATI|Imati znanje o nečemu
ČUTI|Opažati ušima
DATI|Pružiti nekome nešto
ATOM|Najmanja čestica kemijskog elementa
ALAT|Čekić, pila i kliješta, općenito
OAZA|Zeleno mjesto s vodom u pustinji
OPAT|Poglavar samostana
OVAN|Mužjak ovce, a i znak horoskopa
UNUK|Sin od sina ili kćeri
ULAZ|Suprotno od izlaz
URED|Prostor u kojem se radi za stolom, kancelarija
ROSA|Jutarnje kapi na travi
TEMA|Ono o čemu se govori ili piše
TETA|Mamina ili tatina sestra
UJAK|Mamin brat
BAKA|Mamina ili tatina mama
DJED|Mamin ili tatin tata
BEBA|Novorođenče
MAMA|Majka, od milja
TATA|Otac, od milja
BRAT|Muško dijete istih roditelja
ŽENA|Supruga
SRAM|Stid
VAGA|Mjeri težinu, a i znak je horoskopa
LAVA|Užarena masa iz vulkana
ADUT|Najjača boja u igri kartama
DAMA|Najjača šahovska figura
KVIZ|Natjecanje u znanju, pitanja i odgovori
PLES|Kretanje uz glazbu
GRAD|Veliko naselje
LOPTA|Okrugla je, šutira se
ZADAR|Grad Morskih orgulja
SPLIT|Grad Dioklecijanove palače
ŠOLTA|Otok nasuprot Splitu
DRAVA|Rijeka koja teče kroz Osijek
DUNAV|Rijeka na kojoj leži Vukovar
ISTRA|Najveći hrvatski poluotok
PARIZ|Glavni grad Francuske
ATENA|Glavni grad Grčke
TOKIO|Glavni grad Japana
KAIRO|Glavni grad Egipta
MALTA|Otočna država južno od Sicilije
CIPAR|Otok Afrodite, država u Sredozemlju
GRČKA|Zemlja Olimpa i Akropole
AZIJA|Najveći kontinent
VRANA|Crna ptica koja grakće
GOLUB|Ptica mira
LASTA|Ptica selica koja najavljuje proljeće
PATKA|Pliva i kvače
GUSKA|Domaća ptica, po legendi je spasila Rim
KOKOŠ|Nese jaja
PURAN|Velika domaća ptica, blagdansko pečenje
JELEN|Šumska životinja s velikim rogovima
KRAVA|Muče i daje mlijeko
MAČKA|Životinja koja mijauče
ŠARAN|Slatkovodna riba za Badnjak
SKUŠA|Plava riba prugastih leđa
OSLIĆ|Bijela riba, od nje su riblji štapići
KOBRA|Otrovna zmija koja širi vrat
ZMIJA|Gmaz bez nogu
PČELA|Kukac koji proizvodi med
ZEBRA|Prugasti afrički konj
TIGAR|Najveća prugasta mačka
DABAR|Životinja koja gradi brane
HRAST|Drvo čiji je plod žir
BUKVA|Listopadno drvo glatke sive kore
BREZA|Drvo bijele kore
MRKVA|Narančasto korjenasto povrće
KUPUS|Povrće od čijeg kiselog lišća se rade sarme
TIKVA|Velika narančasta, izrezuje se za Noć vještica
LIMUN|Kiselo žuto voće
BADEM|Koštuničavi plod od kojeg se radi marcipan
SARMA|Jelo od kiselog kupusa i mljevenog mesa
PRŠUT|Sušeni svinjski but, dalmatinski ili istarski
KULEN|Slavonska ljuta kobasica
TORTA|Slavljenički kolač sa svjećicama
ŠEĆER|Bijeli sladak prah
PAPAR|Ljuti začin u zrnu
JUTRO|Početak dana
PETAK|Zadnji radni dan u tjednu
SEDAM|Broj dana u tjednu
DEVET|Broj između osam i deset
DESET|Broj prstiju na obje ruke
PLAVA|Boja neba i mora
SMEĐA|Boja čokolade
TENIS|Igra s reketom i mrežom
KLAPA|Dalmatinska vokalna skupina
TRUBA|Limeno puhačko glazbalo
OPERA|Glazbeno-scensko djelo u kojem se pjeva
BAJKA|Priča o vilama i zmajevima
ANĐEO|Nebeski glasnik s krilima
ŠKOLA|Ovdje učenici uče
SLOVO|Znak abecede
TOČKA|Znak na kraju rečenice
ZBROJ|Rezultat zbrajanja
NOVAC|Kovanice i novčanice
BANKA|Ovdje se čuva novac
DUĆAN|Mala trgovina
POŠTA|Ovdje šaljemo pisma i pakete
CRKVA|Bogomolja sa zvonikom
ZVONO|Zvoni na tornju
ULICA|Put kroz naselje s kućama sa strane
HIMNA|„Lijepa naša” je hrvatska …
VOJSKA|Oružane snage države
KAZNA|Plaća se za prekršaj
ZAKON|Propis koji izglasa sabor
SABOR|Hrvatski parlament
VLADA|Izvršna vlast, premijer i ministri
PRIČA|Pripovijest
TULUM|Kućna zabava (razgovorno)
BOŽIĆ|Blagdan 25. prosinca
USKRS|Blagdan s pisanicama
BALON|Napuše se za rođendan
KAVEZ|Kućica s rešetkama za ptice
LANAC|Niz spojenih karika
ČAVAO|Zabija se čekićem
ČEKIĆ|Alat za zabijanje čavala
METLA|Njome se mete pod|Na njoj leti vještica
KANTA|Posuda za vodu ili smeće
SAPUN|Njime peremo ruke
ČETKA|Za zube ili za kosu
ŠKARE|Režu papir i tkaninu
KONAC|Provlači se kroz iglu
ZLATO|Žuti plemeniti metal, prva medalja
BAKAR|Crvenkasti metal za električne žice
OLOVO|Teški sivi metal
VISOK|Suprotno od nizak
NIZAK|Suprotno od visok
BOGAT|Koji ima puno novca
DOBAR|Suprotno od loš
GORAK|Okus kave bez šećera
KISEO|Okus limuna
MOKAR|Suprotno od suh
TEŽAK|Suprotno od lagan
LAGAN|Suprotno od težak
TAMAN|Suprotno od svijetao
ŠIROK|Suprotno od uzak
TOPAO|Suprotno od hladan
TUŽAN|Suprotno od sretan
JESTI|Uzimati hranu
ČITATI|Pratiti očima napisani tekst
ARENA|Rimski amfiteatar u Puli
ALBUM|Zbirka pjesama ili fotografija
OBALA|Granica kopna i mora
OKVIR|Rub oko slike
OLIMP|Planina grčkih bogova
ORKAN|Vrlo jak vjetar, uragan
MAJKA|Ona koja nas je rodila
EKIPA|Momčad, družina
IKONA|Sveta slika|Sličica na zaslonu
IZLAZ|Suprotno od ulaz
AUTOR|Tvorac djela
EPOHA|Razdoblje, doba
STRIC|Tatin brat
NEĆAK|Bratov ili sestrin sin
ISTINA|Suprotno od laži
STRAH|Osjećaj pred opasnošću
SREĆA|Donosi je djetelina s četiri lista
OTAC|Tata, roditelj
TAKSI|Plaćeni prijevoz automobilom
TUNEL|Prolaz kroz brdo
KOTAČ|Okrugli dio vozila koji se vrti
AVION|Leti nebom
JEDRO|Hvata vjetar na brodici
ČAMAC|Mali brod na vesla
VESLO|Njime se pokreće čamac
SIDRO|Baca se s broda da ne otplovi
CESTA|Put za automobile
SUNCE|Zvijezda oko koje kruži Zemlja
OBLAK|Bijela nakupina kapljica na nebu
MAGLA|Zbog nje se slabo vidi
OLUJA|Nevrijeme s jakim vjetrom
POTOK|Mali vodotok
IZVOR|Mjesto gdje voda izvire iz zemlje
PLAŽA|Kupalište uz more
KAMEN|Tvrdi komad stijene
TRAVA|Zeleno raste na livadi
GRANA|Raste iz debla
SJEME|Iz njega raste biljka
VATRA|Plamen
PEPEO|Ostane kad vatra izgori
JESEN|Godišnje doba kad opada lišće
VEČER|Kraj dana, prije noći
PODNE|Sredina dana, 12 sati
RUJAN|Deveti mjesec, početak školske godine
LOVAC|Šahovska figura koja ide dijagonalno
KOCKA|Baca se u Čovječe ne ljuti se
GLAVA|Gornji dio tijela
PLUĆA|Organ za disanje
JETRA|Najveći unutarnji organ
OBRVA|Dlake iznad oka
JEZIK|Organ okusa|Govor jednog naroda
LAKAT|Zglob na sredini ruke
MOZAK|Organ kojim mislimo
VRATA|Kroz njih se ulazi u kuću
ORMAR|U njemu čuvamo odjeću
TEPIH|Prostirka na podu
LAMPA|Svjetiljka
LONAC|Posuda za kuhanje
BRAVA|U nju stavljamo ključ
TORBA|Nosimo je na ramenu
KOFER|Putni kovčeg
SLIKA|Visi na zidu u okviru
PISMO|Šalje se poštom u omotnici
PAPIR|Na njemu pišemo
MARKA|Lijepi se na omotnicu|Nekadašnji njemački novac
RADIO|Iz njega slušamo vijesti i glazbu
EKRAN|Zaslon
KAUČ|Mekani sjedeći namještaj u dnevnom boravku
KAPUT|Topli zimski ogrtač
JAKNA|Kratki kaput
HLAČE|Odjeća s dvije nogavice
ČIZMA|Visoka obuća
REMEN|Pojas za hlače
ŠEŠIR|Pokrivalo za glavu s obodom
KUHAR|Radi u kuhinji restorana
PEKAR|Peče kruh
MESAR|Prodaje meso
RIBAR|Lovi ribu
ZIDAR|Gradi zidove od cigle
PILOT|Upravlja avionom
VOZAČ|Upravlja vozilom
PISAC|Piše knjige
SUDAC|Sudi na sudu ili na utakmici
PAPA|Poglavar Katoličke crkve
PRVAK|Pobjednik natjecanja
TRENER|Vodi momčad na treninzima
REKET|Njime se udara teniska loptica
MREŽA|Ima je gol|Internet je svjetska …
KARTA|Za briškulu je treba četrdeset|Ulaznica za vlak ili koncert
LIVADA|Travnata površina s cvijećem
CVIJET|Ruža ili tulipan, općenito
GODINA|Ima dvanaest mjeseci
TJEDAN|Sedam dana
SUBOTA|Prvi dan vikenda
UTORAK|Drugi dan u tjednu
OŽUJAK|Treći mjesec u godini
ČETIRI|Broj godišnjih doba
TISUĆA|Deset stotina
CRVENA|Boja krvi i rajčice
ZELENA|Boja trave
BIJELA|Boja snijega
RIJEKA|Grad na Kvarneru s najvećom lukom|Tekućica od izvora do ušća
OSIJEK|Najveći grad Slavonije
ZAGREB|Glavni grad Hrvatske
TROGIR|Grad na otočiću između kopna i Čiova
POREČ|Istarski grad Eufrazijeve bazilike
CETINA|Rijeka koja se ulijeva u more kod Omiša
DINARA|Planina s najvišim vrhom Hrvatske
JADRAN|More uz hrvatsku obalu
MADRID|Glavni grad Španjolske
LONDON|Glavni grad Ujedinjenog Kraljevstva
BERLIN|Glavni grad Njemačke
SOFIJA|Glavni grad Bugarske
DUBLIN|Glavni grad Irske
MOSKVA|Glavni grad Rusije
EGIPAT|Zemlja piramida
INDIJA|Najmnogoljudnija država svijeta
TURSKA|Država na dva kontinenta, s Istanbulom
EUROPA|Kontinent na kojem je Hrvatska
AFRIKA|Kontinent na kojem je Sahara
SAHARA|Najveća vruća pustinja na svijetu
SVRAKA|Crno-bijela ptica koja krade sjajne stvari
GAVRAN|Velika crna ptica, simbol mudrosti u mitovima
LISICA|Lukava riđa zvijer iz basni
DELFIN|Pametni morski sisavac koji skače iz vode
SRDELA|Mala plava riba, pržena ili slana
GUŠTER|Mali gmaz koji se sunča na zidu
LEPTIR|Kukac šarenih krila
ŽIRAFA|Životinja s najdužim vratom
GEPARD|Najbrža kopnena životinja
MAJMUN|Penje se po drveću i jede banane
KRTICA|Živi pod zemljom i kopa hodnike
SMREKA|Visoko crnogorično drvo
SMOKVA|Dalmatinsko voće koje se suši za zimu
GRAŠAK|Zeleno zrnato povrće u mahuni
JABUKA|Voće koje je Eva ubrala u raju
KRUŠKA|Voće od kojeg se radi viljamovka
BANANA|Duguljasto žuto voće
ANANAS|Tropsko voće s krunom od listova
KESTEN|Jede se pečen u jesen
BRAŠNO|Samljeveno žito
MASLAC|Mliječna mast za mazanje na kruh
JOGURT|Kiselo mliječno piće
RAKIJA|Jako alkoholno piće, npr. travarica
JEČAM|Žitarica od koje se radi pivo
ODBOJKA|Sport u kojem se lopta preko mreže odbija rukama
KOŠARKA|Sport u kojem se lopta ubacuje u koš
NOGOMET|Najpopularniji sport, igra se nogama
RUKOMET|Sport u kojem je Hrvatska osvojila olimpijsko zlato 1996. i 2004.
TREŠETA|Kartaška igra u kojoj se mora odgovoriti na boju
BRIŠKULA|Kartaška igra s adutom, igra se u Dalmaciji i Istri
SKAKAVAC|Kukac koji skače po livadi
PJEŠAK|Najslabija šahovska figura
TAMBURA|Slavonsko žičano glazbalo
GITARA|Žičano glazbalo sa šest žica
KLAVIR|Glazbalo s crnim i bijelim tipkama
VIOLINA|Gudačko glazbalo koje se drži pod bradom
FLAUTA|Puhačko glazbalo koje se drži poprijeko
PJESMA|Uglazbljeni stihovi
ROMAN|Dugo prozno književno djelo
PJESNIK|Piše stihove
MUZEJ|Čuva umjetnine i starine
VJEŠTICA|Leti na metli
UČENIK|Ide u školu
RAZRED|Skupina učenika u školi
OCJENA|Odličan je najbolja
ZADAĆA|Školski zadatak za kod kuće
REČENICA|Završava točkom
TRŽNICA|Plac s voćem i povrćem
BOLNICA|Ovdje se liječe bolesni
DVORIŠTE|Prostor oko kuće
ZASTAVA|Crveno-bijelo-plava se vije na jarbolu
DRŽAVA|Zemlja s granicama i vlašću
NAROD|Ljudi istog jezika i kulture
NOVINE|Dnevni list
PORUKA|Šalje se mobitelom
SVADBA|Proslava vjenčanja
POKLON|Dar za rođendan ili Božić
PISANICA|Obojeno uskrsno jaje
GNIJEZDO|Ptica ga savije na grani
SJEKIRA|Alat za cijepanje drva
LOPATA|Alat za kopanje
RUČNIK|Njime se brišemo nakon tuširanja
NAOČALE|Nose se na nosu radi boljeg vida
PRSTEN|Nosi se na prstu, npr. zaručnički
OGRLICA|Nakit oko vrata
SREBRO|Plemeniti metal, druga medalja
SRETAN|Veseo, zadovoljan
HLADAN|Suprotno od topao
SLADAK|Okus meda i šećera
PRAZAN|Suprotno od pun
KRATAK|Suprotno od dug
SPAVATI|Biti u snu
TRČATI|Brzo se kretati nogama
PLIVATI|Kretati se kroz vodu
PJEVATI|Izvoditi pjesmu glasom
PISATI|Stavljati slova na papir
IGRATI|Zabavljati se igrom
KUHATI|Pripremati jelo
PLESATI|Kretati se u ritmu glazbe
LETJETI|Kretati se zrakom poput ptice
VIDJETI|Opažati očima
ORUŽJE|Mač, puška ili top, općenito
OSMIJEH|Izraz sreće na licu
APARAT|Uređaj, sprava
ASFALT|Crni pokrov ceste
AKORD|Više tonova koji zvuče zajedno
DIJETE|Sin ili kći dok su mali
RADOST|Veselje
SMIJEH|Ha-ha-ha
KAPETAN|Zapovjednik broda
MORNAR|Pomorac na brodu
GLUMAC|Igra u kazalištu i na filmu
PJEVAČ|Onaj koji pjeva
SLIKAR|Umjetnik s kistom i paletom
VOJNIK|Pripadnik vojske
BISKUP|Crkveni poglavar s mitrom
KROJAČ|Šije odjeću po mjeri
STOLAR|Izrađuje namještaj od drva
BICIKL|Vozilo na dva kotača s pedalama
TRAJEKT|Brod koji prevozi aute na otoke
RAKETA|Leti u svemir
TRAMVAJ|Gradsko vozilo na tračnicama, u Zagrebu je plavo
MJESEC|Zemljin prirodni satelit|Dvanaesti dio godine
SNIJEG|Bijele pahulje
VJETAR|Strujanje zraka
JEZERO|Stajaća voda okružena kopnom
PIJESAK|Sitna zrnca na plaži
STIJENA|Velika kamena gromada
PEĆINA|Prirodna šupljina u stijeni
KORIJEN|Podzemni dio biljke
PLANET|Nebesko tijelo koje kruži oko zvijezde
VENERA|Planet nazvan po rimskoj božici ljubavi
SATURN|Planet s prstenovima
JUPITER|Najveći planet Sunčeva sustava
MAESTRAL|Ljetni osvježavajući vjetar s mora
ZVIJEZDA|Svijetli na noćnom nebu
KOLOVOZ|Osmi mjesec u godini
LISTOPAD|Deseti mjesec u godini
STUDENI|Jedanaesti mjesec u godini
PROSINAC|Mjesec u kojem je Božić
SRIJEDA|Treći dan u tjednu
ČETVRTAK|Četvrti dan u tjednu
KORČULA|Otok na kojem je, prema predaji, rođen Marko Polo
LASTOVO|Udaljeni južni otok, park prirode
ŠIBENIK|Grad katedrale svetog Jakova
VARAŽDIN|Barokni grad na sjeveru, poznat po Špancirfestu
DUBROVNIK|Grad pod Srđem okružen zidinama
KARLOVAC|Grad na četiri rijeke
VUKOVAR|Grad heroj na Dunavu
MAKARSKA|Grad podno Biokova
NERETVA|Rijeka s plodnom deltom i mandarinama
VELEBIT|Najduža hrvatska planina
BIOKOVO|Planina iznad Makarske
KVARNER|Zaljev između Istre i Hrvatskog primorja
ZAGORJE|Brdoviti kraj sjeverno od Zagreba
SLAVONIJA|Ravničarski kraj kulena i tambure
LISABON|Glavni grad Portugala
VARŠAVA|Glavni grad Poljske
ITALIJA|Država u obliku čizme
ŠVEDSKA|Skandinavska država, glavni grad Stockholm
NORVEŠKA|Skandinavska zemlja fjordova
AUSTRIJA|Susjedna država, glavni grad Beč
PIJETAO|Kukuriče ujutro
MEDVJED|Velika smeđa zvijer koja zimi spava
MAGARAC|Nosi teret i njače
PASTRVA|Riba planinskih rijeka s točkicama
KOMARAC|Kukac koji siše krv
PINGVIN|Crno-bijela ptica koja ne leti, a odlično pliva
VJEVERICA|Riđa životinjica s čupavim repom
HOBOTNICA|Morska životinja s osam krakova
MASLINA|Stablo čiji plod daje ulje
TULIPAN|Cvijet po kojem je poznata Nizozemska
LAVANDA|Ljubičasta mirisna biljka
RUZMARIN|Mirisna mediteranska začinska biljka
PERŠIN|Zeleni začin za juhu
KOPAR|Začin za kisele krastavce
KRUMPIR|Gomolj od kojeg se rade pomfrit i pire
RAJČICA|Crveno povrće za salatu i umak
PAPRIKA|Povrće koje može biti ljuto ili slatko
KRASTAVAC|Zeleno povrće koje se kiseli
NARANČA|Voće bogato vitaminom C, istoimene boje
BRESKVA|Voće baršunaste kore
MARELICA|Narančasto voće, za pekmez
GROŽĐE|Od njega se radi vino
LUBENICA|Veliko ljetno voće crvenog mesa
ŠTRUKLI|Zagorski specijalitet od tijesta i sira
FRITULE|Mali prženi kolačići za Božić
BRUDET|Riblje jelo u umaku, jede se s palentom
ROŽATA|Dubrovačka slastica od jaja i mlijeka
PALENTA|Kaša od kukuruznog brašna
KUKURUZ|Žitarica s klipom, od nje su kokice
TJESTENINA|Špageti, makaroni i slično
MLIJEKO|Bijelo piće koje daje krava
TREPAVICA|Dlačica na rubu kapka
STOLAC|Na njemu sjedimo
KREVET|Na njemu spavamo
PROZOR|Kroz njega gledamo van
SVIJEĆA|Gori na rođendanskoj torti
OGLEDALO|U njemu vidimo sebe
ŠALICA|Za kavu ili čaj, s ručkom
VILICA|Pribor za jelo sa zupcima
ŽLICA|Pribor za jelo juhe
KIŠOBRAN|Štiti nas od kiše
OLOVKA|Njome pišemo i crtamo
TELEFON|Njime nekoga zovemo
MOBITEL|Telefon koji nosimo u džepu
KAMERA|Snima video
TOPLOMJER|Mjeri temperaturu
KRAVATA|Hrvatski izum koji se veže oko vrata
RUKAVICA|Odjeća za šaku
MAJICA|Pamučna odjeća kratkih rukava
ČARAPA|Navlači se na stopalo
CIPELA|Obuća s potplatom
LIJEČNIK|Doktor
POLICAJAC|Čuvar reda i zakona
VATROGASAC|Gasi požare
ODVJETNIK|Brani klijenta na sudu
PROFESOR|Predaje u školi ili na fakultetu
SVEĆENIK|Služi misu
VATERPOLO|Sport s loptom u bazenu
UTAKMICA|Susret dviju momčadi
HARMONIKA|Glazbalo s mijehom i tipkama
KAZALIŠTE|Ovdje se igraju predstave
TRGOVINA|Ovdje kupujemo
MORNARICA|Vojska na moru
ZABAVA|Proslava, tulum
`;
