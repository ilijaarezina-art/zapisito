# ZapišiTo: plan redizajna

Glasovna beležnica: jedno dugme, govor se slaže po stavkama i čuva na telefonu.

## Odluke
- Beleške su besplatne i neograničene, rade bez naloga i bez roka od 72h.
- Pretplata pokriva čuvanje na serveru i poslovni PDF.
- Aplikacija sa Play-a (do 1.0.15) i dalje šalje beleške starim tokenom i ima 10 besplatnih unosa, ali tim tokenom ne može ništa da pročita dok se korisnik ponovo ne prijavi.
- Samo besplatna rešenja. Nema AI rezimea ni razdvajanja govornika.

## Faze
1. [x] Zaštita servera
2. [x] Pouzdan govor, SQLite baza, nova pretplata (1.0.16)
3. [x] Novi početni ekran (kartice, pretraga, oznake, boje, kačenje, arhiva, korpa 30 dana), ekran snimanja, beleška, obrasci za posao i termin u istom stilu (1.0.17)
4. [x] Šabloni (ugrađeni i sopstveni), podsetnici (i glasom: "podseti me sutra u 10"), deljenje, PDF, izvoz i rezervna kopija (1.0.18)
5. [x] Sinhronizacija na više uređaja (spajanje izmena, brisanje, sukobi), politika privatnosti, zatvoreni interni fajlovi (1.0.19)
6. [x] Podešavanja: svetla i tamna tema, deset pozadina, veličina teksta, prikaz i redosled beleški, pauza i vrsta snimanja, vremena podsetnika (1.0.20)
7. [x] Jasan pregled besplatnog i pretplate za korisnika i administratora, predstavljanje pretplate u besplatnoj verziji (1.0.21)
8. [x] Pet besplatnih snimanja posla i termina, zatim uz pretplatu (1.0.22), broj proba menja super admin; „Napravi novo“ i zapisnik na početnom ekranu
9. [x] Verzija u dnu i dugme „Dostupno ažuriranje“ (1.0.23)
10. [x] Jasna polja i navođenje korisnika, zapisnik po poljima, snimanje svih vrsta (1.0.24)
6. [ ] Provera na pravom telefonu; Android build tek na zahtev

## Podsetnici
- Na Androidu ih zakazuje telefon (expo-notifications), na webu stižu samo dok je stranica otvorena.
- Izvor istine je `meta.podsetnik` u belešci; `uskladiPodsetnike()` iz toga pravi zakazana obaveštenja.
- Šablon korisnika je beleška sa `meta.sablon`, pa se čuva i sinhronizuje kao i ostale.

## Sinhronizacija
- Server vodi `verzija` za svaku belešku i odbija izmenu poslatu sa zastarele. Telefon tada spaja obe izmene (`spajanje.ts`) i šalje ponovo.
- Osnova za poređenje je `osnova` u belešci: poslednje stanje sa servera, dok ima neposlatih izmena.
- Isto mesto menjano na oba uređaja: u listama ostaju obe stavke, a u ostalim beleškama nastaje kopija „druga verzija“.
- Trajno obrisane ostavljaju samo oznaku u tabeli `obrisane`. Beleška menjana na drugom uređaju se ne briše.
- Otvorena beleška se ne menja ispod prstiju; na red dolazi kad se zatvori.

## Android i Google Play
- R8 (skraćivanje i maskiranje koda) je uključen preko `expo-build-properties`, zbog zahteva Play Console-a „Optimizacija DEX koda“ (rok februar 2027). Skraćivanje resursa je namerno isključeno, kao i u taksi aplikaciji.
- Nova nativna biblioteka: proveriti da li joj treba `-keep` pravilo u `app.json`, pa isprobati release paket na telefonu.

## Testovi
`npm test` pokriva diktat, čuvanje, pravila sinhronizacije i parser.

## Podešavanja i boje

- Podešavanja su u `src/services/podesavanja.ts`, čuvaju se na uređaju i ne šalju se na server.
- Boje su u `src/ui/tema.ts`. Ekrani koriste `B.naziv` i `stilovi(() => ({ ... }))` umesto `StyleSheet.create`, jer se samo tako stil menja sa temom i veličinom teksta. Boja se ne upisuje direktno u ekran.
- Nova pozadina se dodaje u `POZADINE`. Tekst mora da ima kontrast najmanje 4,5 na podlozi, na kartici i na svim bojama beleški.

