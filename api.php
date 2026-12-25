<?php
// ========================================================
// API.PHP — REST BACKEND ZA LIVE CPANEL SERVER (ZapišiTo)
// ========================================================

require_once __DIR__ . '/config.php';

$action = $_GET['action'] ?? '';
$input = json_decode(file_get_contents('php://input'), true);

function osigurajKolonePodsetnici($pdo) {
    static $osigurano = false;
    if ($osigurano) return;
    $osigurano = true;

    // Poslednja dodata kolona postoji: baza je spremna, bez ALTER-a pri svakoj sinhronizaciji
    try {
        $pdo->query("SELECT nova_app FROM podsetnici LIMIT 1");
        return;
    } catch (\Exception $e) {}

    // Trajno obrisane beleške: ostaju samo oznaka i verzija, da ih drugi uređaj ne vrati
    $pdo->exec("CREATE TABLE IF NOT EXISTS obrisane (
        uuid_lokalni VARCHAR(64) NOT NULL PRIMARY KEY,
        korisnik_id INT UNSIGNED NOT NULL,
        verzija INT UNSIGNED NOT NULL DEFAULT 1,
        vreme DATETIME NOT NULL
    )");

    $kolone = [
        'naslov' => "ALTER TABLE `podsetnici` ADD COLUMN `naslov` VARCHAR(255) NULL AFTER `sirovi_tekst`",
        'tip_zabelezke' => "ALTER TABLE `podsetnici` ADD COLUMN `tip_zabelezke` VARCHAR(50) NULL DEFAULT 'posao' AFTER `naslov`",
        'klijent_telefon' => "ALTER TABLE `podsetnici` ADD COLUMN `klijent_telefon` VARCHAR(50) NULL AFTER `klijent_ime`",
        'obracunaj_pdv' => "ALTER TABLE `podsetnici` ADD COLUMN `obracunaj_pdv` TINYINT(1) NOT NULL DEFAULT 0 AFTER `valuta`",
        'pdv_procenat' => "ALTER TABLE `podsetnici` ADD COLUMN `pdv_procenat` DECIMAL(5,2) NULL DEFAULT 20.00 AFTER `obracunaj_pdv`",
        'pdv_iznos' => "ALTER TABLE `podsetnici` ADD COLUMN `pdv_iznos` DECIMAL(10,2) NULL DEFAULT 0.00 AFTER `pdv_procenat`",
        'ukupno_sa_pdv' => "ALTER TABLE `podsetnici` ADD COLUMN `ukupno_sa_pdv` DECIMAL(10,2) NULL DEFAULT 0.00 AFTER `pdv_iznos`",
        'kapara_iznos' => "ALTER TABLE `podsetnici` ADD COLUMN `kapara_iznos` DECIMAL(10,2) NULL DEFAULT 0.00 AFTER `je_kapara`",
        'napomene' => "ALTER TABLE `podsetnici` ADD COLUMN `napomene` TEXT NULL AFTER `opis_zadatka`",
        'meta' => "ALTER TABLE `podsetnici` ADD COLUMN `meta` TEXT NULL",
        'stavke' => "ALTER TABLE `podsetnici` ADD COLUMN `stavke` LONGTEXT NULL AFTER `napomene`"
    ];
    foreach ($kolone as $sql) {
        try {
            $pdo->exec($sql);
        } catch (\Exception $e) {
            // Kolona već postoji
        }
    }

    try {
        $pdo->exec("ALTER TABLE `podsetnici` MODIFY COLUMN `sirovi_tekst` TEXT NOT NULL");
    } catch (\Exception $e) {}
    // Duži tekst ili veći iznos ne sme da zaustavi slanje, a oznaka da je baza spremna ide poslednja
    foreach ([
        "MODIFY COLUMN `opis_zadatka` TEXT NULL",
        "MODIFY COLUMN `sirovi_tekst` MEDIUMTEXT NOT NULL",
        "MODIFY COLUMN `naslov` TEXT NULL",
        "MODIFY COLUMN `klijent_ime` TEXT NULL",
        "MODIFY COLUMN `klijent_telefon` VARCHAR(255) NULL",
        "MODIFY COLUMN `lokacija` TEXT NULL",
        "MODIFY COLUMN `iznos` DECIMAL(14,2) NULL DEFAULT 0.00",
        "MODIFY COLUMN `pdv_iznos` DECIMAL(14,2) NULL DEFAULT 0.00",
        "MODIFY COLUMN `ukupno_sa_pdv` DECIMAL(14,2) NULL DEFAULT 0.00",
        "MODIFY COLUMN `kapara_iznos` DECIMAL(14,2) NULL DEFAULT 0.00",
        "ADD COLUMN `verzija` INT UNSIGNED NOT NULL DEFAULT 1",
        "ADD COLUMN `nova_app` TINYINT(1) NOT NULL DEFAULT 0"
    ] as $izmena) {
        try {
            $pdo->exec("ALTER TABLE `podsetnici` $izmena");
        } catch (\Exception $e) {}
    }
}

// ========================================================
// PRIJAVA I PRAVA PRISTUPA
// Novi token ("zt_" + 64 hex) je nasumican, a u bazi stoji samo njegov SHA-256.
// Stari token (base64 "id:ime:vreme") moze svako da sastavi, pa se njime vise
// NISTA ne moze procitati. Prihvata se samo da aplikacija sa Play-a i dalje
// moze da posalje svoje beleske, dok se korisnik ponovo ne prijavi.
// ========================================================
const TRAJANJE_SESIJE_DANA = 365;
const MAX_NEUSPESNIH_PRIJAVA = 10;
const PERIOD_PRIJAVA_MINUTA = 15;

function odgovoriGreskom(int $kod, string $poruka) {
    http_response_code($kod);
    echo json_encode(["status" => "error", "message" => $poruka], JSON_UNESCAPED_UNICODE);
    exit();
}

function osigurajTabelePrijave($pdo) {
    $pdo->exec("CREATE TABLE IF NOT EXISTS sesije (
        token_hash CHAR(64) NOT NULL PRIMARY KEY,
        korisnik_id INT UNSIGNED NOT NULL,
        kreirana DATETIME NOT NULL,
        istice DATETIME NOT NULL
    )");
    $pdo->exec("CREATE TABLE IF NOT EXISTS neuspesne_prijave (
        kljuc CHAR(64) NOT NULL,
        vreme DATETIME NOT NULL
    )");
}

/**
 * Briše nalog i sve što mu pripada. Prijave gube vezu sa nalogom, a ostaje samo otisak tokena:
 * po njemu uređaj saznaje da je nalog obrisan i zadržava svoje beleške. Broj 0 nije ničiji nalog.
 */
