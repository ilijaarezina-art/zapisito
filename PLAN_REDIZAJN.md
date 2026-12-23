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
3. [ ] Novi početni ekran (kartice, pretraga, oznake, boje, kačenje, arhiva, korpa 30 dana), ekran snimanja i beleška
4. [ ] Šabloni (slobodna, lista, nabavka, posao, termin, zapisnik), podsetnici, deljenje, izvoz
5. [ ] Sinhronizacija na više uređaja (brisanje i sukobi), politika privatnosti, provera na telefonu, Android build tek na zahtev

## Testovi
`npm test` pokriva diktat, čuvanje, pravila sinhronizacije i parser.