## Pretplata

- Šta je besplatno, a šta uz pretplatu, piše samo na jednom mestu: `MOGUCNOSTI` u `src/services/pretplata.ts`. Odatle čitaju ekran naloga i administracija.
- Ponuda na početnom ekranu izlazi tek od 5 beležaka, nikad uz važeću pretplatu, a „Ne sada“ je sklanja na 30 dana. Bez iskačućih prozora.
- Aplikacija ne pominje kako i gde se plaća. Google Play ima posebna pravila za plaćanje digitalnih usluga, pa to prvo treba odlučiti.
- Snimanje posla i termina i diktiranje stavki u poslu: broj proba menja super admin (Podešavanja ili Administracija, tabela `podesavanja_aplikacije`, početno 5), pa uz pretplatu. Proba se troši kad se snimak sačuva, jedan posao troši najviše jednu. Broji se na uređaju, pa nova instalacija počinje iznova. Kucanje i sve ranije napravljeno ostaju otključani.

## Ažuriranje

Pri pokretanju i pri povratku u aplikaciju (najviše jednom na sat) Android pita Google Play (Play In-App Updates, `expo-in-app-updates`), a web poredi ime paketa na sajtu sa učitanim. Dugme na Androidu otvara stranicu na Google Play-u, a na webu ponovo učitava stranicu. Provera radi samo kad je aplikacija instalirana sa Google Play-a.

## Navođenje korisnika

Aplikaciju koriste i majstori i profesori, pa važi:
- svako polje ima ispisan naziv iznad i primer u njemu, a dugmad na ekranu beleške i obrasca imaju natpis;
- kad nešto nedostaje, piše šta nedostaje, polje se označi i kursor ide u njega;
- radnja koja sklanja belešku kaže gde se beleška nalazi i nudi povratak;
- u zapisniku govor i kucanje idu u izabrano polje; ako polje nije izabrano, aplikacija to kaže;
- „Snimi“ nudi iste vrste kao „Napravi novo“ (`VRSTE`).

## 1.0.25: govor bez gubljenja reči i kategorije

- `diktat.ts`: prazan završni rezultat ne briše prikazan tekst; na Androidu se čuva rečenica koju prepoznavanje odbaci posle pauze; razmak između sesija je 0 ms na webu i 50 ms na Androidu (pre 200 ms).
- „Slušam“ se prikazuje tek kad je mikrofon stvarno otvoren, do tada piše „Sačekajte“. Ekran se ne gasi dok se diktira u zapisnik.
- Početni ekran: beleške su pod naslovima Beleške, Zapisnici, Liste, Nabavke, Poslovi, Termini (`kategorija`, `poKategorijama` u `sabloni.ts`). Kategorija može da se sakrije, prikazuje najviše 4 (ili dva reda) pa „prikaži sve“. Podešavanje „Početni ekran“ vraća prikaz „Sve zajedno“.

## 1.0.26: pauza uvek pravi novi red

- Pauza (početno 3 s, menja se u Podešavanjima) važi za svaki unos glasom. Meri se od poslednje nove reči; mesto pauze se pamti i kad prepoznavanje sve potvrdi odjednom (`oznaciPauzu`, `saGranicama` u `diktat.ts`).
- Polja zapisnika: svaki red je posebna stavka, sa „Dodaj stavku“ i dugmetom za uklanjanje. U bazi je i dalje jedna stavka sa više redova.

## 1.0.27: jedno „Novo“, jedan izbor vrste, pa unos

- Početni ekran je samo za pregled: pretraga, kategorije i jedno dugme „Novo“. Vrsta se bira samo u panelu „Šta pravite?“ (`PanelSablona`).
- Uklonjeni su: dugmad „Napravi novo“, olovka, „Snimi“, ekran `SnimanjeScreen`, red sa nazivima kategorija i podešavanje „Snimanje počinje kao“. Ne vraćati drugi put do istog izbora.
- Glas je na samom ekranu unosa, svuda isto dugme „Govori“ (`src/ui/Govor.tsx`). Zapisnik ga ima pored svakog polja. Termin se popunjava kroz `dopuniTermin`, posle svake pauze.
- Probna snimanja posla i termina proverava `ObrazacScreen`.
- „Još“ više ne ponavlja opcije iz „Podeli“.

## 1.0.28: glas je prvi način unosa