function obrisiNalogIzBaze($pdo, int $id): void {
    osigurajKolonePodsetnici($pdo);
    osigurajTabeluProba($pdo);
    osigurajTabeluFirmi($pdo);
    osigurajTabelePrijave($pdo);
    $pdo->beginTransaction();
    try {
        foreach (['podsetnici', 'obrisane', 'iskoriscene_probe', 'firme'] as $tabela) {
            $pdo->prepare("DELETE FROM $tabela WHERE korisnik_id = ?")->execute([$id]);
        }
        $pdo->prepare("UPDATE sesije SET korisnik_id = 0 WHERE korisnik_id = ?")->execute([$id]);
        $pdo->prepare("DELETE FROM korisnici WHERE id = ?")->execute([$id]);
        $pdo->commit();
    } catch (\Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

function procitajToken(): string {
    // Apache/CGI ume da skloni Authorization zaglavlje, zato vise izvora
    $h = $_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if (!$h && function_exists('getallheaders')) {
        foreach (getallheaders() as $ime => $vrednost) {
            if (strtolower($ime) === 'authorization') $h = $vrednost;
        }
    }
    return preg_match('/^Bearer\s+(\S+)$/i', trim($h), $m) ? $m[1] : '';
}

function prijavljeniKorisnik($pdo): ?array {
    $token = procitajToken();
    if ($token === '') return null;

    if (preg_match('/^zt_[0-9a-f]{64}$/', $token)) {
        osigurajTabelePrijave($pdo);
        $st = $pdo->prepare("SELECT k.*, s.token_hash FROM sesije s JOIN korisnici k ON k.id = s.korisnik_id
                             WHERE s.token_hash = ? AND s.istice > ?");
        $st->execute([hash('sha256', $token), date('Y-m-d H:i:s')]);
        $k = $st->fetch();
        if (!$k) return null;
        $k['stari_token'] = false;
        return $k;
    }

    $delovi = explode(':', (string)base64_decode($token, true));
    if (count($delovi) < 3 || !ctype_digit($delovi[0])) return null;
    $id = (int)array_shift($delovi);
    array_pop($delovi);
    $st = $pdo->prepare("SELECT * FROM korisnici WHERE id = ? AND korisnicko_ime = ?");
    $st->execute([$id, implode(':', $delovi)]);
    $k = $st->fetch();
    if (!$k) return null;
    $k['stari_token'] = true;
    return $k;
}

function zahtevajPrijavu($pdo, bool $dozvoliStari = false): array {
    $k = prijavljeniKorisnik($pdo);
    if (!$k && preg_match('/^zt_[0-9a-f]{64}$/', procitajToken())) {
        $st = $pdo->prepare("SELECT 1 FROM sesije WHERE token_hash = ? AND korisnik_id = 0");
        $st->execute([hash('sha256', procitajToken())]);
        if ($st->fetchColumn()) odgovoriGreskom(410, 'Ovaj nalog je obrisan. Beleške na ovom uređaju su ostale.');
    }
    if (!$k || ($k['stari_token'] && !$dozvoliStari)) {
        odgovoriGreskom(401, 'Prijava je istekla. Odjavite se i prijavite ponovo.');
    }
    if (!$k['is_active']) odgovoriGreskom(403, 'Nalog nije aktivan.');
    return $k;
}

function zahtevajAdmina($pdo): array {
    $k = zahtevajPrijavu($pdo);
    if ((int)$k['role_id'] !== 1) odgovoriGreskom(403, 'Nemate pravo pristupa.');
    return $k;
}

const POCETNO_PROBA = 10;
const NAJVISE_PROBA = 100;
/**
 * Šta je besplatno, a šta se naplaćuje. Svaka stavka ima svoje pravilo:
 * -1 je besplatno bez ograničenja, 0 je samo uz pretplatu, a 1 do 100 je broj besplatnih proba.
 */
const POCETNA_PRAVILA = [
    'beleska' => -1, 'zapisnik' => -1, 'lista' => -1, 'nabavka' => -1, 'posao' => POCETNO_PROBA, 'zakazano' => POCETNO_PROBA,
    'slanje' => POCETNO_PROBA, 'pdf' => POCETNO_PROBA, 'predracun' => 0, 'podsetnici' => -1, 'sabloni' => -1, 'kopija' => -1, 'server' => 0,
    'klijenti' => 0, 'zarada' => 0
];

/** Uključeno ili nije: probe tu ne postoje. */
const BEZ_PROBA = ['server', 'klijenti', 'zarada'];

function ispravnoPravilo($vrsta, $broj): bool {
    return is_string($vrsta) && isset(POCETNA_PRAVILA[$vrsta]) && is_int($broj) && $broj >= -1 && $broj <= (in_array($vrsta, BEZ_PROBA, true) ? 0 : NAJVISE_PROBA);
}

/** Podešavanja koja važe za sve korisnike. Dok ih administrator ne promeni, tabela ne mora ni da postoji. */
function podesavanjaAplikacije($pdo): array {
    $probe = POCETNA_PRAVILA;
    try {
        foreach ($pdo->query("SELECT kljuc, vrednost FROM podesavanja_aplikacije WHERE kljuc LIKE 'proba%'")->fetchAll(PDO::FETCH_KEY_PAIR) as $kljuc => $v) {
            $vrsta = substr($kljuc, 6);
            if (preg_match('/^-?\d+$/', (string)$v) && ispravnoPravilo($vrsta, (int)$v)) $probe[$vrsta] = (int)$v;
        }
    } catch (\Exception $e) {
        // Tabela se pravi pri prvoj izmeni
    }
    // probnih_snimanja čitaju verzije do 1.0.28, a one ne znaju za "besplatno bez ograničenja"
    return ["probe" => $probe, "probnih_snimanja" => $probe['posao'] < 0 ? NAJVISE_PROBA : $probe['posao']];
}

/**
 * Jedan mejl, jedan nalog. Otisak je isti za sve načine pisanja iste adrese: velika slova,
 * dodatak iza "+", a kod Gmail-a i tačke, jer sve to stiže u isto sanduče.
 */
function otisakMejla(string $mejl): string {
    $mejl = mb_strtolower(trim($mejl));
    $na = strrpos($mejl, '@');
    $ime = explode('+', substr($mejl, 0, $na))[0];
    $domen = substr($mejl, $na + 1);
    if ($domen === 'googlemail.com') $domen = 'gmail.com';
    if ($domen === 'gmail.com') $ime = str_replace('.', '', $ime);
    return hash('sha256', "$ime@$domen");
}

/** Kolona se dodaje jednom. Nalozi od ranije zadržavaju svoj mejl; ako ga dele dva naloga, otisak dobija stariji. */
function osigurajJedinstvenMejl($pdo) {
    try {
        $pdo->query("SELECT email_otisak FROM korisnici LIMIT 1")->fetch();
        return;
    } catch (\PDOException $e) {
        // Kolona još ne postoji
    }
    $pdo->exec("ALTER TABLE korisnici ADD COLUMN email_otisak CHAR(64) NULL");
    $pdo->exec("CREATE UNIQUE INDEX jedinstven_mejl ON korisnici (email_otisak)");
    $upis = $pdo->prepare("UPDATE korisnici SET email_otisak = ? WHERE id = ?");
    foreach ($pdo->query("SELECT id, email FROM korisnici WHERE email IS NOT NULL ORDER BY id")->fetchAll() as $k) {
        if (!filter_var(trim($k['email']), FILTER_VALIDATE_EMAIL)) continue;
        try {
            $upis->execute([otisakMejla($k['email']), $k['id']]);
        } catch (\PDOException $e) {
            // Isti mejl već ima stariji nalog
        }
    }
}

/** Oznaka da korisnik koristi lozinku koju mu je dao administrator, dok je sam ne promeni. */
function osigurajPrivremenuLozinku($pdo) {
    try {
        $pdo->query("SELECT lozinka_privremena FROM korisnici LIMIT 1")->fetch();
    } catch (\PDOException $e) {
        $pdo->exec("ALTER TABLE korisnici ADD COLUMN lozinka_privremena TINYINT(1) NOT NULL DEFAULT 0");
    }
}

/** Vraća otisak ispravnog i slobodnog mejla, a u suprotnom javlja korisniku šta nije u redu. */
function proveriMejl($pdo, string $mejl, int $zaKorisnika = 0): string {
    if ($mejl === '') odgovoriGreskom(400, 'Upišite mejl adresu. Jedan mejl važi za jedan nalog.');
    if (strlen($mejl) > 150 || !filter_var($mejl, FILTER_VALIDATE_EMAIL)) odgovoriGreskom(400, 'Mejl adresa nije ispravna. Upišite je kao petar@gmail.com.');
    osigurajJedinstvenMejl($pdo);
    $otisak = otisakMejla($mejl);
    $st = $pdo->prepare("SELECT id FROM korisnici WHERE email_otisak = ? AND id <> ?");
    $st->execute([$otisak, $zaKorisnika]);
    if ($st->fetch()) odgovoriGreskom(409, MEJL_ZAUZET);
    return $otisak;
}
const MEJL_ZAUZET = 'Već postoji nalog sa ovim mejlom. Prijavite se na njega ili upišite drugi mejl.';

/** Brojač proba po korisniku. Jedan red je jedna iskorišćena proba, pa isto slanje dvaput ne broji dvaput. */
function osigurajTabeluProba($pdo) {
    $pdo->exec("CREATE TABLE IF NOT EXISTS iskoriscene_probe (
        korisnik_id INT UNSIGNED NOT NULL,
        stavka VARCHAR(20) NOT NULL,
        oznaka VARCHAR(64) NOT NULL,
        vreme DATETIME NOT NULL,
        PRIMARY KEY (korisnik_id, stavka, oznaka)
    )");
}

/** Oznake iskorišćenih proba, za svaku stavku posebno. */
function probeKorisnika($pdo, int $korisnikId): array {
    $probe = array_fill_keys(array_keys(POCETNA_PRAVILA), []);
    foreach (BEZ_PROBA as $k) unset($probe[$k]);
    $st = $pdo->prepare("SELECT stavka, oznaka FROM iskoriscene_probe WHERE korisnik_id = ? ORDER BY vreme");
    $st->execute([$korisnikId]);
    foreach ($st->fetchAll() as $r) if (isset($probe[$r['stavka']])) $probe[$r['stavka']][] = $r['oznaka'];
    return $probe;
}

/** Podaci firme za zaglavlje predračuna, jedan red po nalogu. Vreme izmene je u milisekundama. */
const NAJVECI_LOGO = 300000;
function osigurajTabeluFirmi($pdo) {
    $pdo->exec("CREATE TABLE IF NOT EXISTS firme (
        korisnik_id INT UNSIGNED NOT NULL PRIMARY KEY,
        podaci MEDIUMTEXT NOT NULL,
        izmenjeno BIGINT UNSIGNED NOT NULL
    )");
}

/** Samo poznata polja ispravnog tipa. Logo je slika upisana u tekst, nikad adresa. */
function cistaFirma(array $x): array {
    $f = [];
    foreach (['naziv', 'adresa', 'mesto', 'pib', 'mb', 'racun', 'banka', 'telefon', 'email', 'sajt', 'potpisnik', 'placanje'] as $k) $f[$k] = cistTekst($x[$k] ?? '', 300);
    $logo = $x['logo'] ?? '';
    $f['logo'] = is_string($logo) && strlen($logo) <= NAJVECI_LOGO && preg_match('#^data:image/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]++={0,2}$#D', $logo) ? $logo : '';
    $f['pdv'] = ($x['pdv'] ?? true) === true;
    $f['vazi'] = in_array($x['vazi'] ?? 15, [7, 15, 30], true) ? $x['vazi'] ?? 15 : 15;
    return $f;
}

/** Greške koje aplikacije same prijavljuju. Ista greška je jedan red sa brojem ponavljanja. */
const NAJVISE_GRESAKA = 300;
const NAJVISE_PRIJAVA_GRESAKA = 20;
function osigurajTabeluGresaka($pdo) {
    $pdo->exec("CREATE TABLE IF NOT EXISTS greske (
        otisak CHAR(64) NOT NULL PRIMARY KEY,
        verzija VARCHAR(20) NOT NULL,
        platforma VARCHAR(10) NOT NULL,
        uredjaj VARCHAR(80) NOT NULL,
        ekran VARCHAR(20) NOT NULL,
        poruka VARCHAR(300) NOT NULL,
        stek TEXT NOT NULL,
        puta INT UNSIGNED NOT NULL,
        prva DATETIME NOT NULL,
        poslednja DATETIME NOT NULL
    )");
}

/** Tekst koji je poslala aplikacija: samo ispravna slova i najviše $duzina znakova. */
function cistTekst($t, int $duzina): string {
    if (!is_string($t)) return '';
    return mb_substr(preg_replace('/[^\x{20}-\x{FFFD}\n]/u', '', mb_scrub($t, 'UTF-8')) ?? '', 0, $duzina, 'UTF-8');
}

switch ($action) {
    // ----------------------------------------------------
    // PRIJAVA GREŠKE: radi i bez naloga, pa je broj prijava sa jedne adrese ograničen
    // ----------------------------------------------------
    case 'greska':
        $greske = $input['greske'] ?? null;
        if (!is_array($greske) || !$greske) odgovoriGreskom(400, 'Nema podataka o grešci.');
        osigurajTabelePrijave($pdo);
        $kljuc = hash('sha256', 'greske|' . ($_SERVER['REMOTE_ADDR'] ?? ''));
        $sada = date('Y-m-d H:i:s');
        $pdo->prepare("DELETE FROM neuspesne_prijave WHERE vreme < ?")->execute([date('Y-m-d H:i:s', time() - PERIOD_PRIJAVA_MINUTA * 60)]);
        $br = $pdo->prepare("SELECT COUNT(*) FROM neuspesne_prijave WHERE kljuc = ?");
        $br->execute([$kljuc]);
        if ((int)$br->fetchColumn() >= NAJVISE_PRIJAVA_GRESAKA) odgovoriGreskom(429, 'Previše prijava. Pokušajte kasnije.');
        $pdo->prepare("INSERT INTO neuspesne_prijave (kljuc, vreme) VALUES (?, ?)")->execute([$kljuc, $sada]);

        osigurajTabeluGresaka($pdo);
        $ima = $pdo->prepare("UPDATE greske SET puta = puta + ?, uredjaj = ?, poslednja = ? WHERE otisak = ?");
        $postoji = $pdo->prepare("SELECT 1 FROM greske WHERE otisak = ?");
        $nova = $pdo->prepare("INSERT INTO greske (otisak, verzija, platforma, uredjaj, ekran, poruka, stek, puta, prva, poslednja) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        foreach (array_slice($greske, 0, 20) as $g) {
            if (!is_array($g) || ($poruka = trim(cistTekst($g['poruka'] ?? '', 300))) === '') continue;
            [$verzija, $platforma, $uredjaj, $ekran, $stek] = [cistTekst($g['verzija'] ?? '', 20), cistTekst($g['platforma'] ?? '', 10), cistTekst($g['uredjaj'] ?? '', 80), cistTekst($g['ekran'] ?? '', 20), cistTekst($g['stek'] ?? '', 2000)];
            $puta = is_int($g['puta'] ?? null) ? max(1, min(100, $g['puta'])) : 1;
            $otisak = hash('sha256', implode('|', [$verzija, $platforma, $ekran, $poruka, strtok($stek, "\n")]));
            $postoji->execute([$otisak]);
            if (!$postoji->fetch()) {
                try {
                    $nova->execute([$otisak, $verzija, $platforma, $uredjaj, $ekran, $poruka, $stek, $puta, $sada, $sada]);
                    continue;
                } catch (\PDOException $e) {
                    if ((string)$e->getCode() !== '23000') throw $e; // istu je upravo upisao drugi zahtev
                }
            }
            $ima->execute([$puta, $uredjaj, $sada, $otisak]);
        }
        // Tabela ne raste bez kraja: ispadaju one koje se najduže nisu ponovile
        $visak = (int)$pdo->query("SELECT COUNT(*) FROM greske")->fetchColumn() - NAJVISE_GRESAKA;
        if ($visak > 0) {
            $brisi = $pdo->prepare("DELETE FROM greske WHERE otisak = ?");
            foreach ($pdo->query("SELECT otisak FROM greske ORDER BY poslednja, prva LIMIT $visak")->fetchAll(PDO::FETCH_COLUMN) as $o) $brisi->execute([$o]);
        }
        echo json_encode(["status" => "success"]);
        break;

    case 'admin_greske':
        zahtevajAdmina($pdo);
        osigurajTabeluGresaka($pdo);
        echo json_encode(["status" => "success", "greske" => $pdo->query("SELECT * FROM greske ORDER BY poslednja DESC, puta DESC LIMIT 100")->fetchAll()]);
        break;

    case 'admin_ukloni_gresku':
        zahtevajAdmina($pdo);
        osigurajTabeluGresaka($pdo);
        $pdo->prepare("DELETE FROM greske WHERE otisak = ?")->execute([is_string($input['otisak'] ?? null) ? $input['otisak'] : '']);
        echo json_encode(["status" => "success"]);
        break;

    // ----------------------------------------------------
    // PODEŠAVANJA ZA SVE: čita ih i aplikacija bez naloga
    // ----------------------------------------------------
    case 'podesavanja':
        echo json_encode(["status" => "success", "podesavanja" => podesavanjaAplikacije($pdo)]);
        break;

    // ----------------------------------------------------
    // PROBE: uređaj šalje nove, a dobija sve koje je taj nalog potrošio na bilo kom uređaju
    // ----------------------------------------------------
    case 'probe':
        $userId = (int)zahtevajPrijavu($pdo)['id'];
        osigurajTabeluProba($pdo);
        $nove = $input['nove'] ?? [];
        if (!is_array($nove)) odgovoriGreskom(400, 'Neispravni podaci o probama.');
        $probe = probeKorisnika($pdo, $userId);
        $upis = $pdo->prepare("INSERT INTO iskoriscene_probe (korisnik_id, stavka, oznaka, vreme) VALUES (?, ?, ?, ?)");
        foreach ($nove as $stavka => $oznake) {
            if (!isset($probe[$stavka]) || !is_array($oznake)) continue;
            foreach ($oznake as $oznaka) {
                // Više od najvećeg mogućeg broja proba nema potrebe pamtiti
                if (count($probe[$stavka]) >= NAJVISE_PROBA) break;
                if (!is_string($oznaka) || !preg_match('/^[\w.-]{1,64}$/D', $oznaka) || in_array($oznaka, $probe[$stavka], true)) continue;
                try {
                    $upis->execute([$userId, $stavka, $oznaka, date('Y-m-d H:i:s')]);
                    $probe[$stavka][] = $oznaka;
                } catch (\PDOException $e) {
                    if ((string)$e->getCode() !== '23000') throw $e; // 23000: istu je upravo upisao drugi zahtev
                }
            }
        }
        echo json_encode(["status" => "success", "probe" => probeKorisnika($pdo, $userId)]);
        break;

    // ----------------------------------------------------
    // PODACI FIRME: uređaj šalje svoju izmenu, a dobija ono što važi. Važi poslednja izmena.
    // ----------------------------------------------------
    case 'firma':
        $user = zahtevajPrijavu($pdo);
        $userId = (int)$user['id'];
        osigurajTabeluFirmi($pdo);
        $st = $pdo->prepare("SELECT podaci, izmenjeno FROM firme WHERE korisnik_id = ?");
        $st->execute([$userId]);
        $red = $st->fetch();
        if (isset($input['podaci'])) {
            if (!is_array($input['podaci']) || !is_int($input['izmenjeno'] ?? null) || $input['izmenjeno'] < 1) odgovoriGreskom(400, 'Neispravni podaci firme.');
            $istek = $user['token_expires_at'] ? new DateTime($user['token_expires_at']) : null;
            $pretplata = $user['token_active'] == 1 && $istek && $istek > new DateTime();
            // Isto pravilo kao za beleške: novo uz pretplatu, a izmena onoga što je već ovde uvek
            if (!$red && !$pretplata && podesavanjaAplikacije($pdo)['probe']['server'] !== -1) odgovoriGreskom(403, 'Čuvanje na serveru je deo pretplate.');
            // Uređaj sa pogrešnim satom ne sme zauvek da blokira izmene sa drugih
            $izmenjeno = min($input['izmenjeno'], (int)(microtime(true) * 1000) + 60000);
            if (!$red || $izmenjeno >= (int)$red['izmenjeno']) {
                $podaci = json_encode(cistaFirma($input['podaci']), JSON_UNESCAPED_UNICODE);
                $pdo->prepare("REPLACE INTO firme (korisnik_id, podaci, izmenjeno) VALUES (?, ?, ?)")->execute([$userId, $podaci, $izmenjeno]);
                $red = ['podaci' => $podaci, 'izmenjeno' => $izmenjeno];
            }
        }
        echo json_encode(["status" => "success", "firma" => $red ? ["podaci" => json_decode($red['podaci'], true), "izmenjeno" => (int)$red['izmenjeno']] : null], JSON_UNESCAPED_UNICODE);
        break;

    case 'admin_vrati_probe':
        zahtevajAdmina($pdo);
        $targetId = (int)($input['korisnik_id'] ?? 0);
        if (!$targetId) odgovoriGreskom(400, 'Nedostaje ID korisnika.');
        osigurajTabeluProba($pdo);
        $pdo->prepare("DELETE FROM iskoriscene_probe WHERE korisnik_id = ?")->execute([$targetId]);
        echo json_encode(["status" => "success", "message" => "Korisnik ponovo ima sve probe."]);
        break;

    case 'admin_podesavanja':
        zahtevajAdmina($pdo);
        // Verzije do 1.0.28 šalju jedan broj za posao i termin
        $probe = $input['probe'] ?? (isset($input['probnih_snimanja']) ? ['posao' => $input['probnih_snimanja'], 'zakazano' => $input['probnih_snimanja']] : null);
        if (!is_array($probe) || !$probe) odgovoriGreskom(400, 'Nema podataka za čuvanje.');
        foreach ($probe as $vrsta => $broj) {
            if (!ispravnoPravilo($vrsta, $broj)) odgovoriGreskom(400, 'Broj proba mora da bude između 1 i ' . NAJVISE_PROBA . '.');
        }
        $pdo->exec("CREATE TABLE IF NOT EXISTS podesavanja_aplikacije (
            kljuc VARCHAR(64) NOT NULL PRIMARY KEY,
            vrednost VARCHAR(255) NOT NULL
        )");
        $upis = $pdo->prepare("REPLACE INTO podesavanja_aplikacije (kljuc, vrednost) VALUES (?, ?)");
        foreach ($probe as $vrsta => $broj) $upis->execute(["proba_$vrsta", (string)$broj]);
        echo json_encode(["status" => "success", "podesavanja" => podesavanjaAplikacije($pdo)]);
        break;

    // ----------------------------------------------------
    // INICIJALIZACIJA BAZA I TABELA NA LIVE SERVERU
    // Poziva se jednom: https://vaš-domen.com/api.php?action=init_db
    // ----------------------------------------------------
    case 'init_db':
        $vecPostoji = false;
        try {
            $vecPostoji = (bool)$pdo->query("SELECT id FROM korisnici LIMIT 1")->fetch();
        } catch (\Exception $e) {
            // Prazna baza: tabela jos ne postoji
        }
        if ($vecPostoji) zahtevajAdmina($pdo);
        $pocetnaLozinka = null;
        try {
            // 1. Tabela role
            $pdo->exec("CREATE TABLE IF NOT EXISTS `role` (
                `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                `naziv` VARCHAR(50) NOT NULL UNIQUE,
                PRIMARY KEY (`id`)
            ) ENGINE=InnoDB AUTO_INCREMENT=1 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

            $pdo->exec("INSERT INTO `role` (`id`, `naziv`) VALUES (1, 'admin'), (2, 'korisnik')
                        ON DUPLICATE KEY UPDATE `naziv`=VALUES(`naziv`);");

            // 2. Tabela korisnici
            $pdo->exec("CREATE TABLE IF NOT EXISTS `korisnici` (
                `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                `role_id` INT UNSIGNED NOT NULL DEFAULT 2,
                `korisnicko_ime` VARCHAR(100) NOT NULL UNIQUE,
                `lozinka` VARCHAR(255) NOT NULL,
                `ime` VARCHAR(100) NULL,
                `prezime` VARCHAR(100) NULL,
                `broj_telefona` VARCHAR(50) NULL,
                `email` VARCHAR(150) NULL,
                `token_active` TINYINT(1) NOT NULL DEFAULT 0,
                `besplatni_unosi_iskorisceno` INT UNSIGNED NOT NULL DEFAULT 0,
                `token_expires_at` DATETIME NULL,
                `token_updated_at` DATETIME NULL,
                `poslednja_sinhronizacija` DATETIME NULL,
                `is_active` TINYINT(1) NOT NULL DEFAULT 1,
                `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                `updated_at` DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                CONSTRAINT `fk_korisnici_role` FOREIGN KEY (`role_id`) REFERENCES `role` (`id`) ON UPDATE CASCADE ON DELETE RESTRICT
            ) ENGINE=InnoDB AUTO_INCREMENT=1 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

            // Super Admin se pravi samo u praznoj bazi, sa nasumicnom lozinkom.
            // Postojeca lozinka se nikad ne menja odavde.
            if (!$pdo->query("SELECT id FROM korisnici LIMIT 1")->fetch()) {
                $pocetnaLozinka = bin2hex(random_bytes(8));
                $ins = $pdo->prepare("INSERT INTO korisnici (id, role_id, korisnicko_ime, lozinka, ime, token_active, token_expires_at) 
                                      VALUES (1, 1, 'ilija', ?, 'Ilija (Super Admin)', 1, '2099-12-31 23:59:59')");
                $ins->execute([password_hash($pocetnaLozinka, PASSWORD_BCRYPT)]);
            }

            // 3. Tabela podsetnici
            $pdo->exec("CREATE TABLE IF NOT EXISTS `podsetnici` (
                `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                `uuid_lokalni` VARCHAR(64) NOT NULL UNIQUE,
                `korisnik_id` INT UNSIGNED NOT NULL,
                `sirovi_tekst` TEXT NOT NULL,
                `klijent_ime` VARCHAR(150) NULL,
                `klijent_telefon` VARCHAR(50) NULL,
                `lokacija` VARCHAR(150) NULL,
                `iznos` DECIMAL(10, 2) NULL DEFAULT 0.00,
                `valuta` ENUM('RSD', 'EUR') NOT NULL DEFAULT 'RSD',
                `je_kapara` TINYINT(1) NOT NULL DEFAULT 0,
                `rok_datum` DATETIME NULL,
                `opis_zadatka` TEXT NULL,
                `stavke` LONGTEXT NULL,
                `je_zavrseno` TINYINT(1) NOT NULL DEFAULT 0,
                `kreirano_na_uredjaju` DATETIME NOT NULL,
                `sinhronizovano_u` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                CONSTRAINT `fk_podsetnici_korisnik` FOREIGN KEY (`korisnik_id`) REFERENCES `korisnici` (`id`) ON DELETE CASCADE
            ) ENGINE=InnoDB AUTO_INCREMENT=1 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

            try {
                $pdo->exec("ALTER TABLE `podsetnici` ADD COLUMN `klijent_telefon` VARCHAR(50) NULL AFTER `klijent_ime`");
            } catch (\Exception $e) {}
            try {
                $pdo->exec("ALTER TABLE `podsetnici` ADD COLUMN `stavke` LONGTEXT NULL AFTER `opis_zadatka`");
            } catch (\Exception $e) {}

            // 4. Tabela pretplate_istorija
            $pdo->exec("CREATE TABLE IF NOT EXISTS `pretplate_istorija` (
                `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
                `korisnik_id` INT UNSIGNED NOT NULL,
                `admin_id` INT UNSIGNED NOT NULL,
                `dodeljeno_dana` INT NOT NULL DEFAULT 30,
                `novi_rok` DATETIME NOT NULL,
                `napomena` VARCHAR(255) NULL,
                `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (`id`),
                CONSTRAINT `fk_istorija_korisnik` FOREIGN KEY (`korisnik_id`) REFERENCES `korisnici` (`id`) ON DELETE CASCADE,
                CONSTRAINT `fk_istorija_admin` FOREIGN KEY (`admin_id`) REFERENCES `korisnici` (`id`)
            ) ENGINE=InnoDB AUTO_INCREMENT=1 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;");

            echo json_encode([
                "status" => "success",
                "message" => "Sve tabele su spremne.",
                "pocetna_admin_lozinka" => $pocetnaLozinka
            ]);
        } catch (Exception $e) {
            http_response_code(500);
            error_log('ZapisiTo init_db: ' . $e->getMessage());
            echo json_encode(["status" => "error", "message" => "Priprema baze nije uspela."]);
        }
        break;

    // ----------------------------------------------------
    // PRIJAVA NA SISTEM (LOGIN)
    // ----------------------------------------------------
    case 'login':
        $username = trim($input['korisnicko_ime'] ?? '');
        $password = trim($input['lozinka'] ?? '');

        if (!$username || !$password) {
            http_response_code(400);
            echo json_encode(["status" => "error", "message" => "Korisničko ime i lozinka su obavezni."]);
            exit();
        }

        osigurajTabelePrijave($pdo);
        $kljucPrijave = hash('sha256', mb_strtolower($username) . '|' . ($_SERVER['REMOTE_ADDR'] ?? ''));
        $granica = date('Y-m-d H:i:s', time() - PERIOD_PRIJAVA_MINUTA * 60);
        $pdo->prepare("DELETE FROM neuspesne_prijave WHERE vreme < ?")->execute([$granica]);
        $br = $pdo->prepare("SELECT COUNT(*) FROM neuspesne_prijave WHERE kljuc = ?");
        $br->execute([$kljucPrijave]);
        if ((int)$br->fetchColumn() >= MAX_NEUSPESNIH_PRIJAVA) {
            odgovoriGreskom(429, 'Previše neuspešnih pokušaja. Pokušajte ponovo za ' . PERIOD_PRIJAVA_MINUTA . ' minuta.');
        }

        $stmt = $pdo->prepare("SELECT k.*, r.naziv as role_naziv FROM korisnici k JOIN role r ON k.role_id = r.id WHERE k.korisnicko_ime = ?");
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['lozinka'])) {
            $pdo->prepare("INSERT INTO neuspesne_prijave (kljuc, vreme) VALUES (?, ?)")
                ->execute([$kljucPrijave, date('Y-m-d H:i:s')]);
            odgovoriGreskom(401, 'Pogrešno korisničko ime ili lozinka.');
        }
        $pdo->prepare("DELETE FROM neuspesne_prijave WHERE kljuc = ?")->execute([$kljucPrijave]);

        if (!$user['is_active']) {
            http_response_code(403);
            echo json_encode(["status" => "error", "message" => "Nalog je deaktiviran."]);
            exit();
        }

        $noviToken = 'zt_' . bin2hex(random_bytes(32));
        $pdo->prepare("DELETE FROM sesije WHERE istice < ?")->execute([date('Y-m-d H:i:s')]);
        $pdo->prepare("INSERT INTO sesije (token_hash, korisnik_id, kreirana, istice) VALUES (?, ?, ?, ?)")
            ->execute([hash('sha256', $noviToken), $user['id'], date('Y-m-d H:i:s'),
                       date('Y-m-d H:i:s', time() + TRAJANJE_SESIJE_DANA * 86400)]);

        // Ažuriraj vreme poslednjeg kontakta
        $pdo->prepare("UPDATE korisnici SET poslednja_sinhronizacija = NOW() WHERE id = ?")->execute([$user['id']]);

        $sada = new DateTime();
        $istek = $user['token_expires_at'] ? new DateTime($user['token_expires_at']) : null;
        $pretplataAktivna = ($user['token_active'] == 1 && $istek && $istek > $sada) ? 1 : 0;

        echo json_encode([
            "status" => "success",
            "token" => $noviToken,
            "korisnik" => [
                "id" => (int)$user['id'],
                "role_id" => (int)$user['role_id'],
                "role" => $user['role_naziv'],
                "korisnicko_ime" => $user['korisnicko_ime'],
                "ime" => $user['ime'],
                "privremena_lozinka" => !empty($user['lozinka_privremena']),
                "token_active" => $pretplataAktivna,
                "token_expires_at" => $user['token_expires_at'],
                "besplatni_unosi_iskorisceno" => (int)$user['besplatni_unosi_iskorisceno'],
                "preostalo_besplatnih" => max(0, 10 - (int)$user['besplatni_unosi_iskorisceno']),
                "server_vreme" => date('c')
            ]
        ]);
        break;

    // ----------------------------------------------------
    // REGISTRACIJA
    // ----------------------------------------------------
    case 'register':
        $username = trim($input['korisnicko_ime'] ?? '');
        $password = trim($input['lozinka'] ?? '');
        $ime = trim($input['ime'] ?? '') ?: null;
        $telefon = trim($input['broj_telefona'] ?? '') ?: null;
        $email = trim((string)($input['email'] ?? ''));

        if (!$username || !$password) {
            http_response_code(400);
            echo json_encode(["status" => "error", "message" => "Korisničko ime i lozinka su obavezni."]);
            exit();
        }

        $stmt = $pdo->prepare("SELECT id FROM korisnici WHERE korisnicko_ime = ?");
        $stmt->execute([$username]);
        if ($stmt->fetch()) {
            http_response_code(400);
            echo json_encode(["status" => "error", "message" => "Korisničko ime je već zauzeto."]);
            exit();
        }

        $otisak = proveriMejl($pdo, $email);

        $hash = password_hash($password, PASSWORD_BCRYPT);
        $ins = $pdo->prepare("INSERT INTO korisnici (role_id, korisnicko_ime, lozinka, ime, broj_telefona, email, email_otisak, token_active, besplatni_unosi_iskorisceno) 
                              VALUES (2, ?, ?, ?, ?, ?, ?, 0, 0)");
        try {
            $ins->execute([$username, $hash, $ime, $telefon, $email, $otisak]);
        } catch (\PDOException $e) {
            if ((string)$e->getCode() !== '23000') throw $e;
            // U istom trenutku je neko drugi uzeo ime ili mejl
            proveriMejl($pdo, $email);
            odgovoriGreskom(400, 'Korisničko ime je već zauzeto.');
        }

        echo json_encode(["status" => "success", "message" => "Uspešna registracija."]);
        break;

    // ----------------------------------------------------
    // SINHRONIZACIJA (OFFLINE -> ONLINE)
    // ----------------------------------------------------
    case 'sync':
        osigurajKolonePodsetnici($pdo);
        // Korisnik se utvrđuje ISKLJUČIVO iz tokena, nikad iz poslatog korisnik_id
        $user = zahtevajPrijavu($pdo, true);
        $userId = (int)$user['id'];
        $lokalniUnosi = $input['lokalni_unosi'] ?? [];
        $novaAplikacija = (int)($input['verzija_api'] ?? 1) >= 2;
        // Od verzije 3 aplikacija zna broj verzije beleške, pa server ne prihvata izmenu zastarele kopije
        $pratiVerzije = (int)($input['verzija_api'] ?? 1) >= 3;

        $sada = new DateTime();
        $istek = $user['token_expires_at'] ? new DateTime($user['token_expires_at']) : null;
        $pretplataAktivna = ($user['token_active'] == 1 && $istek && $istek > $sada);
        $iskorisceno = (int)$user['besplatni_unosi_iskorisceno'];
        // Super admin može čuvanje na serveru da uključi i bez pretplate
        $cuvaNove = $pretplataAktivna || podesavanjaAplikacije($pdo)['probe']['server'] === -1;

        $snimljeni = [];

        foreach ($lokalniUnosi as $unos) {
            $uuid = trim($unos['uuid_lokalni'] ?? '');
            if (!$uuid) continue;
            try {

            $chk = $pdo->prepare("SELECT id, korisnik_id, verzija, nova_app FROM podsetnici WHERE uuid_lokalni = ?");
            $chk->execute([$uuid]);
            $postoji = $chk->fetch();
            if ($postoji && (int)$postoji['korisnik_id'] !== $userId) {
                continue; // Tuđa beleška se nikad ne menja
            }
            if ($postoji && !$pratiVerzije && $postoji['nova_app']) {
                // Stara aplikacija šalje sve iznova i pregazila bi noviju izmenu
                $snimljeni[] = ["uuid_lokalni" => $uuid, "server_id" => (int)$postoji['id']];
                continue;
            }
            if ($postoji && $pratiVerzije && (int)($unos['verzija'] ?? 0) !== (int)$postoji['verzija']) {
                continue; // Menjana na drugom uređaju: telefon će spojiti obe izmene i poslati ponovo
            }
            $novaVerzija = $postoji ? (int)$postoji['verzija'] + 1 : 1;
            if (!$postoji) {
                $ob = $pdo->prepare("SELECT verzija FROM obrisane WHERE uuid_lokalni = ? AND korisnik_id = ?");
                $ob->execute([$uuid, $userId]);
                $obrisanaVerzija = $ob->fetchColumn();
                if ($obrisanaVerzija !== false) {
                    // Obrisanu vraća samo nova aplikacija, i to ako je na telefonu menjana, a nije u korpi
                    if (!$pratiVerzije || !empty($unos['meta']['obrisana'])) continue;
                    $novaVerzija = (int)$obrisanaVerzija + 1;
                }
            }

            $stavkeJson = !empty($unos['stavke']) ? json_encode($unos['stavke'], JSON_UNESCAPED_UNICODE) : null;
            $tipZabelezke = !empty($unos['tip_zabelezke']) ? $unos['tip_zabelezke'] : 'posao';
            $naslov = !empty($unos['naslov']) ? $unos['naslov'] : null;
            if ($pratiVerzije || $tipZabelezke === 'beleska') $naslov = (string)($unos['naslov'] ?? ''); // sme da bude prazan
            // Boja, oznake, arhiva, korpa. Stara aplikacija ovo ne šalje, pa se tada ne menja.
            $metaJson = isset($unos['meta']) && is_array($unos['meta']) ? json_encode((object)$unos['meta'], JSON_UNESCAPED_UNICODE) : ($pratiVerzije ? '{}' : null);
            $obracunajPdv = !empty($unos['obracunaj_pdv']) ? 1 : 0;
            $pdvProcenat = isset($unos['pdv_procenat']) ? (float)$unos['pdv_procenat'] : 20.00;
            $pdvIznos = isset($unos['pdv_iznos']) ? (float)$unos['pdv_iznos'] : 0.00;
            $ukupnoSaPdv = isset($unos['ukupno_sa_pdv']) ? (float)$unos['ukupno_sa_pdv'] : (float)($unos['iznos'] ?? 0.00);
            $kaparaIznos = isset($unos['kapara_iznos']) ? (float)$unos['kapara_iznos'] : 0.00;
            $napomene = $unos['napomene'] ?? null;
            $rokDatum = !empty($unos['rok_datum']) ? date('Y-m-d H:i:s', strtotime($unos['rok_datum'])) : null;
            $kreiranoNaUredjaju = !empty($unos['kreirano_na_uredjaju']) ? date('Y-m-d H:i:s', strtotime($unos['kreirano_na_uredjaju'])) : date('Y-m-d H:i:s');
            $jeZavrseno = !empty($unos['je_zavrseno']) ? 1 : 0;
            $jeKapara = !empty($unos['je_kapara']) ? 1 : 0;

            if ($postoji) {
                // Ažuriraj postojeći zapis najsvežijim podacima sa uređaja
                $upd = $pdo->prepare("UPDATE podsetnici SET 
                    naslov = COALESCE(?, naslov),
                    tip_zabelezke = COALESCE(?, tip_zabelezke),
                    sirovi_tekst = ?, 
                    klijent_ime = ?, 
                    klijent_telefon = ?, 
                    lokacija = ?, 
                    iznos = ?, 
                    valuta = ?, 
                    obracunaj_pdv = ?,
                    pdv_procenat = ?,
                    pdv_iznos = ?,
                    ukupno_sa_pdv = ?,
                    je_kapara = ?, 
                    kapara_iznos = ?, 
                    rok_datum = ?, 
                    opis_zadatka = ?, 
                    napomene = ?,
                    stavke = ?, 
                    meta = COALESCE(?, meta),
                    je_zavrseno = ?,
                    verzija = verzija + 1,
                    nova_app = ?,
                    sinhronizovano_u = NOW()
                    WHERE uuid_lokalni = ? AND verzija = ?");
                $upd->execute([
                    $naslov,
                    $tipZabelezke,
                    $unos['sirovi_tekst'] ?? '',
                    $unos['klijent_ime'] ?? null,
                    $unos['klijent_telefon'] ?? null,
                    $unos['lokacija'] ?? null,
                    $unos['iznos'] ?? 0,
                    $unos['valuta'] ?? 'RSD',
                    $obracunajPdv,
                    $pdvProcenat,
                    $pdvIznos,
                    $ukupnoSaPdv,
                    $jeKapara,
                    $kaparaIznos,
                    $rokDatum,
                    $unos['opis_zadatka'] ?? null,
                    $napomene,
                    $stavkeJson,
                    $metaJson,
                    $jeZavrseno,
                    $pratiVerzije ? 1 : 0,
                    $uuid,
                    (int)$postoji['verzija']
                ]);
                if (!$upd->rowCount()) continue; // drugi uređaj je bio brži za trenutak
                $snimljeni[] = ["uuid_lokalni" => $uuid, "server_id" => (int)$postoji['id'], "verzija" => $novaVerzija];
                continue;
            }

            // Nova aplikacija: beleške su neograničene na telefonu, a slanje novih na server je
            // deo pretplate. Stara aplikacija sa Play-a zadržava dosadašnjih 10 besplatnih unosa.
            if (!$cuvaNove && ($novaAplikacija || $iskorisceno >= 10)) {
                continue;
            }

            $ins = $pdo->prepare("INSERT INTO podsetnici 
                (uuid_lokalni, korisnik_id, naslov, tip_zabelezke, sirovi_tekst, klijent_ime, klijent_telefon, lokacija, iznos, valuta, obracunaj_pdv, pdv_procenat, pdv_iznos, ukupno_sa_pdv, je_kapara, kapara_iznos, rok_datum, opis_zadatka, napomene, stavke, meta, je_zavrseno, kreirano_na_uredjaju, verzija, nova_app) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            $ins->execute([
                $uuid,
                $userId,
                $naslov,
                $tipZabelezke,
                $unos['sirovi_tekst'] ?? '',
                $unos['klijent_ime'] ?? null,
                $unos['klijent_telefon'] ?? null,
                $unos['lokacija'] ?? null,
                $unos['iznos'] ?? 0,
                $unos['valuta'] ?? 'RSD',
                $obracunajPdv,
                $pdvProcenat,
                $pdvIznos,
                $ukupnoSaPdv,
                $jeKapara,
                $kaparaIznos,
                $rokDatum,
                $unos['opis_zadatka'] ?? null,
                $napomene,
                $stavkeJson,
                $metaJson,
                $jeZavrseno,
                $kreiranoNaUredjaju,
                $novaVerzija,
                $pratiVerzije ? 1 : 0
            ]);

            $snimljeni[] = ["uuid_lokalni" => $uuid, "server_id" => (int)$pdo->lastInsertId(), "verzija" => $novaVerzija];
            if ($novaVerzija > 1) $pdo->prepare("DELETE FROM obrisane WHERE uuid_lokalni = ?")->execute([$uuid]);
            if (!$cuvaNove) {
                $iskorisceno++;
            }

            } catch (\Exception $e) {
                // Jedna neispravna beleška ne sme da zaustavi slanje ostalih
                error_log('ZapisiTo sync ' . $uuid . ': ' . $e->getMessage());
            }
        }

        $pdo->prepare("UPDATE korisnici SET besplatni_unosi_iskorisceno = ?, poslednja_sinhronizacija = NOW() WHERE id = ?")
            ->execute([$iskorisceno, $userId]);

        $licencaOdgovor = [
            "token_active" => $pretplataAktivna ? 1 : 0,
            "token_expires_at" => $user['token_expires_at'],
            "besplatni_unosi_iskorisceno" => $iskorisceno,
            "server_vreme" => date('c')
        ];

        if ($user['stari_token']) {
            // Star, nepotpisan token: potvrdi prijem, ali ne vraćaj nijednu belešku
            echo json_encode([
                "status" => "success",
                "snimljeni_uuid" => $snimljeni,
                "potrebna_prijava" => true,
                "licenca" => $licencaOdgovor
            ]);
            break;
        }

        // Dvosmerna sinhronizacija: vrati sve podsetnike ovog korisnika sa servera
        $stmtSvi = $pdo->prepare("SELECT *, UNIX_TIMESTAMP(sinhronizovano_u) AS izmenjeno_unix FROM podsetnici WHERE korisnik_id = ? ORDER BY kreirano_na_uredjaju DESC");
        $stmtSvi->execute([$userId]);
        $sviRedovi = $stmtSvi->fetchAll(PDO::FETCH_ASSOC);

        $formatiraniPodsetnici = [];
        foreach ($sviRedovi as $red) {
            $stavkeDecoded = [];
            if (!empty($red['stavke'])) {
                $parsed = json_decode($red['stavke'], true);
                if (is_array($parsed)) {
                    $stavkeDecoded = $parsed;
                }
            }

            // Pametna detekcija tipa ako je stara baza imala NULL
            $tip = $red['tip_zabelezke'] ?? '';
            if (empty($red['nova_app']) && (!$tip || $tip === 'posao')) {
                if (!empty($red['naslov']) && stripos($red['naslov'], 'nabavk') !== false) {
                    $tip = 'nabavka';
                } elseif (!empty($red['sirovi_tekst']) && preg_match('/(jabuk|banan|kafa|hleb|mleko|krompir|sir|jaj|kupov|prodavnic)/ui', $red['sirovi_tekst'])) {
                    $tip = 'nabavka';
                } elseif (!empty($red['rok_datum']) && !empty($red['klijent_telefon']) && empty($stavkeDecoded)) {
                    $tip = 'zakazano';
                } else {
                    $tip = $tip ?: 'posao';
                }
            }

            $naslov = $red['naslov'] ?? null;
            if (!$naslov && $tip !== 'beleska' && empty($red['nova_app'])) {
                if ($tip === 'nabavka') {
                    $naslov = 'Nabavka namirnica';
                } elseif ($tip === 'zakazano') {
                    $naslov = !empty($red['klijent_ime']) ? 'Termin - ' . $red['klijent_ime'] : 'Zakazani termin';
                } else {
                    $naslov = !empty($red['opis_zadatka']) ? $red['opis_zadatka'] : 'Posao #' . substr($red['uuid_lokalni'], -4);
                }
            }

            if (empty($red['tip_zabelezke']) && $tip) {
                try {
                    $pdo->prepare("UPDATE podsetnici SET tip_zabelezke = ?, naslov = COALESCE(naslov, ?) WHERE id = ?")->execute([$tip, $naslov, $red['id']]);
                } catch (\Exception $e) {}
            }

            $formatiraniPodsetnici[] = [
                "uuid_lokalni" => $red['uuid_lokalni'],
                "server_id" => (int)$red['id'],
                "verzija" => (int)$red['verzija'],
                "naslov" => $naslov,
                "tip_zabelezke" => $tip,
                "sirovi_tekst" => $red['sirovi_tekst'] ?? '',
                "klijent_ime" => $red['klijent_ime'] ?? '',
                "klijent_telefon" => $red['klijent_telefon'] ?? null,
                "lokacija" => $red['lokacija'] ?? '',
                "iznos" => (float)($red['iznos'] ?? 0),
                "valuta" => $red['valuta'] ?? 'RSD',
                "obracunaj_pdv" => !empty($red['obracunaj_pdv']),
                "pdv_procenat" => isset($red['pdv_procenat']) ? (float)$red['pdv_procenat'] : 20.0,
                "pdv_iznos" => isset($red['pdv_iznos']) ? (float)$red['pdv_iznos'] : 0.0,
                "ukupno_sa_pdv" => isset($red['ukupno_sa_pdv']) ? (float)$red['ukupno_sa_pdv'] : (float)($red['iznos'] ?? 0),
                "je_kapara" => !empty($red['je_kapara']),
                "kapara_iznos" => isset($red['kapara_iznos']) ? (float)$red['kapara_iznos'] : 0.0,
                "rok_datum" => $red['rok_datum'] ? date('c', strtotime($red['rok_datum'])) : null,
                "opis_zadatka" => $red['opis_zadatka'] ?? '',
                "napomene" => $red['napomene'] ?? '',
                "stavke" => $stavkeDecoded,
                "meta" => !empty($red['meta']) ? json_decode($red['meta']) : null,
                "je_zavrseno" => !empty($red['je_zavrseno']),
                "izmenjeno" => !empty($red['izmenjeno_unix']) ? gmdate('Y-m-d\TH:i:s\Z', (int)$red['izmenjeno_unix']) : null,
                "kreirano_na_uredjaju" => $red['kreirano_na_uredjaju'] ? date('c', strtotime($red['kreirano_na_uredjaju'])) : date('c'),
                "is_synced" => true
            ];
        }

        $stObrisane = $pdo->prepare("SELECT uuid_lokalni FROM obrisane WHERE korisnik_id = ?");
        $stObrisane->execute([$userId]);
        osigurajTabeluFirmi($pdo);
        $stFirma = $pdo->prepare("SELECT izmenjeno FROM firme WHERE korisnik_id = ?");
        $stFirma->execute([$userId]);

        echo json_encode([
            "firma_izmenjeno" => (int)$stFirma->fetchColumn(),
            "status" => "success",
            "snimljeni_uuid" => $snimljeni,
            "server_podsetnici" => $formatiraniPodsetnici,
            "obrisane" => $stObrisane->fetchAll(PDO::FETCH_COLUMN),
            "licenca" => $licencaOdgovor
        ]);
        break;

    // ----------------------------------------------------
    // ADMIN: LISTA KORISNIKA
    // ----------------------------------------------------
    case 'admin_users':
        zahtevajAdmina($pdo);
        $stmt = $pdo->query("SELECT k.id, k.korisnicko_ime, k.ime, k.prezime, k.broj_telefona, k.email, 
                                    k.token_active, k.token_expires_at, k.besplatni_unosi_iskorisceno, 
                                    k.is_active, k.created_at, r.naziv as rola,
                                    (SELECT COUNT(*) FROM podsetnici WHERE korisnik_id = k.id) as ukupno_podsetnika
                             FROM korisnici k JOIN role r ON k.role_id = r.id ORDER BY k.id DESC");
        $korisnici = $stmt->fetchAll();
        osigurajTabeluProba($pdo);
        $potroseno = [];
        foreach ($pdo->query("SELECT korisnik_id, stavka, COUNT(*) AS broj FROM iskoriscene_probe GROUP BY korisnik_id, stavka")->fetchAll() as $r) {
            $potroseno[(int)$r['korisnik_id']][$r['stavka']] = (int)$r['broj'];
        }
        foreach ($korisnici as &$k) $k['probe'] = (object)($potroseno[(int)$k['id']] ?? []);
        unset($k);
        echo json_encode(["status" => "success", "korisnici" => $korisnici]);
        break;

    // ----------------------------------------------------
    // ADMIN: DODELA PRETPLATE (+30 dana)
    // ----------------------------------------------------
    case 'admin_extend':
        zahtevajAdmina($pdo);
        $targetId = (int)($input['korisnik_id'] ?? 0);
        $tacanDatum = trim($input['tacan_datum'] ?? ($input['novi_rok'] ?? ''));

        if (!$targetId) {
            http_response_code(400);
            echo json_encode(["status" => "error", "message" => "Nedostaje ID korisnika."]);
            exit();
        }

        if ($tacanDatum) {
            // Ako je admin izabrao tačan datum sa modernog kalendara (npr. do 15. ili 20. u mesecu)
            $noviRok = date('Y-m-d 23:59:59', strtotime($tacanDatum));
        } else {
            $dana = (int)($input['dana'] ?? 30);
            $stmt = $pdo->prepare("SELECT token_expires_at FROM korisnici WHERE id = ?");
            $stmt->execute([$targetId]);
            $row = $stmt->fetch();

            $baza = new DateTime();
            if ($row && $row['token_expires_at'] && new DateTime($row['token_expires_at']) > $baza) {
                $baza = new DateTime($row['token_expires_at']);
            }
            $baza->modify("+{$dana} days");
            $noviRok = $baza->format('Y-m-d H:i:s');
        }

        $pdo->prepare("UPDATE korisnici SET token_active = 1, token_expires_at = ?, token_updated_at = NOW() WHERE id = ?")
            ->execute([$noviRok, $targetId]);

        echo json_encode(["status" => "success", "message" => "Pretplata uspešno podešena do: $noviRok", "novi_rok" => $noviRok]);
        break;

    // ----------------------------------------------------
    // ADMIN: BLOKIRANJE / ODBLOKIRANJE KORISNIKA
    // ----------------------------------------------------
    // Lozinku pravi server i vraća je samo ovaj put. U bazi stoji samo njen otisak.
    case 'admin_nova_lozinka':
        $admin = zahtevajAdmina($pdo);
        $targetId = (int)($input['korisnik_id'] ?? 0);
        if ($targetId === (int)$admin['id'] || $targetId === 1) odgovoriGreskom(400, 'Lozinku ovog naloga menja njegov vlasnik, pod „Nalog i pretplata“.');
        $st = $pdo->prepare("SELECT korisnicko_ime FROM korisnici WHERE id = ?");
        $st->execute([$targetId]);
        $ime = $st->fetchColumn();
        if ($ime === false) odgovoriGreskom(404, 'Korisnik ne postoji.');
        // Bez znakova koji se mešaju kad se diktiraju: 0 i o, 1, l i i
        $znakovi = 'abcdefghjkmnpqrstuvwxyz23456789';
        $lozinka = '';
        for ($i = 0; $i < 8; $i++) $lozinka .= $znakovi[random_int(0, strlen($znakovi) - 1)];
        osigurajPrivremenuLozinku($pdo);
        $pdo->prepare("UPDATE korisnici SET lozinka = ?, lozinka_privremena = 1 WHERE id = ?")->execute([password_hash($lozinka, PASSWORD_BCRYPT), $targetId]);
        // Ko je do sada bio prijavljen na taj nalog mora ponovo da se prijavi
        osigurajTabelePrijave($pdo);
        $pdo->prepare("DELETE FROM sesije WHERE korisnik_id = ?")->execute([$targetId]);
        echo json_encode(["status" => "success", "korisnicko_ime" => $ime, "privremena_lozinka" => $lozinka]);
        break;

    // Korisničko ime mora da se poklopi sa brojem naloga, da se ne obriše pogrešan
    case 'admin_obrisi_nalog':
        $admin = zahtevajAdmina($pdo);
        $targetId = (int)($input['korisnik_id'] ?? 0);
        $st = $pdo->prepare("SELECT role_id, korisnicko_ime FROM korisnici WHERE id = ?");
        $st->execute([$targetId]);
        $meta = $st->fetch();
        if (!$meta) odgovoriGreskom(404, 'Korisnik ne postoji.');
        if ($targetId === 1 || $targetId === (int)$admin['id'] || (int)$meta['role_id'] === 1) odgovoriGreskom(400, 'Nalog administratora ne može da se obriše odavde.');
        if (($input['korisnicko_ime'] ?? null) !== $meta['korisnicko_ime']) odgovoriGreskom(400, 'Korisničko ime se ne slaže sa nalogom. Osvežite spisak i pokušajte ponovo.');
        obrisiNalogIzBaze($pdo, $targetId);
        echo json_encode(["status" => "success", "message" => "Nalog je obrisan."]);
        break;

    case 'admin_toggle_status':
        zahtevajAdmina($pdo);
        $targetId = (int)($input['korisnik_id'] ?? 0);
        $isActive = isset($input['is_active']) ? (int)$input['is_active'] : 0;

        if (!$targetId) {
            http_response_code(400);
            echo json_encode(["status" => "error", "message" => "Nedostaje ID korisnika."]);
            exit();
        }

        if ($targetId === 1) {
            http_response_code(400);
            echo json_encode(["status" => "error", "message" => "Ne možete blokirati Super Admin nalog."]);
            exit();
        }

        $pdo->prepare("UPDATE korisnici SET is_active = ? WHERE id = ?")
            ->execute([$isActive, $targetId]);

        echo json_encode([
            "status" => "success",
            "message" => "Status uspešno promenjen na: " . ($isActive ? "Aktivan" : "Blokiran"),
            "novi_status" => $isActive
        ]);
        break;

    // ----------------------------------------------------
    // IZMENA PODATAKA KORISNIKA (PROFIL)
    // ----------------------------------------------------
    case 'update_profile':
        $prijavljen = zahtevajPrijavu($pdo);
        $userId = (int)$prijavljen['id'];
        // Polje koje nije poslato ostaje kakvo jeste
        $polje = fn($k) => array_key_exists($k, $input ?? []) ? (trim((string)$input[$k]) ?: null) : $prijavljen[$k];
        $ime = $polje('ime');
        $telefon = $polje('broj_telefona');
        // Mejl može da se promeni, ali ne i da se obriše
        $email = $polje('email') ?? $prijavljen['email'];
        if ($email !== $prijavljen['email']) {
            $otisak = proveriMejl($pdo, $email, $userId);
            try {
                $pdo->prepare("UPDATE korisnici SET email = ?, email_otisak = ? WHERE id = ?")->execute([$email, $otisak, $userId]);
            } catch (\PDOException $e) {
                if ((string)$e->getCode() !== '23000') throw $e;
                odgovoriGreskom(409, MEJL_ZAUZET);
            }
        }
        $novaLozinka = trim($input['nova_lozinka'] ?? '');

        if ($novaLozinka) {
            if (strlen($novaLozinka) < 6) {
                http_response_code(400);
                echo json_encode(["status" => "error", "message" => "Lozinka mora imati najmanje 6 karaktera."]);
                exit();
            }
            if (!empty($prijavljen['lozinka_privremena']) && password_verify($novaLozinka, $prijavljen['lozinka'])) {
                odgovoriGreskom(400, 'Ovo je privremena lozinka. Izaberite neku svoju.');
            }
            osigurajPrivremenuLozinku($pdo);
            $hash = password_hash($novaLozinka, PASSWORD_BCRYPT);
            $upd = $pdo->prepare("UPDATE korisnici SET ime = ?, broj_telefona = ?, lozinka = ?, lozinka_privremena = 0 WHERE id = ?");
            $upd->execute([$ime, $telefon, $hash, $userId]);
            // Nova lozinka odjavljuje sve druge uređaje
            $pdo->prepare("DELETE FROM sesije WHERE korisnik_id = ? AND token_hash <> ?")
                ->execute([$userId, $prijavljen['token_hash']]);
        } else {
            $upd = $pdo->prepare("UPDATE korisnici SET ime = ?, broj_telefona = ? WHERE id = ?");
            $upd->execute([$ime, $telefon, $userId]);
        }

        echo json_encode([
            "status" => "success",
            "message" => "Podaci profila uspešno sačuvani!",
            "korisnik" => [
                "id" => $userId,
                "ime" => $ime,
                "broj_telefona" => $telefon,
                "email" => $email
            ]
        ]);
        break;

    // ----------------------------------------------------
    // BRISANJE NALOGA I SVIH PODATAKA KORISNIKA
    // ----------------------------------------------------
    case 'delete_account':
        $prijavljen = zahtevajPrijavu($pdo);
        $userId = (int)$prijavljen['id'];

        if ($userId === 1) {
            http_response_code(400);
            echo json_encode(["status" => "error", "message" => "Glavni Super Admin nalog se ne može obrisati."]);
            exit();
        }

        obrisiNalogIzBaze($pdo, $userId);

        echo json_encode([
            "status" => "success",
            "message" => "Korisnički nalog i svi podaci su trajno obrisani iz baze."
        ]);
        break;

    // ----------------------------------------------------
    // BRISANJE POJEDINAČNOG POSLA/UNOSA
    // ----------------------------------------------------
    case 'delete_podsetnik':
        $uuid = trim($input['uuid_lokalni'] ?? '');
        $userId = (int)zahtevajPrijavu($pdo, true)['id'];

        osigurajKolonePodsetnici($pdo);

        $st = $pdo->prepare("SELECT verzija, meta FROM podsetnici WHERE uuid_lokalni = ? AND korisnik_id = ?");
        $st->execute([$uuid, $userId]);
        if ($red = $st->fetch()) {
            $meta = json_decode($red['meta'] ?? '', true);
            // Menjana na drugom uređaju posle poslednjeg susreta sa ovim, a nije u korpi: ne briše se
            if (isset($input['verzija']) && (int)$input['verzija'] !== (int)$red['verzija'] && empty($meta['obrisana'])) {
                echo json_encode(["status" => "success", "zadrzano" => true, "message" => "Beleška je menjana na drugom uređaju."]);
                break;
            }
            $pdo->beginTransaction();
            $pdo->prepare("REPLACE INTO obrisane (uuid_lokalni, korisnik_id, verzija, vreme) VALUES (?, ?, ?, ?)")
                ->execute([$uuid, $userId, $red['verzija'], date('Y-m-d H:i:s')]);
            $pdo->prepare("DELETE FROM podsetnici WHERE uuid_lokalni = ? AND korisnik_id = ?")
                ->execute([$uuid, $userId]);
            $pdo->commit();
        }

        echo json_encode([
            "status" => "success",
            "message" => "Zapis uspešno obrisan sa servera."
        ]);
        break;

    // ----------------------------------------------------
    // ODJAVA (poništava token ovog uređaja)
    // ----------------------------------------------------
    case 'logout':
        $prijavljen = zahtevajPrijavu($pdo);
        $pdo->prepare("DELETE FROM sesije WHERE token_hash = ?")->execute([$prijavljen['token_hash']]);
        echo json_encode(["status" => "success", "message" => "Odjavljeni ste."]);
        break;

    default:
        echo json_encode([
            "status" => "online",
            "message" => "ZapišiTo Live cPanel API je aktivan.",
            "zaglavlje_prijave_stize" => procitajToken() !== ''
        ]);
        break;
}