- Nijedan ekran unosa ne otvara tastaturu sam. Otvara je dodir na polje ili „Dodaj stavku“. Ne vraćati fokus na polje pri otvaranju.
- `public/index.html` je Expo šablon sa `interactive-widget=resizes-content`: u Chrome-u na telefonu „Govori“ ostaje iznad tastature.

## 1.0.29: govor razume brojeve, probe za svaku mogućnost posebno

- `reciUBrojeve` (parser.ts) pretvara „dvesta kvadrata po trista dinara“, „kilo i po“, „pola kile“ u cifre pre čitanja. „Sto“ je broj samo uz meru, novac ili „po“.
- Posao: `dopuniPosao` čita više stavki iz jednog daha, a količina ili cena posle pauze dopunjava poslednju stavku. Što nije prepoznato ostaje kao naziv: nijedna reč ne sme da se izgubi.
- Termin: tačni datumi, „sledeće nedelje“, „za 3 dana“, „u pola 5“, „u 15 do 6“. Od 1 do 5 bez „ujutru“ je popodne. Samo vreme zadržava dan, samo dan zadržava vreme.
- Diktat: drugi dodir na „Zaustavi“ čeka isto gašenje; mikrofon koji se ne javi otvara se ponovo; posle 2 minuta tišine se gasi uz poruku. Android: Google-ov servis ako podrazumevani nije on.
- Probe: `Proba` = posao, zakazano, slanje, pdf; svaka ima svoj brojač i svoj broj (početno 10), menja ih super admin u Podešavanjima. Troši se tek kad radnja uspe. Predračun ostaje samo uz pretplatu.
- Stanje proba piše samo u „Nalog i pretplata“ i na mestu gde se troši. Ne vraćati isti ispis na druga mesta.

## 1.0.30: super admin sam određuje šta je besplatno, a šta se naplaćuje

- Ekran „Besplatno i pretplata“ (`PravilaScreen`), iz Podešavanja i iz Administracije. Svaka stavka ima svoje pravilo: Besplatno, Probe (1 do 100) ili Pretplata.
- Pravilo je jedan broj (`pretplata.ts`, `api.php`): -1 besplatno, 0 pretplata, 1 do 100 broj proba. Početne vrednosti moraju da budu iste na oba mesta. Nova mogućnost se dodaje u `pocetneProbe`, `MOGUCNOSTI`, `TEKST` i `POCETNA_PRAVILA`.
- Svako korišćenje ide kroz `smeProbu`, `uzProbu` ili `potrosi` (`ui/probe.ts`). Beleška koja je potrošila probu ostaje otključana, osim ako se stavka prebaci na „Pretplata“.
- Kucanje, vraćanje iz kopije i podsetnici koji su već postavljeni nikad se ne zaključavaju.
- Čuvanje na serveru nema probe, a pravilo sprovodi i sam server u `sync`. Ostala pravila se proveravaju na uređaju.
- Admin šalje samo izmenjene stavke, da ne pregazi izmenu sa drugog uređaja.

## 1.0.31: probe se broje po nalogu, na serveru

- Tabela `iskoriscene_probe` (korisnik, stavka, oznaka, vreme) pravi se sama. Jedan red je jedna iskorišćena proba, pa ponovljeno slanje ne broji dvaput.
- `api.php?action=probe`: uređaj šalje nove, dobija sve što je nalog potrošio na bilo kom uređaju. Server je merodavan.
- Uređaj čuva kopiju po nalogu (`zapisito_probe_v3`) i radi bez interneta; neposlato ide čim ima veze, i preživi odjavu. Dok server prvi put ne javi stanje, probe ne mogu da se troše.
- Bez naloga nema proba: nudi se besplatan nalog, a posle prijave se vraća u istu belešku. Ono što je „Besplatno“ i dalje radi bez naloga.
- Administracija pokazuje potrošene probe svakog korisnika i može da ih vrati (`admin_vrati_probe`). Brisanje naloga briše i probe.

## 1.0.32: jedan mejl, jedan nalog

- Mejl je obavezan pri registraciji i ne može da se ponovi. Kod se ne šalje, pa se ne proverava da li adresa pripada korisniku.
- `email_otisak` (SHA-256, jedinstven indeks) je isti za velika slova, dodatak iza „+“ i tačke kod Gmail-a. Kolona se dodaje sama pri prvoj registraciji ili izmeni mejla.
- Nalozi od ranije rade i bez mejla. Mejl može da se promeni, ali ne i da se obriše.

## 1.0.33: privremena lozinka

- Administracija, dugme „Privremena lozinka“ (`admin_nova_lozinka`): server pravi lozinku od 8 znakova, vraća je samo jednom, odjavljuje korisnika svuda i postavlja `lozinka_privremena`. Ne važi za glavni i za sopstveni nalog.
- Posle prijave privremenom lozinkom otvara se „Nalog i pretplata“ sa poljem za novu. Podsetnik stoji dok je korisnik ne promeni, ali ga ne sprečava da koristi aplikaciju.
- Na prijavi piše kome se obraća ko je zaboravio lozinku. Administrator vidi mejl naloga, da proveri ko se javio.

## 1.0.34: prijava grešaka, prečice i vidžet

- `Zastita` (`ui/Zastita.tsx`) umesto praznog ekrana nudi „Pokušaj ponovo“. `services/greske.ts` hvata i greške van iscrtavanja, pamti ih na uređaju i šalje na `greska`. `greskeLogika.ts` uklanja navodnike, mejlove i brojeve, da tekst beleške ne ode na server.
- Server: tabela `greske`, jedan red po grešci sa brojem ponavljanja, najviše 300. Sa jedne adrese najviše 20 prijava za 15 minuta. Administracija, „Greške u aplikaciji“: `admin_greske`, `admin_ukloni_gresku`.
- Android: `modules/brzo-snimanje` (vidžet, `SnimiActivity`) i `plugins/precice.js` (prečice na ikonici). Adresa nosi vreme dodira i važi 60 sekundi. `SnimiActivity` nije dostupna spolja, a šema `zapisito://` namerno nije prijavljena, da sajt ne može da uključi mikrofon.
- Web: `public/manifest.webmanifest` sa istim prečicama (`?snimi=beleska`). U koren se posle izvoza kopiraju i `manifest.webmanifest` i `ikone/`.

## 1.0.35: brisanje naloga iz Administracije

- Dugme „Obriši nalog“ (`admin_obrisi_nalog`), za zahteve koji stignu mejlom. Traži da se upiše korisničko ime, a server proverava i ime i broj naloga. Ne važi za administratore.
- `obrisiNalogIzBaze` je jedino mesto brisanja, i za korisnika i za administratora, u jednoj transakciji.
- Prijave obrisanog naloga dobijaju `korisnik_id = 0`. Server tom uređaju vraća 410, a aplikacija odvaja beleške od naloga i odjavljuje ga, da odjava ne sakrije ili obriše beleške.
- `brisanje-naloga.html` je adresa za Google Play (Data safety).

## 1.0.36: izbor pod „Novo“

- Svaka vrsta je kartica u svojoj boji, po dve u redu (`PanelSablona`). Boje su iz palete beležaka. Od 1.0.37 kartica ima i ikonicu, na izričit zahtev; šabloni ostaju bez nje. Pokret se ne prikazuje kad je u telefonu isključen.

## 1.0.38: boje vrsta, „Danas“, upoznavanje

- `ui/izgled.ts` je jedino mesto za boju i ikonicu vrste. Beleška bez izabrane boje dobija boju vrste; to se ne upisuje u belešku. „Bez boje“ ostaje belo.
- „Danas“ (`ui/Danas.tsx`): današnji termini i podsetnici (`danasnje`) i poslovi za naplatu (`neplaceni`). Ne vidi se kad je prazan, u pretrazi i filteru, i može da se isključi u Podešavanjima.
- `meta.naplaceno` je vreme naplate posla. Usklađuje se između uređaja i ulazi u rezervnu kopiju. Arhivirani poslovi se ne računaju.
- `UpoznavanjeScreen` se prikazuje jednom, samo bez naloga i bez beležaka. Mikrofon se traži uz objašnjenje. Ponovo se otvara iz Podešavanja.

## 1.0.39: datumi iz govora i izgled PDF-a

- `services/datumi.ts` (`srediDatume`) piše izgovorene datume pravilno: „petnaestog marta dve hiljade dvadeset šeste“ je „15. marta 2026.“, a „15 3 2026“ je „15. 3. 2026.“ Poziva se samo iz `diktat.ts`; ono što se kuca se ne menja.
- Podsetnik iz govora razume i tačan datum („podseti me 15. marta u 10“).
- `services/dokumenti.ts` ima stalan izgled PDF-a za svaku vrstu: beleška, zapisnik, lista, nabavka, termin i predračun. Svaka stavka je u svom redu. Format je A4 i na telefonu.
- Moduli koji se testiraju uvoze jedan drugog sa nastavkom `.ts`, da bi radili i u `node --test`.

## 1.0.40: predračun, klijenti i zarada

- `FirmaScreen` („Podaci firme“ u meniju i na poslu): logo, naziv, adresa, PIB, matični broj, PDV, tekući račun, kontakt, važenje, plaćanje, potpisnik. `services/firma.ts` proverava kontrolne cifre PIB-a i računa, ali ne sprečava čuvanje.
- Podaci firme su poseban zapis po nalogu na uređaju (`zapisito_firma_v1_*`) i jedan red u tabeli `firme`. Akcija `firma`; `sync` vraća `firma_izmenjeno`. Važi poslednja izmena. Na server idu po istom pravilu kao beleške, i ulaze u rezervnu kopiju. Logo se smanjuje na uređaju (`expo-image-manipulator`), najviše 300.000 znakova.
- Predračun: `meta.predracun` (broj, datum, važenje, plaćanje) i `meta.kupac` (PIB, matični broj). Broj oblika 5/2026 se dodeljuje kad se PDF prvi put napravi i posle se ne menja sam.
- `services/klijenti.ts`: klijenti se skupljaju iz poslova i termina, po telefonu pa po imenu. Isto ime sa dva telefona su dva klijenta. Tu je i `zarada` po mesecima.
- Pravila `klijenti` i `zarada` su samo „Besplatno“ ili „Pretplata“, bez proba, početno uz pretplatu.
- Ekran može da ima `nazad`: posao otvoren iz klijenta ili zarade vraća se tamo, i dugmetom u pregledaču.

## 1.0.41: PIN, fotografije i zajedničke liste

- **PIN** (`services/pinLogika.ts`, `pin.ts`, `ui/Pin.tsx`): važi samo na uređaju, čuva se otisak. Posle pet grešaka se čeka. Zaboravljen PIN se zamenjuje lozinkom naloga. PIN ne šifruje beleške. Povratak iz kamere ne traži PIN (`pinPauza.ts`). Otisak prsta je ostavljen za kasnije.
- **Fotografije** (`services/slike.ts` za web, `slike.native.ts` za telefon): u belešci je samo `meta.slike` (`id`, `s`, `v`), najviše 10. Slika je fajl na telefonu ili zapis u IndexedDB, do 1600 tačaka, novi JPG bez podataka o mestu. Na server idu posle beleške (`uskladiSlike` u `sync.ts`), u tabelu `slike`. Suvišne se brišu pri pokretanju.
- **Zajedničke liste** (`services/zajednicke.ts`, `ui/Zajednicka.tsx`): tabele `deljenja` i `clanovi`, akcija `lista`. Vlasnik šalje kod koji važi 7 dana (`?lista=KOD` na webu). Boja, oznake, podsetnik i arhiva su lični (`LICNA_META`). Otvorena lista na 4 sekunde pita samo za broj verzije, a tuđe izmene ulaze u ekran preko `StorageService.uzivo` kad se ne kuca i ne diktira.
- Ko izgubi pristup: usklađena lista nestaje, a nepotvrđene izmene ostaju kao njegova kopija sa novom oznakom.
- Pravila `slike` (početno 10 proba) i `zajednicke` (početno uz pretplatu, bez proba). Pretplata treba samo vlasniku liste.
- Android: nova dozvola CAMERA. Galerija se otvara sistemskim izborom, bez dozvole. Pre sledećeg izdanja dopuniti Data safety u Play Console.

## 1.0.42: diktat koji je stajao posle 11 ili 12 stavki

- Prepoznavanje govora posle oko minut ume da zanemi bez greške i bez kraja. `Diktat` (`diktat.ts`) zato menja sesiju novom u prvoj pauzi posle 30 sekundi, a sesiju koja 10 sekundi ne javi nijednu reč zatvara i otvara novu. Prikazane reči ostaju.

## 1.0.43: dug diktat se vidi dok traje

- Zapisnik: stranica prati red koji se upisuje, a „Zaustavi“ je dole dok se govori, kao kod ostalih vrsta.
- Termin prikazuje poslednje izgovorene reči, a posao posle pauze javlja šta je upisano.
